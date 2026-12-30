use super::*;
use std::io;
use windows::{
    core::PCWSTR,
    Win32::{
        Devices::FunctionDiscovery::PKEY_Device_FriendlyName,
        Foundation::{HWND, LPARAM, WPARAM},
        System::Com::StructuredStorage::{PropVariantClear, PropVariantToStringAlloc},
    },
};

const PREFERENCES: PCWSTR = w!("Software\\AudioWide");
const OUTPUT: PCWSTR = w!("OutputId");
fn read(key: PCWSTR, name: PCWSTR) -> String {
    let mut data = [0u16; 4096];
    let mut len = std::mem::size_of_val(&data) as u32;
    unsafe {
        if RegGetValueW(
            HKEY_CURRENT_USER,
            key,
            name,
            RRF_RT_REG_SZ,
            None,
            Some(data.as_mut_ptr().cast()),
            Some(&mut len),
        )
        .is_err()
        {
            return String::new();
        }
    }
    String::from_utf16_lossy(&data[..(len as usize / 2).saturating_sub(1)])
}
fn write(key: PCWSTR, name: PCWSTR, value: &str) -> io::Result<()> {
    let text: Vec<u16> = value.encode_utf16().chain([0]).collect();
    unsafe {
        RegSetKeyValueW(
            HKEY_CURRENT_USER,
            key,
            name,
            REG_SZ.0,
            Some(text.as_ptr().cast()),
            (text.len() * 2) as u32,
        )
        .ok()?
    }
    Ok(())
}
fn command() -> io::Result<String> {
    Ok(format!("\"{}\" --serve", env::current_exe()?.display()))
}
pub fn registered() -> bool {
    command().is_ok_and(|cmd| read(RUN, NAME).eq_ignore_ascii_case(&cmd))
}
pub fn selected() -> String {
    read(PREFERENCES, OUTPUT)
}

unsafe fn device_id(d: &IMMDevice) -> Result<String> {
    let id = d.GetId()?;
    let text = id.to_string();
    CoTaskMemFree(Some(id.as_ptr().cast()));
    Ok(text?)
}
unsafe fn label(d: &IMMDevice) -> Result<String> {
    let store = d.OpenPropertyStore(STGM_READ)?;
    let mut value = store.GetValue(&PKEY_Device_FriendlyName)?;
    let text = PropVariantToStringAlloc(&value);
    PropVariantClear(&mut value)?;
    let ptr = text?;
    let name = ptr.to_string();
    CoTaskMemFree(Some(ptr.as_ptr().cast()));
    Ok(name?)
}
unsafe fn enumerator() -> Result<IMMDeviceEnumerator> {
    CoCreateInstance(&MMDeviceEnumerator, None, CLSCTX_ALL)
}
pub unsafe fn resolve(preferred: &str) -> Result<(IMMDevice, String)> {
    let en = enumerator()?;
    let device = if preferred.is_empty() {
        en.GetDefaultAudioEndpoint(eRender, eConsole)?
    } else {
        // An unplugged headset must not silently redirect analysis to a different output.
        let d = en.GetDevice(&HSTRING::from(preferred))?;
        if d.GetState()? != DEVICE_STATE_ACTIVE {
            return Err(windows::core::Error::new(
                windows::core::HRESULT(-1),
                "Output unavailable",
            ));
        }
        d
    };
    let id = device_id(&device)?;
    Ok((device, id))
}

struct Options {
    items: Vec<(String, String)>,
    index: usize,
    enabled: bool,
}
impl Options {
    unsafe fn load() -> Result<Self> {
        let en = enumerator()?;
        let devices = en.EnumAudioEndpoints(eRender, DEVICE_STATE_ACTIVE)?;
        let default = en
            .GetDefaultAudioEndpoint(eRender, eConsole)
            .and_then(|d| device_id(&d))
            .unwrap_or_default();
        let saved = selected();
        let mut items = vec![(
            String::new(),
            "Theo thiết bị mặc định của Windows".to_owned(),
        )];
        for i in 0..devices.GetCount()? {
            let d = devices.Item(i)?;
            let id = device_id(&d)?;
            let name = label(&d).unwrap_or_else(|_| format!("Thiết bị phát {}", i + 1));
            let tag = if id == default {
                "  ·  mặc định"
            } else {
                ""
            };
            items.push((id, format!("{} · {name}{tag}", i + 1)));
        }
        let index = items
            .iter()
            .position(|(id, _)| *id == saved)
            .unwrap_or_else(|| {
                items.push((saved, "Thiết bị đã lưu đang ngắt kết nối".into()));
                items.len() - 1
            });
        Ok(Self {
            items,
            index,
            enabled: !read(RUN, NAME).is_empty(),
        })
    }
}

