#![cfg_attr(not(test), windows_subsystem = "windows")]
use rustfft::{num_complex::Complex32, Fft, FftPlanner};
use std::{
    env,
    io::{Read, Write},
    net::{TcpListener, TcpStream},
    sync::Arc,
    thread,
    time::{Duration, Instant},
};
use windows::{
    core::{w, Result, HSTRING},
    Win32::{
        Media::Audio::*,
        System::{Com::*, Registry::*},
        UI::WindowsAndMessaging::*,
    },
};
const ADDRESS: &str = "127.0.0.1:18765";
const RUN: windows::core::PCWSTR = w!("Software\\Microsoft\\Windows\\CurrentVersion\\Run");
const NAME: windows::core::PCWSTR = w!("AudioWide");
mod output;
use output::{configure, registered};
fn ask(text: &str, flags: MESSAGEBOX_STYLE) -> bool {
    unsafe {
        MessageBoxW(
            None,
            &HSTRING::from(text),
            w!("AudioWide 3.0 · PecoFence"),
            flags,
        ) == IDYES
    }
}
struct Band {
    fft: Arc<dyn Fft<f32>>,
    buf: Vec<Complex32>,
    scratch: Vec<Complex32>,
    window: Vec<f32>,
    bins: Vec<u8>,
    magnitudes: Vec<f32>,
    smoothing: f32,
}
impl Band {
    fn new(n: usize, limit: usize, rate: usize) -> Self {
        let fft = FftPlanner::new().plan_fft_forward(n);
        let window = (0..n)
            .map(|i| {
                let a = std::f32::consts::TAU * i as f32 / n as f32;
                0.42 - 0.5 * a.cos() + 0.08 * (2. * a).cos()
            })
            .collect();
        let scratch = vec![Complex32::default(); fft.get_inplace_scratch_len()];
        Self {
            fft,
            buf: vec![Complex32::default(); n],
            scratch,
            window,
            smoothing: if n >= 65536 {
                0.08
            } else if n >= 8192 {
                0.32
            } else {
                0.1
            },
            magnitudes: vec![0.; (limit * n / rate + 4).min(n / 2)],
            bins: vec![0; (limit * n / rate + 4).min(n / 2)],
        }
    }
    fn analyse(&mut self, ring: &[f32], head: usize) {
        let n = self.buf.len();
        for (i, v) in self.buf.iter_mut().enumerate() {
            *v = Complex32::new(
                self.window[i] * ring[(head + ring.len() - n + i) & (ring.len() - 1)],
                0.,
            );
        }
        self.fft
            .process_with_scratch(&mut self.buf, &mut self.scratch);
        for ((bin, magnitude), v) in self
            .bins
            .iter_mut()
            .zip(&mut self.magnitudes)
            .zip(&self.buf)
        {
            // Smooth linear magnitudes before converting to dB, like AnalyserNode.
            *magnitude = self.smoothing * *magnitude + (1. - self.smoothing) * v.norm() / n as f32;
            let db = 20. * magnitude.max(1e-7).log10();
            *bin = ((db + 88.) * 255. / 74.).clamp(0., 255.) as u8;
        }
    }
}
struct Spectrum {
    rate: usize,
    ring: Vec<f32>,
    head: usize,
    low: Band,
    mid: Band,
    high: Band,
    updated: Option<Instant>,
}
impl Spectrum {
    fn new(rate: usize) -> Self {
        // Around 62.5 ms for percussion, 250 ms for the mid band, as in Sys.
        let short = match rate {
            0..=24000 => 1024,
            24001..=36000 => 2048,
            36001..=55000 => 3072,
            55001..=72000 => 4096,
            72001..=110000 => 6144,
            _ => 8192,
        };
        Self {
            rate,
            ring: vec![0.; 65536],
            head: 0,
            low: Band::new(65536, 120, rate),
            mid: Band::new(4 * short, 1200, rate),
            high: Band::new(short, 24000, rate),
            updated: None,
        }
    }
    fn push(&mut self, x: f32) {
        self.ring[self.head] = x;
        self.head = (self.head + 1) & 65535
    }
    fn json(&mut self) -> String {
        if self.updated.is_none_or(|t| t.elapsed().as_millis() >= 90) {
            self.low.analyse(&self.ring, self.head);
            self.updated = Some(Instant::now());
        }
        self.mid.analyse(&self.ring, self.head);
        self.high.analyse(&self.ring, self.head);
        format!(
            r#"{{"aw":2,"rev":30,"sr":{},"fft":{},"low":{:?},"mid":{:?},"v":{:?}}}"#,
            self.rate,
            self.high.buf.len(),
            self.low.bins,
            self.mid.bins,
            self.high.bins
        )
    }
}
// Only the friendly output label is exposed. Never serialize a Windows endpoint ID.
fn json_label(name: &str) -> String {
    name.chars()
        .take(180)
        .collect::<String>()
        .encode_utf16()
        .map(|c| format!("\\u{c:04x}"))
        .collect()
}
struct Capture {
    output_label: String,
    client: IAudioClient,
    reader: IAudioCaptureClient,
    id: String,
    preference: String,
    channels: usize,
    spectrum: Spectrum,
    last: Instant,
    check: Instant,
}
impl Capture {
    unsafe fn open() -> Result<Self> {
        let preference = output::selected();
        let (device, id) = output::resolve(&preference)?;
        let client: IAudioClient = device.Activate(CLSCTX_ALL, None)?;
        let fmt = client.GetMixFormat()?;
        let channels = (*fmt).nChannels as usize;
        let sr = (*fmt).nSamplesPerSec as usize;
        // The shared-mode engine normally exposes interleaved 32-bit IEEE float.
        let tag = (*fmt).wFormatTag;
        let floating = tag == 3
            || (tag == 0xfffe
                && (*fmt).cbSize >= 22
                && (*fmt.cast::<WAVEFORMATEXTENSIBLE>()).SubFormat.data1 == 3);
        let valid = floating
            && (*fmt).wBitsPerSample == 32
            && channels > 0
            && (*fmt).nBlockAlign as usize == 4 * channels
            && (8000..=384000).contains(&sr);
        let started = client.Initialize(
            AUDCLNT_SHAREMODE_SHARED,
            AUDCLNT_STREAMFLAGS_LOOPBACK,
            2_000_000,
            0,
            fmt,
            None,
        );
        CoTaskMemFree(Some(fmt.cast()));
        started?;
        if !valid {
            return Err(windows::core::Error::new(
                windows::core::HRESULT(-1),
                "Unsupported mix format",
            ));
        }
        let reader = client.GetService()?;
        let spectrum = Spectrum::new(sr);
        // Tests validate shared-mode initialization without starting audio capture.
        #[cfg(not(test))]
        client.Start()?;
        Ok(Self {
            client,
            reader,
            id,
            preference,
            output_label: json_label(&output::label(&device).unwrap_or_default()),
            channels,
            spectrum,
            last: Instant::now(),
            check: Instant::now(),
        })
    }
    unsafe fn poll(&mut self) -> Result<String> {
        if self.check.elapsed().as_millis() >= 650 {
            self.check = Instant::now();
            if output::resolve(&self.preference)?.1 != self.id {
                return Err(windows::core::Error::new(
                    windows::core::HRESULT(-1),
                    "Output changed",
                ));
            }
        }
        while self.reader.GetNextPacketSize()? > 0 {
            let (mut data, mut n, mut flags) = (std::ptr::null_mut(), 0, 0);
            self.reader
                .GetBuffer(&mut data, &mut n, &mut flags, None, None)?;
            if flags & AUDCLNT_BUFFERFLAGS_SILENT.0 as u32 != 0 || data.is_null() {
                for _ in 0..n {
                    self.spectrum.push(0.)
                }
            } else {
                let buf =
                    std::slice::from_raw_parts(data.cast::<f32>(), n as usize * self.channels);
                for frame in buf.chunks_exact(self.channels) {
                    self.spectrum
                        .push(frame.iter().sum::<f32>() / self.channels as f32);
                }
            }
            self.reader.ReleaseBuffer(n)?;
            self.last = Instant::now();
        }
        if self.last.elapsed().as_millis() > 150 {
            if self.spectrum.updated.is_some() {
                self.spectrum.ring.fill(0.);
                self.spectrum.low.magnitudes.fill(0.);
                self.spectrum.mid.magnitudes.fill(0.);
                self.spectrum.high.magnitudes.fill(0.);
            }
            self.spectrum.updated = None;
            return Ok(r#"{"aw":2,"rev":30,"idle":true}"#.into());
        }
        Ok(self.spectrum.json())
    }
}
impl Drop for Capture {
    fn drop(&mut self) {
        unsafe {
            let _ = self.client.Stop();
        }
    }
}
fn request(stream: &mut TcpStream) -> bool {
    let timeout = Some(Duration::from_millis(200));
    let _ = stream.set_read_timeout(timeout);
    let _ = stream.set_write_timeout(timeout);
    let mut buf = [0; 4096];
    let mut n = 0;
    loop {
        let Ok(read) = stream.read(&mut buf[n..]) else {
            return false;
        };
        if read == 0 {
            return false;
        }
        n += read;
        if buf[..n].windows(4).any(|v| v == b"\r\n\r\n") {
            break;
        }
    }
    let h = String::from_utf8_lossy(&buf[..n]).to_ascii_lowercase();
    h.starts_with("get /fft http/1.")
        && h.lines().any(|s| s == "host: 127.0.0.1:18765")
        && !h.lines().any(|s| {
            s.starts_with("origin:") || s.starts_with("sec-fetch-") || s.starts_with("referer:")
        })
}
fn serve() -> std::io::Result<()> {
    use std::os::windows::io::AsRawSocket;
    use windows::Win32::Networking::WinSock::{WSAPoll, POLLRDNORM, SOCKET, WSAPOLLFD};
    let listener = TcpListener::bind(ADDRESS)?;
    let mut poll = WSAPOLLFD {
        fd: SOCKET(listener.as_raw_socket() as usize),
        events: POLLRDNORM,
        revents: Default::default(),
    };
    listener.set_nonblocking(true)?;
    unsafe { CoInitializeEx(None, COINIT_MULTITHREADED).ok()? }
    let mut capture: Option<Capture> = None;
    let mut last = Instant::now();
    let mut check = Instant::now();
    while registered() {
        while check.elapsed().as_millis() < 1000 {
            if last.elapsed().as_millis() > 1100 {
                capture = None
            }
            // Wake on the next local request instead of sleeping through an audio frame.
            // SAFETY: listener owns this socket for the full lifetime of the poll descriptor.
            let ready = unsafe { WSAPoll(&mut poll, 1, 250) };
            if ready < 0 {
                thread::sleep(Duration::from_millis(50));
                continue;
            }
            if ready == 0 {
                continue;
            }
            if let Ok((mut stream, _)) = listener.accept() {
                let _ = stream.set_nodelay(true);
                if !request(&mut stream) {
                    continue;
                }
                last = Instant::now();
                if capture
                    .as_ref()
                    .is_some_and(|c| c.check.elapsed().as_millis() >= 650)
                {
                    let saved = output::selected();
                    if capture.as_ref().is_some_and(|c| c.preference != saved) {
                        capture = None;
                    }
                }
                if capture.is_none() {
                    capture = unsafe { Capture::open().ok() }
                }
                let json = match capture.as_mut().and_then(|c| unsafe { c.poll().ok() }) {
                    Some(mut s) => {
                        if let Some(c) = capture.as_ref() {
                            s.pop();
                            s.push_str(",\"output\":\"");
                            s.push_str(&c.output_label);
                            s.push_str("\"}");
                        }
                        s
                    }
                    None => {
                        capture = None;
                        r#"{"aw":2,"rev":30,"error":true}"#.into()
                    }
                };
                let _=write!(stream,"HTTP/1.1 200 OK\r\nContent-Type: application/json\r\nCache-Control: no-store\r\nConnection: close\r\nContent-Length: {}\r\n\r\n{}",json.len(),json);
            }
        }
        check = Instant::now();
    }
    drop(capture);
    unsafe { CoUninitialize() };
    Ok(())
}
fn main() {
    if env::args().nth(1).as_deref() == Some("--serve") {
        let _ = serve();
    } else if let Err(e) = (|| -> std::io::Result<()> {
        unsafe { CoInitializeEx(None, COINIT_APARTMENTTHREADED).ok()? };
        let result = configure();
        unsafe { CoUninitialize() };
        result
    })() {
        ask(
            &format!("Không áp dụng được cài đặt AudioWide.\n{e}"),
            MB_ICONERROR | MB_OK,
        );
    }
}
#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn friendly_name_is_safe_json() {
        assert_eq!(json_label("X\"\n").len() % 6, 0);
    }
    #[test]
    fn frequencies() {
        for rate in [44100, 48000, 96000] {
            let mut s = Spectrum::new(rate);
            for i in 0..65536 {
                let t = std::f32::consts::TAU * i as f32 / rate as f32;
                s.push(0.15 * ((t * 20.).sin() + (t * 150.).sin() + (t * 15000.).sin()));
            }
            let json = s.json();
            for (band, hz) in [(&s.low, 20), (&s.mid, 150), (&s.high, 15000)] {
                let k = (hz * band.buf.len() + rate / 2) / rate;
                assert!(band.bins[k] > 170);
            }
            if let Some(dir) = env::var_os("AW_TEST_DIR") {
                std::fs::write(
                    std::path::PathBuf::from(dir).join(format!("fft{rate}.json")),
                    json,
                )
                .unwrap();
            }
        }
    }
}

#[cfg(test)]
mod integration {
    use super::*;
    #[test]
    fn check_output_format_no_capture() {
        if env::var_os("AW_TEST_DIR").is_none() {
            return;
        }
        unsafe {
            CoInitializeEx(None, COINIT_MULTITHREADED).ok().unwrap();
            let out = Capture::open().unwrap();
            println!(
                "Windows shared mode initialized without starting capture: {} channels / {} Hz",
                out.channels, out.spectrum.rate
            );
            drop(out);
            CoUninitialize()
        }
    }
    #[test]
    fn local_requests() {
        for (headers, ok) in [
            ("Host: 127.0.0.1:18765", true),
            ("Host: example.invalid", false),
            (
                "Host: 127.0.0.1:18765\r\nOrigin: https://example.invalid",
                false,
            ),
        ] {
            let server = TcpListener::bind("127.0.0.1:0").unwrap();
            let mut client = TcpStream::connect(server.local_addr().unwrap()).unwrap();
            write!(client, "GET /fft HTTP/1.1\r\n{headers}\r\n\r\n").unwrap();
            let (mut peer, _) = server.accept().unwrap();
            assert_eq!(request(&mut peer), ok);
        }
    }
}
