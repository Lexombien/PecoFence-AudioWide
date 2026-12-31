(function () {
  "use strict";

  var BRIDGE_URL = "http://127.0.0.1:18765/fft";
  var COVER_BASE_URL = "http://127.0.0.1:18765/cover/";

  // Local Wide edition based on sxk-sxk Audio Visualizer 1.1.2.
  var MIN_COLS = 16, MAX_COLS = 256, DEFAULT_COLS = 96;
  var BANDS = DEFAULT_COLS, hostColumns = DEFAULT_COLS;
  var columnModes = ["bars", "lano", "monstercat", "cube", "matrix"];
  var columnInput = document.getElementById("columns");
  var fewer = document.getElementById("fewer"), more = document.getElementById("more");
  var edgeGain = new Float32Array(MAX_COLS), tapered = null;
  var subAnalyser = null, subBins = null, nextSubRead = 0;
  var fastAnalyser = null, fastBins = null, plan = null;
  var raw = new Float32Array(MAX_COLS);
  var bassBands = 16, usingBridge = false;

  var I18N = {
    en: {
      modes: {
        bars: "Lines",
        lano: "Lano",
        monstercat: "Monstercat",
        cube: "Cube",
        wave: "Wave",
        matrix: "Dots",
        trapnation: "TrapNation",
        frost: "Frost",
        ocean: "Ocean",
        triad: "The Dark Triad"
      },
      auto: "Auto",
      sys: "Sys",
      mic: "Mic",
      live: "LIVE",
      idle: "Idle",
      offline: "Bridge",
      tipLive: "Live audio active",
      tipIdle: "Audio bridge connected, waiting for sound",
      tipOffline: "Audio settings",
      tipPrev: "Previous style",
      tipNext: "Next style",
      tipGain: "Sensitivity",
      tipSys: "Capture system audio (enable Share system audio)",
      tipMic: "Capture microphone / Stereo Mix"
    },
    vi: {
      modes: {bars:"Vạch", lano:"Lano", monstercat:"Monstercat", cube:"Khối", wave:"Sóng",
              matrix:"Chấm", trapnation:"TrapNation", frost:"Frost", ocean:"Ocean", triad:"The Dark Triad"},
      auto:"Tự động", sys:"Hệ thống", mic:"Micrô", live:"Đang phát", idle:"Chờ", offline:"Chưa kết nối",
      tipLive:"Đang nhận âm thanh", tipIdle:"Đang chờ âm thanh",
      tipOffline:"Mở cài đặt âm thanh", tipPrev:"Kiểu trước",
      tipNext:"Kiểu tiếp theo", tipGain:"Độ nhạy",
      tipSys:"Chọn âm thanh hệ thống và bật chia sẻ âm thanh",
      tipMic:"Dùng micrô hoặc nguồn trộn âm thanh"
    }
  };

  var MODE_IDS = window.audioStyles.map(function (entry) {
    I18N.vi.modes[entry[0]] = entry[1];
    I18N.en.modes[entry[0]] = entry[2];
    return entry[0];
  });
  columnModes.push("mirror","led","skyline","corona","iris","frame","sides","halo");
  var studio = window.createStudio({
    pickSys: function(){ startWebAudio("sys", true); },
    isColumn: function(id){return columnModes.includes(id)},
    changeResponse: function(){
      plan=null;velBands.fill(0);nextSubRead=0;
      if(fastAnalyser)fastAnalyser.smoothingTimeConstant=cfg.fastResponse?0.1:0.36;
    },
    select: function (id) { state.mode=id; saveLocalPrefs(); syncUi(); },
    changeRange: function () {
      plan = null;
      targetBands.fill(0); smoothBands.fill(0); peakBands.fill(0); velBands.fill(0);
      if (webAudioCtx) {
        var n = studio.config.hi > 16384 ? 48000 : 32768;
        if (webAudioStream && webAudioCtx.sampleRate !== n) {
          webAudioCtx.close().catch(function () {});
          try { connectAudio(webAudioStream); }
          catch (e) { stopWebAudio(); }
        }
      }
    },
    changeAuto: function (enabled) {
      if (enabled) stopWebAudio();
      usingBridge = false; bridgeKind = "offline"; plan = null;
      if (webAudioKind === "none") { targetBands.fill(0); setBridgeState("offline"); }
      schedulePoll(10); syncUi();
    }
  });
  var cfg = studio.config, bridgeKind = "offline", bridgeRev = 0;
  var MODE_VALID = {};
  for (var mi = 0; mi < MODE_IDS.length; mi++) MODE_VALID[MODE_IDS[mi]] = true;

  var GAIN_ORDER = ["auto", "low", "medium", "high"];
  var GAIN_MULTIPLIERS = { low: 1.0, medium: 1.7, high: 2.6 };

  var canvas = document.getElementById("viz");
  var ctx = canvas.getContext("2d");
  var stage = document.getElementById("stage");
  var btnPrev = document.getElementById("btn-prev");
  var btnNext = document.getElementById("btn-next");
  var btnMode = document.getElementById("btn-mode");
  var btnGain = document.getElementById("btn-gain");
  var btnSys = document.getElementById("btn-sys");
  var btnMic = document.getElementById("btn-mic");
  var statusBadge = document.getElementById("status-badge");
  var statusLabel = document.getElementById("status-label");

  var state = {
    mode: "monstercat",
    columns: DEFAULT_COLS,
    sensitivity: "auto",
    glow: true,
    showTrack: false,
    theme: "dark",
    lang: "vi",
    visible: true,
    bridgeState: "offline",
    media: null,
    width: 360,
    height: 200,
    dpr: 1
  };

  var targetBands = new Float32Array(MAX_COLS);
  var smoothBands = new Float32Array(MAX_COLS);
  var velBands = new Float32Array(MAX_COLS);
  var peakBands = new Float32Array(MAX_COLS);
  var peakHold = new Float32Array(MAX_COLS);
  var trapLayers = [
    new Float32Array(MAX_COLS),
    new Float32Array(MAX_COLS),
    new Float32Array(MAX_COLS),
    new Float32Array(MAX_COLS)
  ];

  var autoGain = 1.65;
  var phase = 0;
  var triadAngle = 0;
  var lastFrameMs = 0;
  var rafId = 0;

  var pollTimer = 0;
  var pollInFlight = false;
  var offlineFailures = 0;

  // Built-in Web Audio capture ("none" | "sys" | "mic")
  var webAudioKind = "none", captureRequest = 0;
  var outputName="", streamName="", lastHostSettings=null;
  var webAudioCtx = null;
  var webAudioAnalyser = null;
  var webAudioStream = null;
  var webAudioFreqBuf = null;
  var webAudioBandOut = new Float32Array(MAX_COLS);

  function stopWebAudio() {
    captureRequest++;
    streamName="";
    webAudioKind = "none";
    if (webAudioStream) {
      var tracks = webAudioStream.getTracks();
      for (var i = 0; i < tracks.length; i++) {
        try { tracks[i].stop(); } catch (e) {}
      }
      webAudioStream = null;
    }
    if (webAudioCtx) {
      try { webAudioCtx.close(); } catch (e) {}
      webAudioCtx = null;
    }
    subAnalyser = subBins = fastAnalyser = fastBins = plan = null;
    nextSubRead = 0;
    webAudioAnalyser = null;
    webAudioFreqBuf = null;
    targetBands.fill(0);
    setBridgeState("offline");
    if (cfg.automatic) schedulePoll(20);
    syncUi();
  }

  function connectAudio(stream) {
    var AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) throw Error("Web Audio unavailable");

    var ctxAudio;
    // A one-second sub-bass window gives 1 Hz bins at 32768 samples/s.
    try { ctxAudio = new AudioCtx({ sampleRate: cfg.hi > 16384 ? 48000 : 32768 }); }
    catch (e) { ctxAudio = new AudioCtx(); }
    webAudioCtx = ctxAudio;
    var src = ctxAudio.createMediaStreamSource(stream);
    function connectAnalyser(size, smoothing) {
      var node = ctxAudio.createAnalyser();
      node.fftSize = size;
      node.minDecibels = -88;
      node.maxDecibels = -14;
      node.smoothingTimeConstant = smoothing;
      src.connect(node);
      return node;
    }
    subAnalyser = connectAnalyser(32768, 0.08);
    subBins = new Uint8Array(subAnalyser.frequencyBinCount);
    var analyser = connectAnalyser(8192, 0.32);
    fastAnalyser = connectAnalyser(2048, cfg.fastResponse ? 0.1 : 0.36);
    fastBins = new Uint8Array(fastAnalyser.frequencyBinCount);
    usingBridge = false;
    plan = null;
    webAudioAnalyser = analyser;
    webAudioFreqBuf = new Uint8Array(analyser.frequencyBinCount);
    nextSubRead = 0;
    studio.warnRate(ctxAudio.sampleRate);

  }

  async function startWebAudio(kind, reselect) {
    if (!reselect && webAudioKind === kind) {
      stopWebAudio();
      return;
    }
    // A new picker is always user-initiated. Cancelling keeps the previous audio.
    var request=++captureRequest, stream, vi=tr()===I18N.vi;
    try {
      stream=await (kind==="sys" ?
        navigator.mediaDevices.getDisplayMedia({video:true,audio:true,systemAudio:"include"}) :
        navigator.mediaDevices.getUserMedia({audio:{echoCancellation:false,noiseSuppression:false,autoGainControl:false},video:false}));
    } catch(e) {
      if(request===captureRequest)studio.tell(vi?"Chưa đổi nguồn. Hãy kiểm tra quyền chia sẻ.":"Source unchanged. Check sharing permission.");
      return;
    }
    if(request!==captureRequest){stream.getTracks().forEach(track=>track.stop());return}
    for(const track of stream.getVideoTracks()){track.stop();stream.removeTrack(track)}
    const audio=stream.getAudioTracks()[0];
    if(!audio || audio.readyState==="ended"){
      stream.getTracks().forEach(track=>track.stop());
      studio.tell(vi?"Chưa có tiếng. Bật “Chia sẻ âm thanh hệ thống”.":"Enable Share with system audio.");
      return;
    }
    stopWebAudio();
    webAudioStream=stream; webAudioKind=kind;
    // Use the audio track label only. A shared window title is not an output device.
    streamName=String(audio.label||"").trim().slice(0,180);
    try{connectAudio(stream)}catch(e){stopWebAudio();return}
    audio.addEventListener("ended",function(){if(webAudioStream===stream)stopWebAudio()});
    setBridgeState("live");
    syncUi();
  }

  // The same horizontal position always means the same frequency, even
  // after resizing. The 1 Hz offset gives low bass more room near centre.
  function frequencyAt(x) {
    return (cfg.lo + 1) * Math.pow((cfg.hi + 1) / (cfg.lo + 1), x) - 1;
  }

  function makePlan(sr, remote) {
    var table = [];
    // The shortest window is already available on both sources. Use the
    // middle window only where the short FFT cannot separate bass from DC.
    var short=remote?(remote.fft||4096):fastBins.length*2;
    var crossover=Math.max(32,2.5*sr/short);
    bassBands = 0;
    for (var i = 0; i < BANDS; i++) {
      var a = frequencyAt(i / BANDS), b = frequencyAt((i + 1) / BANDS);
      var center = frequencyAt((i + 0.5) / BANDS);
      if (center <= 135) bassBands++;
      var key = cfg.fastResponse ? (center < crossover ? "mid" : "v") :
        (center < 40 ? "low" : center < 500 ? "mid" : "v");
      var bins = remote ? remote[key] : key === "low" ? subBins : key === "mid" ? webAudioFreqBuf : fastBins;
      var n = remote ? (key === "low" ? 65536 : key === "mid" ? short*4 : short) : bins.length * 2;
      var scale = n / sr;
      var x = Math.max(1, Math.min(bins.length - 1, center * scale));
      var first = Math.max(1, Math.ceil(a * scale));
      var last = Math.min(bins.length - 1, i === BANDS - 1 ? Math.round(b * scale) : Math.ceil(b * scale) - 1);
      table.push({ key: key, bins: remote ? null : bins, first: first, last: last, bin: Math.floor(x),
        fraction: x - Math.floor(x), narrow: (b - a) * scale < 1, unavailable: a >= sr / 2,
        tilt: 0.86 + 0.28 * Math.min(1, Math.max(0, Math.log2(center / 100) / 5)) });
    }
    table.rate = sr;
    table.short = short;
    table.remote = !!remote;
    return table;
  }

  function sampleWebAudio() {
    if (webAudioKind === "none" || !webAudioAnalyser || !fastAnalyser || !subAnalyser || !webAudioCtx) return false;
    if (!plan || plan.remote) plan = makePlan(webAudioCtx.sampleRate);
    var now = performance.now();
    if (!cfg.fastResponse && now >= nextSubRead) {
      subAnalyser.getByteFrequencyData(subBins);
      nextSubRead = now + 80;
    }
    webAudioAnalyser.getByteFrequencyData(webAudioFreqBuf);
    fastAnalyser.getByteFrequencyData(fastBins);
    return readSpectrum(null);
  }

  function readSpectrum(remote) {
    var bassActive=studio.air.feedBass(remote ? remote.v : fastBins,plan.rate,plan.short);
    var peakVal=0;
    for (var i=0;i<BANDS;i++) {
      var p=plan[i], bins=remote ? remote[p.key] : p.bins;
      if (p.unavailable) { webAudioBandOut[i] = 0; continue; }
      var energy=0;
      if (p.narrow || p.last < p.first) {
        // Very narrow bass bands may share bins. Interpolate, do not invent detail.
        energy=bins[p.bin]*(1-p.fraction)+bins[Math.min(p.bin+1,bins.length-1)]*p.fraction;
      } else {
        var sum=0, high=0;
        for (var k=p.first;k<=p.last;k++) {
          var v=bins[k];
          sum+=v*v;
          high=Math.max(high,v);
        }
        // Preserve narrow peaks in the wider upper bands.
        energy=0.56*high+0.44*Math.sqrt(sum/(p.last-p.first+1));
      }
      peakVal=Math.max(peakVal,energy);
      var level=Math.max(0,(energy-10)/245);
      webAudioBandOut[i]=255*Math.pow(level,0.90)*p.tilt;
    }
    var active=peakVal>13;
    setBridgeState(active || bassActive ? "live" : "idle");
    ingestSpectrum(webAudioBandOut,active,true);
    return true;
  }

  var coverNameLoaded = "";
  var coverBitmap = null;
  var coverReady = false;
  var coverFetching = false;
  var lastCoverRetryMs = 0;

  function tr() {
    if (I18N[state.lang]) return I18N[state.lang];
    if (/^vi-/i.test(state.lang)) return I18N.vi;
    return I18N.en;
  }

  function decodeBase64ToBitmap(b64, mime, expectedKey) {
    try {
      var binStr = atob(b64);
      var len = binStr.length;
      var bytes = new Uint8Array(len);
      for (var i = 0; i < len; i++) bytes[i] = binStr.charCodeAt(i);
      var blob = new Blob([bytes], { type: mime || "image/png" });
      if (typeof createImageBitmap === "function") {
        createImageBitmap(blob).then(
          function (bmp) {
            if (expectedKey === coverNameLoaded) {
              if (coverBitmap && coverBitmap.close) {
                try { coverBitmap.close(); } catch (e) {}
              }
              coverBitmap = bmp;
              coverReady = true;
            } else if (bmp && bmp.close) {
              try { bmp.close(); } catch (e) {}
            }
          },
          function () {}
        );
      }
    } catch (e) {}
  }

  function fetchCoverByName(name) {
    if (coverFetching) return;
    if (typeof window.pf === "undefined" || !window.pf.http || !window.pf.http.get) return;

    var key = name || "latest";
    coverFetching = true;
    coverNameLoaded = key;

    window.pf.http.get(COVER_BASE_URL + encodeURIComponent(key)).then(
      function (res) {
        coverFetching = false;
        if (!res || res.status !== 200 || !res.body) return;
        try {
          var data = JSON.parse(res.body);
          if (data && data.b64) {
            var resolvedName = data.name || key;
            coverNameLoaded = resolvedName;
            decodeBase64ToBitmap(data.b64, data.mime || "image/png", resolvedName);
          }
        } catch (e) {}
      },
      function () {
        coverFetching = false;
        if (coverNameLoaded === key) coverNameLoaded = "";
      }
    );
  }

  function updateMedia(mediaObj) {
    state.media = mediaObj || null;
    studio.controls.session(state.media);
    syncUi();

    if (!cfg.cover || bridgeKind === "windows") return;
    var nextCover = (state.media && state.media.cover) ? String(state.media.cover) : "";
    if (!nextCover) {
      if (!coverReady && !coverFetching) fetchCoverByName("latest");
      return;
    }
    if (nextCover === coverNameLoaded && coverReady) return;
    fetchCoverByName(nextCover);
  }

  function refreshMedia() {
    if (typeof window.pf === "undefined" || !window.pf.media || !window.pf.media.current) return;
    window.pf.media.current().then(
      function (m) { updateMedia(m); },
      function () {}
    );
  }

  function loadLocalPrefs() {
    try {
      var savedMode = localStorage.getItem("wide_mode");
      var savedGain = localStorage.getItem("wide_gain");
      var saved = Number(localStorage.getItem("wide_columns"));
      var previousHost = Number(localStorage.getItem("wide_host_columns"));
      if (saved && previousHost === hostColumns) state.columns = clampColumns(saved);
      if (MODE_VALID[savedMode]) state.mode = savedMode;
      if (GAIN_ORDER.indexOf(savedGain) >= 0) state.sensitivity = savedGain;
    } catch (e) {}
  }

  function saveLocalPrefs() {
    try {
      localStorage.setItem("wide_mode", state.mode);
      localStorage.setItem("wide_gain", state.sensitivity);
      localStorage.setItem("wide_columns", String(state.columns));
      localStorage.setItem("wide_host_columns", String(hostColumns));
    } catch (e) {}
  }

  function applySettings(settings) {
    if (!settings) return;
    if (settings.columns != null && clampColumns(settings.columns) !== hostColumns) {
      hostColumns = state.columns = clampColumns(settings.columns);
    }
    if (MODE_VALID[settings.mode]) state.mode = settings.mode;
    if (GAIN_ORDER.indexOf(settings.sensitivity) >= 0) state.sensitivity = settings.sensitivity;
    if (typeof settings.glow === "boolean") state.glow = settings.glow;
    if (typeof settings.showTrack === "boolean") state.showTrack = settings.showTrack;
    syncUi();
  }

  function applyTheme(theme) {
    state.theme = theme === "light" ? "light" : "dark";
    if (state.theme === "light") {
      document.documentElement.classList.add("theme-light");
    } else {
      document.documentElement.classList.remove("theme-light");
    }
  }

  function applyLang(lang) {
    state.lang = lang || "en";
    document.documentElement.lang = state.lang;
    syncUi();
  }

  function clampColumns(value) {
    var n = Number(value);
    return Number.isFinite(n) ? Math.min(MAX_COLS, Math.max(MIN_COLS, Math.round(n))) : DEFAULT_COLS;
  }

  function setColumns(value) {
    if (value !== "") state.columns = clampColumns(value);
    columnInput.value = state.columns;
    syncUi();
    saveLocalPrefs();
  }

  // Reset only when the axis changes. No allocations on the animation path.
  function configureBands(count, isColumn) {
    if (count === BANDS && tapered === isColumn) return;
    tapered = isColumn;
    BANDS = count;
    plan = null;
    bassBands = Math.max(1, Math.round(BANDS * 15 / 96));
    [smoothBands, targetBands, velBands, peakBands, peakHold].concat(trapLayers)
      .forEach(function (a) { a.fill(0); });
    for (var i = 0; i < BANDS; i++) {
      var x = i / (BANDS - 1);
      var u = Math.max(0, Math.min(1, (Math.min(x, 1 - x) - 0.05) / 0.24));
      edgeGain[i] = isColumn ? 0.08 + 0.92 * u * u * (3 - 2 * u) : 1;
    }
  }

  function syncUi() {
    var t = tr();
    btnMode.textContent = t.modes[state.mode] || state.mode;
    var vi = t === I18N.vi;
    var isColumn = columnModes.indexOf(state.mode) >= 0;
    configureBands(isColumn ? state.columns : DEFAULT_COLS, isColumn);
    document.getElementById("column-tools").hidden = !isColumn;
    document.getElementById("column-label").textContent = vi ? "Cột" : "Cols";
    columnInput.title = vi ? "Số cột (16–256)" : "Columns (16–256)";
    if (document.activeElement !== columnInput) columnInput.value = state.columns;
    fewer.title = vi ? "Giảm số cột" : "Fewer columns";
    more.title = vi ? "Tăng số cột" : "More columns";
    fewer.disabled = state.columns <= MIN_COLS;
    more.disabled = state.columns >= MAX_COLS;
    document.getElementById("dock").setAttribute("aria-label",vi ? "Điều khiển phổ nhạc" : "Visualizer controls");
    document.querySelector(".m3-switcher").setAttribute("aria-label",vi ? "Kiểu hiển thị" : "Style");
    btnPrev.title = t.tipPrev;
    btnNext.title = t.tipNext;
    btnMode.title = vi ? "Bấm để chọn hiệu ứng · Cuộn để chỉnh kích thước" : "Click to choose · Scroll to resize the effect";
    btnGain.title = t.tipGain;
    btnSys.textContent = t.sys;
    btnSys.title = t.tipSys;
    btnMic.textContent = t.mic;
    btnMic.title = t.tipMic;

    if (webAudioKind === "sys") btnSys.classList.add("active");
    else btnSys.classList.remove("active");

    if (webAudioKind === "mic") btnMic.classList.add("active");
    else btnMic.classList.remove("active");

    if (state.sensitivity === "auto") {
      btnGain.textContent = t.auto;
    } else if (state.sensitivity === "low") {
      btnGain.textContent = "x1.0";
    } else if (state.sensitivity === "medium") {
      btnGain.textContent = "x1.7";
    } else {
      btnGain.textContent = "x2.6";
    }

    statusBadge.classList.remove("live", "idle", "offline");
    statusBadge.classList.add(state.bridgeState);
    if (state.bridgeState === "live") {
      statusLabel.textContent = t.live;
      statusBadge.title = t.tipLive;
    } else if (state.bridgeState === "idle") {
      statusLabel.textContent = t.idle;
      statusBadge.title = t.tipIdle;
    } else {
      statusLabel.textContent = t.offline;
      statusBadge.title = t.tipOffline;
    }

    var sourceName=bridgeKind==="windows"&&bridgeRev===29?"windows29":
      bridgeKind==="windows"&&bridgeRev===30?"windows30":bridgeKind;
    studio.device(webAudioKind==="none" ? (cfg.automatic&&bridgeKind==="windows"?outputName:"") : streamName);
    studio.sync(vi, state.mode, webAudioKind === "none" ? (cfg.automatic ? sourceName : "off") : webAudioKind);
    if (webAudioKind === "none" && !cfg.automatic) statusLabel.textContent = vi ? "Đã tắt" : "Off";
    else if (webAudioKind === "none" && bridgeKind === "windows") statusLabel.textContent = "AudioWide";
    if(streamName && webAudioKind!=="none")statusBadge.title=streamName;
    if(outputName&&webAudioKind==="none"&&cfg.automatic&&bridgeKind==="windows")statusBadge.title=outputName;
    studio.track.sync(vi,state.showTrack,state.media);
  }

  function cycleMode(delta) {
    var idx = MODE_IDS.indexOf(state.mode);
    if (idx < 0) idx = 0;
    state.mode = MODE_IDS[(idx + delta + MODE_IDS.length) % MODE_IDS.length];
    saveLocalPrefs();
    syncUi();
  }

  function resizeCanvas() {
    var rect = canvas.getBoundingClientRect();
    var w = Math.max(64, Math.round(rect.width));
    var h = Math.max(48, Math.round(rect.height));
    var dpr = Math.min(2, window.devicePixelRatio || 1);

    state.width = w;
    state.height = h;
    state.dpr = dpr;

    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  function schedulePoll(delayMs) {
    if (pollTimer) {
      clearTimeout(pollTimer);
      pollTimer = 0;
    }
    if (!state.visible) return;
    pollTimer = setTimeout(pollBridge, delayMs);
  }

  function pollBridge() {
    pollTimer = 0;
    if (!state.visible) return;
    if (webAudioKind !== "none") {
      // Built-in Web Audio capture is active; skip loopback polling until stopped
      schedulePoll(1000);
      return;
    }
    if (!cfg.automatic) return;
    if (pollInFlight) {
      schedulePoll(35);
      return;
    }
    if (typeof window.pf === "undefined" || !window.pf.http || !window.pf.http.get) {
      setBridgeState("offline");
      schedulePoll(2000);
      return;
    }

    pollInFlight = true;
    var requestStart=performance.now();
    window.pf.http.get(BRIDGE_URL).then(
      function (res) {
        pollInFlight = false;
        if (!cfg.automatic || !state.visible) return;
        if (webAudioKind !== "none") { schedulePoll(1000); return; }
        if (!res || res.status !== 200 || !res.body) {
          handleBridgeFailure();
          return;
        }
        try {
          var payload = JSON.parse(res.body);
          if (payload && payload.aw === 2) {
            var nextKind = payload.error ? "error" : "windows";
            var output=typeof payload.output==="string"?payload.output.trim().slice(0,180):"";
            if (bridgeKind !== nextKind || !usingBridge || bridgeRev!==(payload.rev||0) || outputName!==output) {
              outputName=output;
              bridgeRev=payload.rev||0;
              bridgeKind = nextKind; usingBridge = true; plan = null; syncUi();
            }
            offlineFailures = 0;
            if (payload.idle || payload.error) {
              targetBands.fill(0); setBridgeState(payload.error ? "offline" : "idle");
              schedulePoll(payload.error ? 1500 : cfg.fastResponse ? 60 : 110);
            } else {
              if (!(payload.sr >= 8000 && payload.sr <= 384000) ||
                  ![payload.low,payload.mid,payload.v].every(function (v) {return Array.isArray(v) && v.length >= 4;})) throw Error("FFT");
              if (payload.fft!=null && ![1024,2048,3072,4096,6144,8192].includes(payload.fft)) throw Error("FFT size");
              if (!plan || !plan.remote || plan.rate !== payload.sr || plan.short !== (payload.fft||4096)) plan = makePlan(payload.sr, payload);
              readSpectrum(payload);
              // Budget for the local request itself. Only one poll may be in flight.
              schedulePoll(Math.max(3,(cfg.fastResponse ? 16.67 : 20)-(performance.now()-requestStart)));
            }
            return;
          }
          if (payload && Array.isArray(payload.v) && payload.v.length > 0) {
            if (!usingBridge || bridgeKind !== "legacy") { studio.air.resetBass(); bridgeKind="legacy"; usingBridge=true; bassBands=Math.round(BANDS*15/96); syncUi(); }
            offlineFailures = 0;
            var active = payload.s === 1;
            setBridgeState(active ? "live" : "idle");
            ingestSpectrum(payload.v, active);
            if (payload.c && payload.c !== coverNameLoaded && !coverFetching) {
              fetchCoverByName(payload.c);
            }
            schedulePoll(active ? 50 : 250);
            return;
          }
        } catch (e) {}
        handleBridgeFailure();
      },
      function () {
        pollInFlight = false;
        handleBridgeFailure();
      }
    );
  }

  function handleBridgeFailure() {
    if (!cfg.automatic || !state.visible) return;
    if (webAudioKind !== "none") { schedulePoll(1000); return; }
    if (usingBridge) { usingBridge=false; bridgeKind="offline"; syncUi(); }
    offlineFailures++;
    if (offlineFailures >= 2) {
      setBridgeState("offline");
    }
    for (var i = 0; i < BANDS; i++) targetBands[i] = 0;
    schedulePoll(offlineFailures > 4 ? 1500 : 400);
  }

  function setBridgeState(next) {
    if (state.bridgeState !== next) {
      if (next === "offline") studio.air.resetBass();
      state.bridgeState = next;
      syncUi();
    }
  }

  function ingestSpectrum(values, active, fromWebAudio) {
    var len = values.length;
    var frameMax = 0;
    for (var i=0;i<BANDS;i++) {
      var value;
      if (fromWebAudio) {
        value=values[i]/255;
      } else {
        // Bridge sends already grouped data. Interpolation only smooths
        // its presentation, never claim additional measured frequencies.
        var x=i*(len-1)/(BANDS-1), k=Math.floor(x), mix=x-k;
        var v0=Number(values[k])||0, v1=Number(values[Math.min(k+1,len-1)])||0;
        value=Math.pow(Math.max(0,(v0+(v1-v0)*mix)/255),0.76)*(0.82+0.75*i/(BANDS-1));
      }
      raw[i]=Math.max(0,Math.min(1.5,value));
      frameMax=Math.max(frameMax,raw[i]);
    }

    if (state.sensitivity === "auto") {
      if (active && frameMax > 0.02) {
        var ceiling = 0.91;
        var minFloor = fromWebAudio ? 0.16 : 0.14;
        var maxG = fromWebAudio ? 2.6 : 3.6;
        var desired = ceiling / Math.max(minFloor, frameMax);
        desired = Math.max(0.75, Math.min(maxG, desired));
        autoGain = autoGain * 0.88 + desired * 0.12;
      } else {
        autoGain = autoGain * 0.98 + (fromWebAudio ? 1.35 : 1.8) * 0.02;
      }
    }

    var manualScale = fromWebAudio ? 0.92 : 1.0;
    var gain = state.sensitivity === "auto"
      ? autoGain
      : ((GAIN_MULTIPLIERS[state.sensitivity] || 1.7) * manualScale);

    for (var b = 0; b < BANDS; b++) {
      var l = b > 0 ? raw[b - 1] : raw[b];
      var r = b < BANDS - 1 ? raw[b + 1] : raw[b];
      var level=(l*0.12+raw[b]*0.76+r*0.12)*gain;
      // Soft knee avoids a flat, clipped plateau when bass is strong.
      var height = level < 0.71 ? level : 1 - 0.29 * Math.exp(-(level - 0.71) / 0.29);
      targetBands[b] = active ? height * edgeGain[b] : 0;
    }
  }

  function getBassEnergy() {
    var bass=0, n=bassBands || Math.max(1,Math.ceil(BANDS/6));
    for (var i=0;i<n;i++) bass+=smoothBands[i];
    return bass/n;
  }

  function stepPhysics(dt) {
    var step = Math.min(2.2, dt / 16.667);
    var isLive = state.bridgeState === "live";
    phase += 0.036 * step;

    // A release setting is the time to 10%, independent of monitor refresh rate.
    var fall=cfg.smoothRelease ? 1-Math.exp(-Math.LN10*dt/cfg.releaseMs) : Math.min(1,0.2*step);
    var rise=1-Math.exp(-dt/8);
    var decays = [0.09, 0.14, 0.22, 0.34];
    for (var i = 0; i < BANDS; i++) {
      var target = targetBands[i];
      if (!isLive) target=0;

      var cur = smoothBands[i];
      if (cfg.fastResponse && target > cur) {
        cur+=(target-cur)*rise;
      } else if (target > cur) {
        var accel = (target - cur) * 0.48 * step;
        velBands[i] = velBands[i] * Math.pow(0.42, step) + accel;
        cur += velBands[i];
      } else {
        if(!cfg.fastResponse)velBands[i] *= Math.pow(0.5, step);
        cur += (target-cur)*fall;
      }

      if (cur < 0.002) cur = 0;
      if (cur > edgeGain[i]) cur = edgeGain[i];
      smoothBands[i] = cur;

      if (cur >= peakBands[i]) {
        peakBands[i] = cur;
        peakHold[i] = 11;
      } else if (peakHold[i] > 0) {
        peakHold[i] -= step;
      } else {
        peakBands[i] = Math.max(cur, peakBands[i] - 0.017 * step);
      }

      for (var tl = 0; tl < trapLayers.length; tl++) {
        var prev = trapLayers[tl][i];
        var rate = cur > prev ? Math.min(1, (0.35 + tl * 0.16) * step) : Math.min(1, decays[tl] * step);
        trapLayers[tl][i] = prev + (cur - prev) * rate;
      }
    }

    var bass = getBassEnergy();
    triadAngle += (0.0085 + bass * 0.022) * step;

  }

  function sampleBand(pos) {
    var clamped = Math.max(0, Math.min(BANDS - 1, pos));
    var i0 = Math.floor(clamped);
    var i1 = Math.min(BANDS - 1, i0 + 1);
    var f = clamped - i0;
    return smoothBands[i0] * (1 - f) + smoothBands[i1] * f;
  }

  function drawPillRect(x, y, w, h, r) {
    var rad = Math.min(r, w * 0.5, h * 0.5);
    ctx.beginPath();
    ctx.moveTo(x + rad, y);
    ctx.lineTo(x + w - rad, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + rad);
    ctx.lineTo(x + w, y + h - rad);
    ctx.quadraticCurveTo(x + w, y + h, x + w - rad, y + h);
    ctx.lineTo(x + rad, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - rad);
    ctx.lineTo(x, y + rad);
    ctx.quadraticCurveTo(x, y, x + rad, y);
    ctx.closePath();
  }

  function setGlow(color, blur) {
    if (state.glow) {
      ctx.shadowColor = color;
      ctx.shadowBlur = blur;
    } else {
      ctx.shadowBlur = 0;
      ctx.shadowColor = "transparent";
    }
  }

  function clearGlow() {
    ctx.shadowBlur = 0;
    ctx.shadowColor = "transparent";
  }

  function renderBarsMode() {
    var w = state.width;
    var h = state.height;
    var padX = Math.max(12, w * 0.04);
    var padTop = studio.track.top() ? 38 : Math.max(14, h * 0.1);
    var padBottom = Math.max(14, h * 0.1);
    var usableW = Math.max(48, w - padX * 2);
    var usableH = Math.max(32, h - padTop - padBottom);
    var baseY = padTop + usableH;

    var stepX = usableW / (BANDS - 1);
    var bars=studio.barLayout(stepX,BANDS,Math.min(1.8,stepX*.6));

    ctx.strokeStyle = "rgba(255, 255, 255, 0.18)";
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(padX + bars.offset, baseY);
    ctx.lineTo(padX + usableW - bars.offset, baseY);
    ctx.stroke();

    var lineGrad = ctx.createLinearGradient(0, padTop, 0, baseY);
    lineGrad.addColorStop(0, "rgba(255, 255, 255, 0.98)");
    lineGrad.addColorStop(0.7, "rgba(255, 255, 255, 0.78)");
    lineGrad.addColorStop(1, "rgba(255, 255, 255, 0.28)");

    ctx.strokeStyle = lineGrad;
    ctx.lineWidth = bars.width;
    ctx.lineCap = "round";
    setGlow("rgba(255, 255, 255, 0.45)", 6);

    ctx.beginPath();
    for (var i = 0; i < BANDS; i++) {
      var lvl = smoothBands[i];
      var x = padX + bars.offset + i*bars.step;
      var lineH = Math.max(2, lvl * usableH);
      ctx.moveTo(x, baseY);
      ctx.lineTo(x, baseY - lineH);
    }
    ctx.stroke();
    clearGlow();
  }

  function renderLanoMode() {
    var w = state.width;
    var h = state.height;
    var padX = Math.max(12, w * 0.045);
    var padTop = studio.track.top() ? 38 : Math.max(14, h * 0.1);
    var padBottom = Math.max(16, h * 0.12);
    var usableW = Math.max(48, w - padX * 2);
    var usableH = Math.max(32, h - padTop - padBottom);
    var baseY = padTop + usableH;

    var slotW = usableW / BANDS;
    var bars=studio.barLayout(slotW,BANDS,Math.min(5.2, slotW * 0.58));
    var barW=bars.width;

    ctx.fillStyle = "#ffffff";
    setGlow("rgba(255, 255, 255, 0.35)", 5);

    for (var i = 0; i < BANDS; i++) {
      var lvl = smoothBands[i];
      var shaped = Math.pow(lvl, 0.98);
      var barH = Math.max(Math.min(5.2,barW), shaped * usableH);
      var cx = padX + slotW*.5 + bars.offset + i*bars.step;
      var x = cx - barW * 0.5;
      var y = baseY - barH;

      drawPillRect(x, y, barW, barH, barW * 0.5);
      ctx.fill();
    }
    clearGlow();
  }

  function renderMonstercatMode() {
    var w = state.width;
    var h = state.height;
    var padX = Math.max(12, w * 0.04);
    var padTop = studio.track.top() ? 38 : Math.max(12, h * 0.08);
    var padBottom = Math.max(16, h * 0.12);
    var usableW = Math.max(48, w - padX * 2);
    var usableH = Math.max(32, h - padTop - padBottom);
    var baseY = padTop + usableH;

    var slotW = usableW / BANDS;
    var bars=studio.barLayout(slotW,BANDS,Math.min(3.4, slotW * 0.56));
    var barW=bars.width;
    var minH = Math.max(2, Math.min(3.4,barW));

    ctx.fillStyle = "#ffffff";
    setGlow("rgba(255, 255, 255, 0.48)", 6);

    for (var i = 0; i < BANDS; i++) {
      var lvl = smoothBands[i];
      var shaped = Math.pow(lvl, 0.98);
      if (shaped > 1) shaped = 1;
      var barH = Math.max(minH, shaped * usableH);
      var cx = padX + slotW*.5 + bars.offset + i*bars.step;
      var x = cx - barW * 0.5;
      var y = Math.round(baseY - barH);

      ctx.fillRect(x, y, barW, barH);
    }
    clearGlow();
  }

  function renderCubeMode() {
    var w = state.width;
    var h = state.height;
    var padX = Math.max(10, w * 0.035);
    var padTop = studio.track.top() ? 38 : Math.max(10, h * 0.08);
    var padBottom = Math.max(12, h * 0.08);
    var usableW = Math.max(48, w - padX * 2);
    var usableH = Math.max(32, h - padTop - padBottom);
    var baseY = padTop + usableH;

    var cols = BANDS;
    var rows = Math.max(7, Math.min(14, Math.floor(usableH / 10)));
    var gapX = Math.min(3.5, usableW / cols * 0.3);
    var gapY = Math.max(2, Math.min(3.2, usableH * 0.016));
    var cellW = (usableW - gapX * (cols - 1)) / cols;
    var bars=studio.barLayout(cellW+gapX,cols,cellW);
    var cellH = (usableH - gapY * (rows - 1)) / rows;

    for (var c = 0; c < cols; c++) {
      var lvl = smoothBands[c];
      var lit = Math.max(1, Math.round(lvl * rows));
      var x = padX + (cellW-bars.width)*.5 + bars.offset + c*bars.step;

      for (var r = 0; r < lit; r++) {
        var y = baseY - (r + 1) * cellH - r * gapY;
        var alpha = 0.72 + 0.28 * (r / Math.max(1, rows - 1));
        ctx.fillStyle = "rgba(255, 255, 255, " + alpha.toFixed(3) + ")";
        if (state.glow && r === lit - 1) {
          setGlow("rgba(255, 255, 255, 0.55)", 7);
        } else {
          clearGlow();
        }
        ctx.fillRect(x, Math.round(y), bars.width, Math.max(2, Math.floor(cellH)));
      }
    }
    clearGlow();
  }

  function renderWaveMode() {
    var w = state.width;
    var h = state.height;
    var padX = Math.max(10, w * 0.035);
    var padY = Math.max(14, h * 0.1);
    var usableW = Math.max(48, w - padX * 2);
    var centerY = h * 0.5 + (studio.track.top() ? 8 : 0);
    var maxHalfH = Math.max(18, (h - padY * 2) * 0.46);

    var pts = [];
    for (var i = 0; i < BANDS; i++) {
      var t = i / (BANDS - 1);
      var x = padX + t * usableW;
      var symIdx = Math.min(BANDS - 1, Math.floor(Math.abs(t - 0.5) * 2 * (BANDS - 1)));
      pts.push({ x: x, amp: smoothBands[symIdx] * maxHalfH });
    }

    ctx.strokeStyle = "rgba(255, 255, 255, 0.14)";
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(padX, centerY);
    ctx.lineTo(padX + usableW, centerY);
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(pts[0].x, centerY - pts[0].amp);
    for (var k = 0; k < pts.length - 1; k++) {
      var xc = (pts[k].x + pts[k + 1].x) * 0.5;
      var yc = centerY - (pts[k].amp + pts[k + 1].amp) * 0.5;
      ctx.quadraticCurveTo(pts[k].x, centerY - pts[k].amp, xc, yc);
    }
    var last = pts[pts.length - 1];
    ctx.lineTo(last.x, centerY - last.amp);
    ctx.lineTo(last.x, centerY + last.amp);
    for (var j = pts.length - 1; j >= 1; j--) {
      var bxc = (pts[j].x + pts[j - 1].x) * 0.5;
      var byc = centerY + (pts[j].amp + pts[j - 1].amp) * 0.5;
      ctx.quadraticCurveTo(pts[j].x, centerY + pts[j].amp, bxc, byc);
    }
    ctx.lineTo(pts[0].x, centerY + pts[0].amp);
    ctx.closePath();

    var grad = ctx.createLinearGradient(0, centerY - maxHalfH, 0, centerY + maxHalfH);
    grad.addColorStop(0, "rgba(255, 255, 255, 0.34)");
    grad.addColorStop(0.5, "rgba(255, 255, 255, 0.12)");
    grad.addColorStop(1, "rgba(255, 255, 255, 0.34)");
    ctx.fillStyle = grad;
    ctx.fill();

    setGlow("rgba(255, 255, 255, 0.72)", 12);
    ctx.strokeStyle = "rgba(255, 255, 255, 0.96)";
    ctx.lineWidth = 2.2;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";

    for (var sign = -1; sign <= 1; sign += 2) {
      ctx.beginPath();
      ctx.moveTo(pts[0].x, centerY + sign * pts[0].amp);
      for (var m = 0; m < pts.length - 1; m++) {
        var mxc = (pts[m].x + pts[m + 1].x) * 0.5;
        var myc = centerY + sign * (pts[m].amp + pts[m + 1].amp) * 0.5;
        ctx.quadraticCurveTo(pts[m].x, centerY + sign * pts[m].amp, mxc, myc);
      }
      ctx.lineTo(last.x, centerY + sign * last.amp);
      ctx.stroke();
    }
    clearGlow();
  }

  function renderMatrixMode() {
    var w = state.width;
    var h = state.height;
    var padX = Math.max(12, w * 0.05);
    var padTop = studio.track.top() ? 38 : Math.max(14, h * 0.1);
    var padBottom = Math.max(14, h * 0.1);
    var usableW = Math.max(40, w - padX * 2);
    var usableH = Math.max(30, h - padTop - padBottom);

    var pitch = Math.max(9, Math.min(15, w / 26));
    var cols = BANDS;
    var rows = Math.max(5, Math.min(18, Math.floor(usableH / pitch)));
    var stepX = cols > 1 ? usableW / (cols - 1) : 0;
    var stepY = rows > 1 ? usableH / (rows - 1) : 0;
    var maxR = Math.min(pitch * 0.32, stepX * 0.38, stepY * 0.38);
    var bars=studio.barLayout(stepX,cols,2*maxR);
    maxR=bars.width*.5;
    var isLive = state.bridgeState === "live";

    for (var c = 0; c < cols; c++) {
      var lvl = smoothBands[c];
      var pk = peakBands[c];
      var x = padX + bars.offset + c*bars.step;
      var litFloat = lvl * (rows - 1);
      var peakRow = Math.round(pk * (rows - 1));

      for (var r = 0; r < rows; r++) {
        var y = padTop + (rows - 1 - r) * stepY;
        var dist = r - litFloat;
        var alpha = 0;
        var rad = maxR;

        if (dist <= 0) {
          var hr = r / Math.max(1, rows - 1);
          alpha = 0.72 + 0.28 * hr;
          rad = maxR * (0.86 + 0.16 * hr);
        } else if (dist < 1.0) {
          var frac = 1.0 - dist;
          alpha = 0.16 + 0.78 * frac;
          rad = maxR * (0.45 + 0.55 * frac);
        } else if (isLive && r === peakRow && pk > 0.08) {
          alpha = 0.96;
          rad = maxR * 0.92;
        } else if (r === 0) {
          alpha = 0.25;
          rad = maxR * 0.62;
        } else {
          alpha = 0.055;
          rad = maxR * 0.48;
        }

        if (alpha > 0.7) setGlow("rgba(255, 255, 255, 0.55)", 8);
        else clearGlow();

        ctx.fillStyle = "rgba(255, 255, 255, " + alpha.toFixed(3) + ")";
        ctx.beginPath();
        ctx.ellipse(x,y,rad,Math.min(rad,stepY*.48),0,0,Math.PI*2);
        ctx.fill();
      }
    }
    clearGlow();
  }

  function renderTrapNationMode() {
    var w = state.width;
    var h = state.height;
    var minDim = Math.min(w, h);
    var bass = getBassEnergy();

    var shakeAmp = bass > 0.35 ? (bass - 0.35) * 3.2 : 0;
    var shakeX = Math.sin(phase * 19.3) * shakeAmp;
    var shakeY = Math.cos(phase * 23.7) * shakeAmp;

    var cx = w * 0.5 + shakeX;
    var cy = h * 0.5 + (studio.track.top() ? 8 : 0) + shakeY;
    var baseR = minDim * (0.21 + bass * 0.06);
    var maxReach = minDim * 0.25;

    var layerDefs = [
      { arr: trapLayers[0], scale: 1.32, blur: 16, fill: "rgba(185, 210, 255, 0.20)" },
      { arr: trapLayers[1], scale: 1.18, blur: 13, fill: "rgba(215, 230, 255, 0.32)" },
      { arr: trapLayers[2], scale: 1.06, blur: 10, fill: "rgba(238, 244, 255, 0.48)" },
      { arr: trapLayers[3], scale: 0.96, blur: 8,  fill: "rgba(250, 252, 255, 0.72)" },
      { arr: smoothBands,   scale: 0.86, blur: 6,  fill: "rgba(255, 255, 255, 0.98)" }
    ];

    var segs = 72;
    var half = segs / 2;

    for (var li = 0; li < layerDefs.length; li++) {
      var ld = layerDefs[li];
      var pts = [];

      for (var s = 0; s < segs; s++) {
        var sym = s <= half ? s : segs - s;
        var u = sym / half;

        var topDip = Math.min(1.0, Math.pow(u / 0.13, 0.85));
        var bottomTaper = Math.pow(Math.max(0, 1.0 - u), 0.75);
        var earBoost = 1.0 + 0.45 * Math.exp(-Math.pow((u - 0.22) / 0.12, 2));

        var bPos = u * (BANDS - 1);
        var i0 = Math.floor(bPos);
        var i1 = Math.min(BANDS - 1, i0 + 1);
        var frac = bPos - i0;
        var val = ld.arr[i0] * (1 - frac) + ld.arr[i1] * frac;

        var amp = val * topDip * bottomTaper * earBoost * maxReach * ld.scale;
        var ang = (s / segs) * Math.PI * 2 - Math.PI * 0.5;
        var rad = baseR + amp;
        pts.push({
          x: cx + Math.cos(ang) * rad,
          y: cy + Math.sin(ang) * rad
        });
      }

      ctx.beginPath();
      var startX = (pts[segs - 1].x + pts[0].x) * 0.5;
      var startY = (pts[segs - 1].y + pts[0].y) * 0.5;
      ctx.moveTo(startX, startY);
      for (var k = 0; k < segs; k++) {
        var nextPt = pts[(k + 1) % segs];
        var midX = (pts[k].x + nextPt.x) * 0.5;
        var midY = (pts[k].y + nextPt.y) * 0.5;
        ctx.quadraticCurveTo(pts[k].x, pts[k].y, midX, midY);
      }
      ctx.closePath();

      setGlow("rgba(255, 255, 255, 0.55)", ld.blur);
      ctx.fillStyle = ld.fill;
      ctx.fill();
    }

    clearGlow();
    studio.tint(ctx,w,h,phase);
    var coreR = baseR * 0.96;
    ctx.fillStyle = "rgba(12, 13, 18, 0.92)";
    ctx.beginPath();
    ctx.arc(cx, cy, coreR, 0, Math.PI * 2);
    ctx.fill();

    var customCore = studio.photos.direct(ctx,"trapnation",cx,cy,coreR);
    if (!customCore && cfg.cover && Date.now() - lastCoverRetryMs > 2500) {
      lastCoverRetryMs = Date.now();
      refreshMedia();
    }

    if (!customCore && cfg.cover && coverReady && coverBitmap && coverBitmap.width > 0 && coverBitmap.height > 0) {
      ctx.save();
      ctx.beginPath();
      ctx.arc(cx, cy, coreR, 0, Math.PI * 2);
      ctx.clip();

      var iw = coverBitmap.width;
      var ih = coverBitmap.height;
      var diam = coreR * 2;
      var scale = Math.max(diam / iw, diam / ih);
      var dw = iw * scale;
      var dh = ih * scale;
      ctx.drawImage(coverBitmap, cx - dw * 0.5, cy - dh * 0.5, dw, dh);
      ctx.restore();
    } else {
      var logoSize = Math.max(8, baseR * 0.44);
      ctx.fillStyle = "rgba(255, 255, 255, 0.94)";
      ctx.font = "900 " + logoSize.toFixed(1) + "px \"Segoe UI\", Arial, sans-serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      studio.title(ctx,"trapnation",cx,cy,coreR*1.65,coreR*1.2,logoSize);
    }

    setGlow("rgba(255, 255, 255, 0.85)", 12);
    ctx.strokeStyle = studio.brush(ctx,w,h,phase);
    ctx.lineWidth = Math.max(2, minDim * 0.012);
    ctx.beginPath();
    ctx.arc(cx, cy, coreR, 0, Math.PI * 2);
    ctx.stroke();
    clearGlow();
  }

  function buildSmoothSpectrumCurve(padX, usableW, baseY, maxH, count, passes) {
    var vals = new Float32Array(count);
    for (var i = 0; i < count; i++) {
      var t = i / (count - 1);
      var edgeFade = 1.0;
      if (t < 0.06) edgeFade = t / 0.06;
      else if (t > 0.94) edgeFade = (1.0 - t) / 0.06;
      var bandPos = t * (BANDS - 1);
      vals[i] = sampleBand(bandPos) * edgeFade;
    }

    for (var p = 0; p < passes; p++) {
      var next = new Float32Array(count);
      for (var j = 0; j < count; j++) {
        var l = j > 0 ? vals[j - 1] : 0;
        var r = j < count - 1 ? vals[j + 1] : 0;
        next[j] = l * 0.22 + vals[j] * 0.56 + r * 0.22;
      }
      vals = next;
    }

    var boost = passes > 0 ? (1.0 + passes * 0.12) : 1.0;
    var pts = [];
    for (var k = 0; k < count; k++) {
      var x = padX + (k / (count - 1)) * usableW;
      var v = Math.min(1.0, vals[k] * boost);
      var y = baseY - v * maxH;
      pts.push({ x: x, y: y, v: v });
    }
    return pts;
  }

  function traceClosedCurve(pts, baseY) {
    ctx.beginPath();
    ctx.moveTo(pts[0].x, baseY);
    ctx.lineTo(pts[0].x, pts[0].y);
    for (var i = 0; i < pts.length - 1; i++) {
      var xc = (pts[i].x + pts[i + 1].x) * 0.5;
      var yc = (pts[i].y + pts[i + 1].y) * 0.5;
      ctx.quadraticCurveTo(pts[i].x, pts[i].y, xc, yc);
    }
    var last = pts[pts.length - 1];
    ctx.lineTo(last.x, last.y);
    ctx.lineTo(last.x, baseY);
    ctx.closePath();
  }

  function renderFrostMode() {
    var w = state.width;
    var h = state.height;
    var padX = Math.max(12, w * 0.04);
    var padTop = studio.track.top() ? 38 : Math.max(12, h * 0.08);
    var padBottom = Math.max(14, h * 0.1);
    var usableW = Math.max(48, w - padX * 2);
    var baseY = h - padBottom;
    var maxH = Math.max(32, baseY - padTop);

    var pts = buildSmoothSpectrumCurve(padX, usableW, baseY, maxH, 44, 1);

    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 0, w, baseY);
    ctx.clip();

    ctx.filter = "blur(10px)";
    traceClosedCurve(pts, baseY);
    var outerGrad = ctx.createLinearGradient(0, padTop, 0, baseY);
    outerGrad.addColorStop(0, "rgba(255, 255, 255, 0.22)");
    outerGrad.addColorStop(0.55, "rgba(235, 248, 255, 0.65)");
    outerGrad.addColorStop(1, "rgba(255, 255, 255, 0.96)");
    ctx.fillStyle = outerGrad;
    ctx.fill();

    ctx.filter = "blur(3.5px)";
    var innerPts = buildSmoothSpectrumCurve(padX, usableW, baseY, maxH * 0.7, 44, 1);
    traceClosedCurve(innerPts, baseY);
    var innerGrad = ctx.createLinearGradient(0, baseY - maxH * 0.7, 0, baseY);
    innerGrad.addColorStop(0, "rgba(255, 255, 255, 0.35)");
    innerGrad.addColorStop(1, "rgba(255, 255, 255, 0.98)");
    ctx.fillStyle = innerGrad;
    ctx.fill();

    ctx.filter = "none";
    ctx.restore();

    setGlow("rgba(255, 255, 255, 0.85)", 8);
    ctx.strokeStyle = "rgba(255, 255, 255, 0.98)";
    ctx.lineWidth = 2;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(padX, baseY);
    ctx.lineTo(padX + usableW, baseY);
    ctx.stroke();
    clearGlow();
  }

  function renderOceanMode() {
    var w = state.width;
    var h = state.height;
    var padX = Math.max(12, w * 0.04);
    var padTop = studio.track.top() ? 38 : Math.max(12, h * 0.08);
    var padBottom = Math.max(14, h * 0.1);
    var usableW = Math.max(48, w - padX * 2);
    var baseY = h - padBottom;
    var maxH = Math.max(32, baseY - padTop);

    var pts = buildSmoothSpectrumCurve(padX, usableW, baseY, maxH, 48, 2);

    traceClosedCurve(pts, baseY);
    var grad = ctx.createLinearGradient(0, padTop, 0, baseY);
    grad.addColorStop(0, "rgba(255, 255, 255, 0.98)");
    grad.addColorStop(1, "rgba(255, 255, 255, 0.88)");

    setGlow("rgba(255, 255, 255, 0.35)", 10);
    ctx.fillStyle = grad;
    ctx.fill();
    clearGlow();

    ctx.strokeStyle = "rgba(255, 255, 255, 0.95)";
    ctx.lineWidth = 1.6;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(padX, baseY);
    ctx.lineTo(padX + usableW, baseY);
    ctx.stroke();
  }

  function renderTriadMode() {
    var w = state.width;
    var h = state.height;
    var cx = w * 0.5;
    var cy = h * 0.5 + (studio.track.top() ? 8 : 0);
    var minDim = Math.min(w, h);
    var bass = getBassEnergy();

    var triR = minDim * (0.39 + bass * 0.035);
    var strokeW = Math.max(2.8, minDim * 0.025);
    var maxLineLen = minDim * 0.21;
    var lineStartOffset = strokeW * 0.45;

    var verts = [];
    for (var v = 0; v < 3; v++) {
      var ang = triadAngle + (v * Math.PI * 2) / 3 - Math.PI * 0.5;
      verts.push({
        x: cx + Math.cos(ang) * triR,
        y: cy + Math.sin(ang) * triR
      });
    }

    for (var e = 0; e < 3; e++) {
      var pA = verts[e];
      var pB = verts[(e + 1) % 3];
      var dx = pB.x - pA.x;
      var dy = pB.y - pA.y;
      var edgeLen = Math.hypot(dx, dy) || 1;

      var nx = dy / edgeLen;
      var ny = -dx / edgeLen;
      var midX = (pA.x + pB.x) * 0.5;
      var midY = (pA.y + pB.y) * 0.5;
      if ((midX - cx) * nx + (midY - cy) * ny < 0) {
        nx = -nx;
        ny = -ny;
      }

      var linesPerEdge = Math.max(40, Math.round(edgeLen / 1.8));
      var lineW = Math.max(1.1, edgeLen / linesPerEdge);

      setGlow("rgba(255, 255, 255, 0.7)", 6);
      ctx.strokeStyle = "rgba(255, 255, 255, 0.94)";
      ctx.lineWidth = lineW;
      ctx.lineCap = "butt";

      ctx.beginPath();
      for (var i = 0; i < linesPerEdge; i++) {
        var t = (i + 0.5) / linesPerEdge;
        var sx = pA.x + dx * t;
        var sy = pA.y + dy * t;
        var u = (t + e * 0.3333) % 1.0;
        var sweep = u < 0.5 ? (u * 2.0) : ((1.0 - u) * 2.0);
        var lvl = sampleBand(sweep * (BANDS - 1));
        var len = Math.max(1.5, lvl * maxLineLen);

        ctx.moveTo(sx + nx * lineStartOffset, sy + ny * lineStartOffset);
        ctx.lineTo(sx + nx * (lineStartOffset + len), sy + ny * (lineStartOffset + len));
      }
      ctx.stroke();
      clearGlow();
    }

    studio.tint(ctx,w,h,phase);
    ctx.beginPath();
    ctx.moveTo(verts[0].x, verts[0].y);
    ctx.lineTo(verts[1].x, verts[1].y);
    ctx.lineTo(verts[2].x, verts[2].y);
    ctx.closePath();

    ctx.fillStyle = "rgba(8, 8, 12, 0.82)";
    ctx.fill();
    studio.photos.direct(ctx,"triad",cx,cy,triR);

    setGlow("rgba(255, 255, 255, 0.82)", 10);
    ctx.strokeStyle = studio.brush(ctx,w,h,phase);
    ctx.lineWidth = strokeW;
    ctx.lineJoin = "miter";
    ctx.stroke();
    clearGlow();

    var rSafe = Math.max(14, triR * 0.5 - strokeW * 0.5 - 3);
    var titleSize = Math.max(10, Math.min(26, rSafe * 0.52));
    setGlow("rgba(255, 255, 255, 0.5)", 6);
    ctx.fillStyle = "#ffffff";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    studio.title(ctx,"triad",cx,cy,triR*0.95,triR*0.73,titleSize);
    clearGlow();
  }

  // Full-frame styles size their details in effects.js, keeping each edge in place.
  const anchoredStyles = new Set(["frame","edge","corners","sides","inward","halo","stars","meteor","bokeh","bloom"]);
  const horizontalStyles = new Set(["bars","lano","monstercat","cube","matrix","wave","frost","ocean",
    "mirror","led","skyline","silk","pulse","braid","ripple","aurora","grid","waterfall"]);
  function transformEffect(scale) {
    if(scale===1 || anchoredStyles.has(state.mode))return;
    const w=state.width,h=state.height,id=state.mode;
    const x=w/2;
    let y=h/2;
    // Keep the baseline visible as bars grow. Preserve the entire frequency axis.
    switch(id){
      case "lano":case "monstercat":y=h-Math.max(16,h*.12);break;
      case "cube":y=h-Math.max(12,h*.08);break;
      case "matrix":case "bars":case "ocean":case "frost":y=h-Math.max(14,h*.10);break;
      case "led":y=h*.90;break;
      case "waterfall":y=0;break;
      case "skyline":y=h*.73;break;
      case "wave":case "trapnation":case "triad":if(studio.track.top())y+=8;break;
    }
    const sx=horizontalStyles.has(id)?Math.min(scale,1):scale;
    ctx.translate(x,y);ctx.scale(sx,scale);ctx.translate(-x,-y);
  }

  function frame(now) {
    if (!state.visible) {
      rafId = 0;
      return;
    }
    // Throttle idle breathing animation to ~15 FPS when bridge is offline/idle to save CPU
    var minInterval = state.bridgeState === "live" ? 15 : studio.air.active() ? 30 : 66;
    if (lastFrameMs && minInterval > 0 && (now - lastFrameMs) < minInterval) {
      rafId = requestAnimationFrame(frame);
      return;
    }
    var dt = lastFrameMs ? Math.min(80, now - lastFrameMs) : 16.667;
    lastFrameMs = now;

    if (webAudioKind !== "none") {
      sampleWebAudio();
    }

    stepPhysics(dt);
    // Sample once before either pass. Inset images can pulse with both particle layers off.
    var liveBands=state.bridgeState === "live" ? raw : null;
    var beat=studio.air.trackBeat(liveBands,BANDS,bassBands,dt);
    const signals=studio.air.sample(liveBands,smoothBands,BANDS,dt,beat);
    studio.photos.setBeat(signals);
    ctx.clearRect(0, 0, state.width, state.height);

    ctx.save();
    studio.controls.translate(ctx,state.width,state.height);
    transformEffect(studio.effectScale());
    ctx.save();
    if (MODE_IDS.indexOf(state.mode) >= 10) {
      window.drawAudioEffect(ctx,state.mode,state.width,state.height,phase,smoothBands,peakBands,BANDS,state.glow,studio);
    } else if (state.mode === "lano") {
      renderLanoMode();
    } else if (state.mode === "monstercat") {
      renderMonstercatMode();
    } else if (state.mode === "cube") {
      renderCubeMode();
    } else if (state.mode === "wave") {
      renderWaveMode();
    } else if (state.mode === "matrix") {
      renderMatrixMode();
    } else if (state.mode === "trapnation") {
      renderTrapNationMode();
    } else if (state.mode === "frost") {
      renderFrostMode();
    } else if (state.mode === "ocean") {
      renderOceanMode();
    } else if (state.mode === "triad") {
      renderTriadMode();
    } else {
      renderBarsMode();
    }
    ctx.restore();
    if (state.mode !== "trapnation" && state.mode !== "triad") studio.tint(ctx,state.width,state.height,phase);
    // Apply the exact same transform to inset photos and labels, but never
    // to the optional particle layers or the separate background image.
    studio.photos.finish(ctx);
    studio.finishTitle(ctx,phase,signals);
    ctx.restore();
    studio.air.draw(ctx,state.width,state.height,dt,smoothBands,BANDS,cfg,liveBands,bassBands,phase,beat);

    rafId = requestAnimationFrame(frame);
  }

  function startLoop() {
    if (!state.visible) return;
    if (!rafId) {
      lastFrameMs = 0;
      rafId = requestAnimationFrame(frame);
    }
    schedulePoll(10);
  }

  function stopLoop() {
    if (rafId) {
      cancelAnimationFrame(rafId);
      rafId = 0;
    }
    if (pollTimer) {
      clearTimeout(pollTimer);
      pollTimer = 0;
    }
  }

  function bindUiEvents() {
    btnPrev.addEventListener("click", function () { cycleMode(-1); });
    btnNext.addEventListener("click", function () { cycleMode(1); });
    btnMode.addEventListener("click", function () { studio.open(0); });

    btnGain.addEventListener("click", function () {
      var idx = GAIN_ORDER.indexOf(state.sensitivity);
      state.sensitivity = GAIN_ORDER[(idx + 1) % GAIN_ORDER.length];
      saveLocalPrefs();
      syncUi();
    });

    fewer.addEventListener("click", function () { setColumns(state.columns - 1); });
    more.addEventListener("click", function () { setColumns(state.columns + 1); });
    columnInput.addEventListener("change", function () { setColumns(columnInput.value); });
    columnInput.addEventListener("keydown", function (e) {
      if (e.key === "Escape") columnInput.value = state.columns;
      if (e.key === "Enter") setColumns(columnInput.value);
      if (e.key === "Enter" || e.key === "Escape") {
        e.preventDefault();
        columnInput.blur();
      }
    });

    btnSys.addEventListener("click", function () {
      startWebAudio("sys");
    });

    btnMic.addEventListener("click", function () {
      startWebAudio("mic");
    });

    statusBadge.addEventListener("click", function () { studio.open(1); });
  }

  function initPecoFence() {
    if (typeof window.pf === "undefined") return;

    applyTheme(window.pf.theme);
    applyLang(window.pf.lang);
    lastHostSettings=window.pf.settings||{};
    applySettings(lastHostSettings);
    loadLocalPrefs();
    syncUi();

    window.pf.on("theme", function (t) { applyTheme(t); });
    window.pf.on("lang", function (l) { applyLang(l); });
    window.pf.on("settings", function (s) {
      const changed=Object.fromEntries(Object.entries(s||{}).filter(([name,value])=>lastHostSettings[name]!==value));
      lastHostSettings={...s};
      applySettings(changed);saveLocalPrefs();
    });
    window.pf.on("resize", function () { resizeCanvas(); });
    window.pf.on("hide", function () {
      studio.hideDock();
      studio.air.resetBass();
      state.visible = false;
      if (webAudioCtx && webAudioCtx.state === "running") {
        webAudioCtx.suspend().catch(function () {});
      }
      stopLoop();
    });
    window.pf.on("show", function () {
      studio.air.reconnect();
      state.visible = true;
      if (webAudioCtx && webAudioCtx.state === "suspended") {
        webAudioCtx.resume().catch(function () {});
      }
      resizeCanvas();
      startLoop();
    });
    window.pf.on("media", function () {
      refreshMedia();
    });

    refreshMedia();
  }

  function boot() {
    studio.init();
    loadLocalPrefs();
    bindUiEvents();
    resizeCanvas();
    initPecoFence();
    syncUi();

    if (typeof ResizeObserver !== "undefined") {
      var ro = new ResizeObserver(function () { resizeCanvas(); });
      ro.observe(canvas);
    } else {
      window.addEventListener("resize", resizeCanvas);
    }

    startLoop();
  }

  boot();
})();