// A standard dialog template in dialog units inherits the system DPI and keyboard navigation.
fn template(enabled: bool) -> Vec<u32> {
    fn string(t: &mut Vec<u16>, s: &str) {
        t.extend(s.encode_utf16());
        t.push(0)
    }
    let style = WS_POPUP.0
        | WS_CAPTION.0
        | WS_SYSMENU.0
        | DS_SETFONT as u32
        | DS_CENTER as u32
        | DS_MODALFRAME as u32;
    let mut t = vec![
        style as u16,
        (style >> 16) as u16,
        0,
        0,
        7,
        0,
        0,
        298,
        139,
        0,
        0,
    ];
    string(&mut t, "AudioWide 2.9  ·  Âm thanh Windows");
    t.push(10);
    string(&mut t, "Segoe UI");
    let tab = WS_TABSTOP.0;
    let buttons=[
        (0x82,101,0,12,10,274,12,"Chọn loa hoặc tai nghe đang phát nhạc"),
        (0x85,102,tab|WS_VSCROLL.0|CBS_DROPDOWNLIST as u32,12,26,274,140,""),
        (0x82,103,0,12,48,274,28,"Lưu theo thiết bị, kể cả khi thứ tự thay đổi. Chỉ phân tích tiếng phát ra khi tiện ích yêu cầu. Không ghi âm, không lấy hình hoặc mic."),
        (0x82,104,0,12,82,274,15,if enabled{"Đã bật khởi động cùng Windows"}else{"Chưa bật khởi động cùng Windows"}),
        (0x80,1,tab|BS_DEFPUSHBUTTON as u32,12,106,142,22,"Lưu và chạy cùng Windows"),
        (0x80,3,tab|if enabled{0}else{WS_DISABLED.0},159,106,80,22,"Tắt tự chạy"),
        (0x80,2,tab,244,106,42,22,"Hủy"),
    ];
    for (class, id, flags, x, y, w, h, title) in buttons {
        if t.len() % 2 != 0 {
            t.push(0)
        }
        let style = WS_CHILD.0 | WS_VISIBLE.0 | flags;
        t.extend([
            style as u16,
            (style >> 16) as u16,
            0,
            0,
            x,
            y,
            w,
            h,
            id,
            0xffff,
            class,
        ]);
        string(&mut t, title);
        t.push(0);
    }
    if t.len() % 2 != 0 {
        t.push(0)
    }
    t.chunks_exact(2)
        .map(|s| s[0] as u32 | ((s[1] as u32) << 16))
        .collect()
}
unsafe extern "system" fn dialog(hwnd: HWND, msg: u32, wp: WPARAM, lp: LPARAM) -> isize {
    match msg {
        WM_INITDIALOG => {
            // The modal call owns Options until this dialog closes. The combo copies each string.
            let options = &*(lp.0 as *const Options);
            for (_, s) in &options.items {
                let text = HSTRING::from(s);
                SendDlgItemMessageW(
                    hwnd,
                    102,
                    CB_ADDSTRING,
                    WPARAM(0),
                    LPARAM(text.as_ptr() as isize),
                );
            }
            SendDlgItemMessageW(hwnd, 102, CB_SETCURSEL, WPARAM(options.index), LPARAM(0));
            #[cfg(test)]
            {
                // End the modal test before it becomes visible. Validate the actual Win32 selection.
                let chosen = SendDlgItemMessageW(hwnd, 102, CB_GETCURSEL, WPARAM(0), LPARAM(0)).0;
                let _ = EndDialog(hwnd, 100 + chosen);
            }
            1
        }
        WM_COMMAND => {
            let action = match wp.0 & 0xffff {
                1 => {
                    let index =
                        SendDlgItemMessageW(hwnd, 102, CB_GETCURSEL, WPARAM(0), LPARAM(0)).0;
                    if index < 0 {
                        return 1;
                    }
                    100 + index
                }
                2 => 0,
                3 => 3,
                _ => return 0,
            };
            let _ = EndDialog(hwnd, action);
            1
        }
        _ => 0,
    }
}
fn unregister() -> io::Result<()> {
    if !read(RUN, NAME).is_empty() {
        unsafe { RegDeleteKeyValueW(HKEY_CURRENT_USER, RUN, NAME) }.ok()?
    }
    Ok(())
}
fn enable(id: &str) -> io::Result<()> {
    let exe = env::current_exe()?;
    let cmd = command()?;
    let old = read(RUN, NAME);
    let old_id = selected();
    let same = old.eq_ignore_ascii_case(&cmd);
    // 2.0 watches its Run value every second. Only migrate after the user presses Save.
    if !old.is_empty() && !same {
        unregister()?
    }
    let result = (|| -> io::Result<()> {
        if !same {
            let until = Instant::now() + Duration::from_secs(4);
            loop {
                match TcpListener::bind(ADDRESS) {
                    Ok(_) => break,
                    Err(_) if Instant::now() < until => thread::sleep(Duration::from_millis(90)),
                    Err(e) => return Err(e),
                }
            }
        }
        write(PREFERENCES, OUTPUT, id)?;
        write(RUN, NAME, &cmd)?;
        // An existing server picks up the new ID on its next poll. Only one can bind.
        if !same || TcpListener::bind(ADDRESS).is_ok() {
            std::process::Command::new(exe).arg("--serve").spawn()?;
        }
        Ok(())
    })();
    if result.is_err() {
        let _ = write(PREFERENCES, OUTPUT, &old_id);
        if old.is_empty() {
            let _ = unregister();
        } else {
            let _ = write(RUN, NAME, &old);
        }
    }
    result
}
pub fn configure() -> io::Result<()> {
    let options = unsafe { Options::load()? };
    let data = template(options.enabled);
    let action = unsafe {
        DialogBoxIndirectParamW(
            None,
            data.as_ptr().cast(),
            None,
            Some(dialog),
            LPARAM(&options as *const _ as isize),
        )
    };
    match action {
        -1 => return Err(io::Error::last_os_error()),
        3 => {
            if ask(
                "Dừng AudioWide và tắt tự khởi động? Thiết bị đã chọn vẫn được lưu.",
                MB_YESNO | MB_ICONQUESTION,
            ) {
                unregister()?
            }
        }
        i if i >= 100 => {
            let (id, name) = options
                .items
                .get((i - 100) as usize)
                .ok_or_else(|| io::Error::other("Thiết bị không hợp lệ"))?;
            if !id.is_empty() && unsafe { resolve(id) }.is_err() {
                return Err(io::Error::other(
                    "Hãy kết nối lại thiết bị hoặc chọn đầu phát khác.",
                ));
            }
            enable(id)?;
            ask(&format!("Đã lưu {name}.\n\nTrong AudioWide, bật Tự động Windows. Mở lại bảng này bất cứ lúc nào để đổi thiết bị."),MB_OK|MB_ICONINFORMATION);
        }
        _ => {}
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn saves_replaces_and_clears_an_output_in_an_isolated_key() {
        let key = HSTRING::from(format!("Software\\AudioWide-QA-{}", std::process::id()));
        let key = PCWSTR(key.as_ptr());
        for id in ["{test-device-A}", "{test-device-B}", ""] {
            write(key, OUTPUT, id).unwrap();
            assert_eq!(read(key, OUTPUT), id);
        }
        unsafe {
            RegDeleteKeyW(HKEY_CURRENT_USER, key).ok().unwrap();
        }
    }
    #[test]
    fn dialog_selects_saved_endpoint() {
        let list = Options {
            items: vec![
                ("".into(), "Default".into()),
                ("one".into(), "A".into()),
                ("two".into(), "B".into()),
            ],
            index: 2,
            enabled: true,
        };
        let data = template(true);
        let action = unsafe {
            DialogBoxIndirectParamW(
                None,
                data.as_ptr().cast(),
                None,
                Some(dialog),
                LPARAM(&list as *const _ as isize),
            )
        };
        assert_eq!(action, 102);
    }
    #[test]
    fn actual_outputs() {
        unsafe {
            CoInitializeEx(None, COINIT_MULTITHREADED).ok().unwrap();
            let list = Options::load().unwrap();
            assert_eq!(list.items[0].0, "");
            for (id, name) in &list.items {
                println!("{name}");
                if !id.is_empty() && !name.contains("ngắt kết nối") {
                    assert_eq!(resolve(id).unwrap().1, *id)
                }
            }
            CoUninitialize();
        }
    }
}
