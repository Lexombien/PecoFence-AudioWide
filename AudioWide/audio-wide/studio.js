window.createStudio = function(api) {
  "use strict";
  const colors=window.AWColors, air = window.createAir();
  let effectEditor,textEditor,pendingTitle;
  const el = id => document.getElementById(id);
  const dock=el("dock"),stage=el("stage");
  const root = el("studio"), settings = "aw_studio_v2", imageKey = "aw_bg_v2";
  const track=window.createTrack(tell),controls=window.createControls();
  const panel=window.createPanel(root), photos=window.createInsetPhotos(api,tell);
  const labels=window.audioInsetLabels;
  const cfg = {lo:1,hi:15000,automatic:true,paint:"solid",tone1:"#ffffff",tone2:"#b38aff",tone3:"#ff729d",
    fastResponse:true,smoothRelease:true,releaseMs:420,fit:"cover",opacity:100,cover:false,labels:{...labels}};
  let stored;
  try {
    const v=stored=JSON.parse(localStorage.getItem(settings)||"{}");
    for(const k of Object.keys(cfg)) if(typeof v[k]===typeof cfg[k] && k!=="labels") cfg[k]=v[k];
    for(const k of Object.keys(labels)) if(typeof v.labels?.[k]==="string")cfg.labels[k]=v.labels[k].slice(0,90);
  } catch {}
  Object.assign(cfg,colors.read({...cfg,stops:stored?.stops,alternate:stored?.alternate},"effect"));
  cfg.inks=Object.fromEntries(Object.keys(labels).map(id=>[id,colors.read(stored?.inks?.[id],"text")]));
  if(!(cfg.lo>=1 && cfg.lo<cfg.hi && cfg.hi<=20000)){cfg.lo=1;cfg.hi=15000}
  if(!(cfg.releaseMs>=200 && cfg.releaseMs<=1200))cfg.releaseMs=420;
  const barStyles=Object.create(null);
  for(const [id] of window.audioStyles){
    if(!api.isColumn(id))continue;
    const prev=stored?.barStyles?.[id];
    const pct=(v,fallback)=>Number.isFinite(v)?Math.round(Math.max(0,Math.min(100,v))):fallback;
    barStyles[id]={width:pct(prev?.width,0),gap:pct(prev?.gap,100)};
  }
  cfg.barStyles=barStyles;
  let vi=true,mode="",source="",page=0,language=null,noticeTimer,photoUrl="",uploadId=0;
  const t=(a,b)=>vi?a:b;
  const scales=Object.create(null), scaleKey="aw_effect_sizes";
  let scaleTimer;
  try{
    const store=JSON.parse(localStorage.getItem(scaleKey)||"{}");
    for(const [id] of window.audioStyles){
      const v=store[id];
      if(Number.isFinite(v))scales[id]=Math.max(50,Math.min(200,Math.round(v)));
    }
  }catch{}
  function effectScale(){return (scales[mode]||100)/100}
  function syncScale(){
    const value=scales[mode]||100;
    el("effect-scale").value=value;
    el("scale-value").value=value+"%";
    el("effect-scale").setAttribute("aria-valuetext",value+"%");
    el("reset-scale").disabled=value===100;
  }
  function setScale(value){
    scales[mode]=Math.min(200,Math.max(50,Math.round(value)));
    syncScale();
  }
  function saveScale(){
    try{localStorage.setItem(scaleKey,JSON.stringify(scales))}
    catch{tell(t("Không lưu được kích thước.","Cannot save size."))}
  }
  const texts={
    scale:["Cỡ hiệu ứng","Effect size"],
    bars:["Hình dáng cột","Bar shape"],resetBars:["Đặt lại cột","Reset bars"],
    barWidth:["Độ rộng cột","Bar width"],barGap:["Khoảng cách","Spacing"],
    fastResponse:["Bắt nhịp nhanh","Fast response"],smoothRelease:["Hạ mượt","Smooth fall"],
    releaseTime:["Thời gian hạ","Fall time"],
    from:["Từ (Hz)","From (Hz)"],to:["Đến (Hz)","To (Hz)"],apply:["Áp dụng","Apply"],
    auto:["Tự động Windows","Windows auto"],relink:["Đổi tệp","Relink EXE"],selectSys:["Chia sẻ âm thanh","Choose Sys"],resume:["Dùng Windows","Use Windows"],
    sourceLabel:["Nguồn âm thanh","Audio source"],
    shareHelp:["Cửa sổ và toàn bộ màn hình khác nhau thế nào?","Window or entire screen?"],
    shareWindow:["Cửa sổ · Chọn một cửa sổ để chia sẻ phần hình. Hai ô cùng tên có thể là hai cửa sổ khác nhau của một ứng dụng.","Window · Share the image of one window. An app may have more than one window."],
    shareScreen:["Toàn bộ màn hình · Chọn một màn hình để chia sẻ cả phần hình trên đó. Không cần chọn mục này nếu đã dùng chương trình nhận tiếng loa.","Entire screen · Share one display. This is unnecessary when using the Windows output helper."],
    shareAudio:["Bật Chia sẻ âm thanh hệ thống rồi bấm Chia sẻ. AudioWide dừng phần hình ngay khi nhận luồng. Âm thanh hệ thống có thể gồm nhiều ứng dụng đang phát.","Enable Share with system audio and click Share. AudioWide stops video immediately. System audio may include other apps."],
    text:["Chữ trong hiệu ứng","Effect text"],cover:["Bìa TrapNation (Bridge cũ)","TrapNation art (legacy Bridge)"],original:["Chữ gốc","Reset text"],
    choose:["Chọn ảnh nền","Choose image"],remove:["Bỏ ảnh","Remove"],opacity:["Độ đậm","Opacity"],
    privacy:["Ảnh chỉ lưu trên máy, trong khung tiện ích. Chọn nhóm Viền để hiệu ứng ôm bốn cạnh ảnh.","Images stay on this PC inside the widget. Try Frames for effects around the picture."]
  };
  const styles=window.audioStyles, groups=[
    ["Cột & sóng","Bars & waves",[0,1,2,3,4,5,7,8,10,11,12,13,14,15,16,17]],
    ["Vòng & hình","Radial & shapes",[6,9,18,19,20,21,22,23,24,25,39]],
    ["Viền","Frames",[26,27,28,29,30,31]],
    ["Không gian","Atmosphere",[32,33,34,35,36,37,38]]
  ];
  function tell(msg){el("notice").hidden=false;el("notice").textContent=msg;clearTimeout(noticeTimer);noticeTimer=setTimeout(()=>el("notice").hidden=true,3500)}
  function save(){try{localStorage.setItem(settings,JSON.stringify(cfg))}catch{tell(t("Không lưu được cài đặt.","Could not save settings."))}}
  function choose(node,items,val){node.replaceChildren(...items.map(([id,a,b])=>new Option(t(a,b),id)));node.value=val}
  function updateText(){
    const id=el("subject").value;
    el("logo").value=cfg.labels[id]||"";
    textEditor(cfg.inks[id],vi);controls.subject(id);
  }
  function localize(){
    language=vi;panel.lang(vi);
    el("logo").placeholder=t("Nhập chữ ở giữa hình (tối đa 3 dòng)","Enter center text (up to 3 lines)");
    el("logo").setAttribute("aria-label",t("Chữ trong hiệu ứng","Effect text"));
    el("reset-scale").title=t("Về kích thước gốc (100%)","Reset to 100%");
    el("reset-scale").setAttribute("aria-label",el("reset-scale").title);
    el("studio-open").textContent=t("Tùy chỉnh","Customize");
    el("close").title=t("Đóng","Close");
    el("close").setAttribute("aria-label",el("close").title);
    for(const node of root.querySelectorAll("[data-t]"))node.textContent=t(...texts[node.dataset.t]);
    el("tabs").replaceChildren();
    [t("Hiệu ứng","Effects"),t("Âm thanh","Audio"),t("Màu & chữ","Style"),t("Ảnh nền","Image"),t("Hạt bay","Particles"),t("Phát nhạc","Player")].forEach((name,i)=>{
      const b=document.createElement("button");b.textContent=name;b.onclick=()=>open(i);el("tabs").append(b);
    });
    effectEditor(cfg,vi);
    choose(el("fit"),[["cover","Phủ kín","Cover"],["contain","Vừa ảnh","Fit"],["fill","Kéo giãn","Stretch"]],cfg.fit);
    choose(el("subject"),styles.filter(s=>s[0] in labels),mode in labels?mode:"trapnation");
    updateText();
    const gallery=el("gallery");gallery.replaceChildren();
    for(const [a,b,ids] of groups){
      const h=document.createElement("h3");h.textContent=t(a,b);gallery.append(h);
      const grid=document.createElement("div");grid.className="choice-grid";
      for(const i of ids){
        const item=styles[i],button=document.createElement("button");
        button.textContent=t(item[1],item[2]);button.dataset.mode=item[0];
        button.style.setProperty("--tile-x",(i%5*25)+"%");
        button.style.setProperty("--tile-y",(Math.floor(i/5)*100/7)+"%");
        button.onclick=()=>{api.select(item[0]);close()};grid.append(button);
      }
      gallery.append(grid);
    }
    showPage();photoState();
  }
  function syncResponse(){
    const o=barStyles[mode];
    el("bar-options").hidden=!o;
    if(o){
      for(const k of ["width","gap"]){
        el("bar-"+k).value=o[k];
        el("bar-"+k+"-val").value=k==="width"&&!o[k]?t("Gốc","Original"):o[k]+"%";
      }
      el("bar-hint").textContent=["corona","iris"].includes(mode)?
        t("Giảm khoảng cách để các tia khít hơn mà vẫn giữ tròn cả vòng.","Reduce spacing to close gaps around the full circle."):
        t("Kéo khoảng cách về 0% để các cột sát nhau. Lưu riêng cho từng kiểu.","Set spacing to 0% to bring bars together. Saved per style.");
    }
    el("fast-response").checked=cfg.fastResponse;
    el("smooth-release").checked=cfg.smoothRelease;
    el("release-row").hidden=!cfg.smoothRelease;
    el("release-ms").value=cfg.releaseMs;
    el("release-val").value=cfg.releaseMs+" ms";
    el("response-hint").textContent=cfg.fastResponse?
      t("Ưu tiên nhịp trống. Tắt để phân biệt rõ hơn các tần số trầm gần nhau.","Prioritizes drum hits. Turn off for finer bass resolution."):
      t("Ưu tiên chi tiết dải trầm. Bật bắt nhịp nhanh nếu hình đi sau nhạc.","Finer bass resolution. Enable fast response if the visuals lag.");
    el("release-ms").title=t("Thời gian hạ còn 10% khi âm thanh ngừng","Time to fall to 10% after sound stops");
  }
  // Keep the frequency order and column count intact. On a closed ring,
  // adjust the stroke instead of leaving a missing arc at its seam.
  function barLayout(pitch,count,original,ring=false){
    const o=barStyles[mode],base=o?.width?pitch*o.width/100:original;
    const width=Math.min(pitch,base),gap=(pitch-width)*(o?.gap??100)/100;
    if(ring)return {width:pitch-gap,step:pitch,offset:0};
    const step=width+gap;
    return {width,step,offset:(pitch-step)*(count-1)/2};
  }
  let sourceDevice="";
  function device(label){sourceDevice=label}
  function sync(isVi,id,src){
    vi=isVi;const changed=mode!==id;mode=id;source=src;
    air.sync(vi,id);photos.sync(vi,id);controls.sync(vi,id);
    const translated=language!==vi;
    if(translated)localize();
    if(changed||translated){syncResponse();syncScale();el("quick-scale").hidden=true}
    if(changed && id in labels){el("subject").value=id;updateText()}
    if(changed || translated || !root.hidden){
      const item=styles.find(v=>v[0]===mode);el("current").textContent=item?t(item[1],item[2]):"";
      for(const b of root.querySelectorAll("[data-mode]")) b.classList.toggle("chosen",b.dataset.mode===mode);
    }
    el("native-status").textContent=({windows:"● AudioWide",windows29:"● AudioWide 2.9",windows30:"● AudioWide 3.0",legacy:t("Bridge cũ · dải cố định","Legacy · fixed bands"),error:t("Kiểm tra loa đã chọn","Check output"),
      sys:t("Hệ thống","System"),mic:t("Micrô","Microphone"),off:t("Đã tắt","Off"),offline:t("Chờ AudioWide","Waiting for AudioWide")})[source];
    syncSources();
    el("bounds").textContent=cfg.lo+" – "+cfg.hi+" Hz  ·  "+t("Giới hạn 1 – 20.000 Hz","Limits 1 – 20,000 Hz");
  }
  // PecoFence grants one launch action per click. Picking and opening must be separate.
  const linkKey="aw_helper_link_29";
  let linked="",launchBusy=false,linkSerial=0;
  function validHelper(item){
    return typeof item?.id==="string" && !!item.id && /^AudioWide-(?:2\.9|3\.0)(?:\.exe)?$/i.test(item.name);
  }
  function syncSources(){
    const fallback=source==="sys"?t("Âm thanh hệ thống","System audio"):source==="mic"?t("Micrô","Microphone"):
      source==="windows"||source==="windows29"?t("Dùng AudioWide 3.0 để hiện tên loa","Use AudioWide 3.0 for the output name"):
      source==="windows30"?t("Đầu phát Windows","Windows output"):source==="legacy"?t("Bộ kết nối cũ","Legacy bridge"):source==="error"?t("Thiết bị không khả dụng","Device unavailable"):t("Chưa có nguồn","No source");
    const generic=/^(system audio|system|default|audio|microphone|screen capture|loopback)$/i.test(sourceDevice);
    el("source-device").textContent=(sourceDevice&&!generic)?sourceDevice:fallback;
    el("native-open").textContent=linked?t("Mở bảng chọn loa","Open output picker"):t("Chọn AudioWide-3.0.exe","Link AudioWide-3.0.exe");
    el("native-pick").hidden=!linked;
    el("resume-auto").hidden=source!=="sys"&&source!=="mic";
    el("native-open").disabled=el("native-pick").disabled=launchBusy;
    el("source-hint").textContent=linked?
      t("Chọn loa để dùng tự động khi đăng nhập. Chia sẻ âm thanh chỉ có hiệu lực trong phiên này.","The EXE remembers your output at sign-in. Sys opens the sharing picker for this session only."):
      t("Liên kết tệp trong thư mục Am-thanh-Windows một lần, rồi bấm Mở bảng chọn loa.","Link the file in Am-thanh-Windows once, then click Open EXE. Sys needs permission each session.");
  }
  async function restoreLink(){
    const serial=linkSerial;
    try{
      const items=await window.pf?.launch?.list();
      if(!Array.isArray(items)||serial!==linkSerial)return;
      let saved;try{saved=localStorage.getItem(linkKey)}catch{}
      const matches=items.filter(validHelper);
      linked=(matches.find(item=>item.id===saved)||(matches.length===1?matches[0]:null))?.id||"";
      syncSources();
    }catch{}
  }
  function useWindows(){
    cfg.automatic=true;el("automatic").checked=true;save();api.changeAuto(true);
  }
  async function launchHelper(pick){
    if(launchBusy)return;
    launchBusy=true;linkSerial++;syncSources();
    try{
      const launcher=window.pf?.launch;
      if(!launcher)throw Error();
      if(pick){
        const item=await launcher.pick("program");
        if(!item)return;
        if(!validHelper(item))return tell(t("Hãy chọn đúng AudioWide-3.0.exe trong Am-thanh-Windows.","Select AudioWide-3.0.exe in Am-thanh-Windows."));
        linked=item.id;
        try{localStorage.setItem(linkKey,linked)}catch{}
        tell(t("Đã liên kết. Bấm Mở bảng chọn loa để chọn thiết bị.","Linked. Click Open EXE to choose the output."));
      }else{
        await launcher.open(linked);
        if(source!=="sys"&&source!=="mic"&&!cfg.automatic)useWindows();
      }
    }catch{
      tell(t("Không mở được EXE. Kiểm tra quyền mở chương trình và chọn lại tệp.","Check launch permission and link the EXE again."));
    }finally{launchBusy=false;syncSources()}
  }
  function showPage(){
    // Both tabs use the same text and gradient controls for the selected shape.
    const home=el(page===3?"inset-picker":"title-home"),controls=el("title-controls");
    if(controls.parentNode!==home)home.append(controls);
    el("size-tools").hidden=page!==0 && (page!==2||!el("track-editor").hidden);
    [...el("pages").children].forEach((v,i)=>v.hidden=i!==page);
    [...el("tabs").children].forEach((v,i)=>v.classList.toggle("chosen",i===page));
    el("pages").scrollTop=0;
  }
  function hideDock(){
    if(dock.hidden)return;
    if(dock.contains(document.activeElement))document.activeElement.blur();
    dock.hidden=true;
    el("quick-scale").hidden=true;
  }
  function open(n){
    hideDock();
    page=n;root.hidden=false;panel.expand();
    showPage();sync(vi,mode,source);panel.place();
    if(n===0)root.querySelector("[data-mode].chosen")?.scrollIntoView({block:"nearest"});
  }
  function close(){root.hidden=true;el("notice").hidden=true;document.activeElement?.blur()}
  function brush(c,w,h,phase){return colors.brush(c,cfg,0,0,w,h,phase)}
  function tint(c,w,h,phase){
    if(cfg.paint==="solid" && cfg.tone1==="#ffffff")return;
    c.save();c.globalCompositeOperation="source-in";c.globalAlpha=1;c.shadowBlur=0;
    c.fillStyle=brush(c,w,h,phase);c.fillRect(0,0,w,h);c.restore();
  }
  function title(c,id,x,y,w,h,size){
    if(!cfg.labels[id]?.trim()||photos.hideText(id))return false;
    pendingTitle={id,x,y,w,h,size};
    return true;
  }
  // Draw after the spectrum tint and inset image. The gradient spans the ink
  // bounds of the entire label, even when it contains just two letters.
  function finishTitle(c,phase,beat=0){
    if(!pendingTitle)return;
    const {id,x,y,w,h,size}=pendingTitle;pendingTitle=null;
    const lines=cfg.labels[id].trim().split(/\r?\n/).slice(0,3);if(!lines[0])return;
    c.save();controls.transformTitle(c,id,x,y,w,h,beat);c.font='900 100px "Segoe UI",sans-serif';
    const fit=Math.min(size,h/(1.06*lines.length),w*100/Math.max(1,...lines.map(s=>c.measureText(s).width)));
    c.font='900 '+fit+'px "Segoe UI",sans-serif';c.textAlign="center";c.textBaseline="middle";
    const gap=fit*1.06,top=y-(lines.length-1)*gap/2;
    let x0=Infinity,y0=Infinity,x1=-Infinity,y1=-Infinity;
    lines.forEach((s,i)=>{
      if(!s.trim())return;
      const m=c.measureText(s),cy=top+i*gap;
      x0=Math.min(x0,x-m.actualBoundingBoxLeft);x1=Math.max(x1,x+m.actualBoundingBoxRight);
      y0=Math.min(y0,cy-m.actualBoundingBoxAscent);y1=Math.max(y1,cy+m.actualBoundingBoxDescent);
    });
    if(x1>x0&&y1>y0){
      const ink=cfg.inks[id];
      c.fillStyle=colors.brush(c,ink.paint==="match"?cfg:ink,x0,y0,x1-x0,y1-y0,phase);
      if(photos.active(id)){
        c.shadowColor="rgba(0,0,0,.88)";c.shadowBlur=Math.max(2,fit*.13);c.shadowOffsetY=1;
      }else if(id==="triad"){c.shadowBlur=6;c.shadowColor="rgba(255,255,255,.4)"}
      lines.forEach((s,i)=>c.fillText(s,x,top+i*gap,w));
    }
    c.restore();
  }
  function photoState(){
    const img=el("picture");img.hidden=!photoUrl;img.style.objectFit=cfg.fit;img.style.opacity=cfg.opacity/100;
    el("remove").disabled=!photoUrl;photos.show();
    el("photo-state").textContent=photoUrl?t("Đang dùng ảnh trên máy","Local image active"):t("Nền trong suốt","Transparent background");
  }
  async function upload(file){
    if(!file)return;const job=++uploadId;
    try{
      if(!/^image\/(png|jpeg|webp|avif)$/.test(file.type)||file.size>32*1024*1024)throw Error();
      const bmp=await createImageBitmap(file);
      if(job!==uploadId){bmp.close();return}
      const a=document.createElement("canvas");let data;
      for(const cap of [2560,1920,1280,900]){
        const k=Math.min(1,cap/Math.max(bmp.width,bmp.height));
        a.width=Math.max(1,Math.round(bmp.width*k));a.height=Math.max(1,Math.round(bmp.height*k));
        a.getContext("2d").drawImage(bmp,0,0,a.width,a.height);
        data=a.toDataURL("image/webp",.87);if(data.length<2500000)break;
      }
      bmp.close();localStorage.setItem(imageKey,data);photoUrl=data;el("picture").src=data;photoState();
      tell(t("Đã lưu ảnh nền","Image saved"));
    }catch{tell(t("Không đọc hoặc lưu được ảnh. Thử JPG, PNG hoặc WebP nhỏ hơn 32 MB.","Cannot save image. Try a JPG, PNG or WebP under 32 MB."))}
    finally{el("upload").value=""}
  }
  function warnRate(rate){if(cfg.hi>rate/2)tell(t("Bấm lại nguồn âm thanh để dùng tần số cao hơn.","Restart the source for a higher limit."))}
  function init(){
    air.init(tell);photos.init();
    el("native-open").onclick=()=>launchHelper(!linked);
    el("native-pick").onclick=()=>launchHelper(true);
    el("sys-pick").onclick=()=>api.pickSys();
    el("resume-auto").onclick=useWindows;
    restoreLink();
    for(const k of ["width","gap"]){
      const field=el("bar-"+k);
      field.oninput=()=>{barStyles[mode][k]=field.valueAsNumber;syncResponse()};
      field.onchange=save;
    }
    el("reset-bars").onclick=()=>{barStyles[mode]={width:0,gap:100};syncResponse();save()};
    el("fast-response").onchange=e=>{cfg.fastResponse=e.target.checked;api.changeResponse();syncResponse();save()};
    el("smooth-release").onchange=e=>{cfg.smoothRelease=e.target.checked;syncResponse();save()};
    el("release-ms").oninput=e=>{cfg.releaseMs=e.target.valueAsNumber;el("release-val").value=cfg.releaseMs+" ms"};
    el("release-ms").onchange=save;
    el("effect-scale").oninput=e=>setScale(e.target.valueAsNumber);
    el("effect-scale").onchange=saveScale;
    el("reset-scale").onclick=()=>{setScale(100);saveScale()};
    // The style name is also a quick adjustment target when the editor is closed.
    el("btn-mode").addEventListener("wheel",e=>{
      if(!e.deltaY||e.ctrlKey||e.metaKey)return;
      e.preventDefault();
      setScale((scales[mode]||100)-Math.sign(e.deltaY)*5);saveScale();
      const badge=el("quick-scale");
      badge.value=el("scale-value").value;badge.hidden=false;
      clearTimeout(scaleTimer);scaleTimer=setTimeout(()=>badge.hidden=true,850);
    },{passive:false});
    el("studio-open").onclick=()=>open(1);el("close").onclick=close;
    // The canvas and the empty strip below it are the only toggle targets.
    // Controls and the draggable track label handle their own gestures.
    stage.addEventListener("dblclick",e=>{
      if(e.button!==0||!root.hidden||!(e.target===stage||e.target===el("viz")||e.target===el("picture")))return;
      e.preventDefault();e.stopPropagation();
      if(dock.hidden)dock.hidden=false;
      else hideDock();
    });
    stage.addEventListener("mouseleave",hideDock);
    document.addEventListener("visibilitychange",()=>{if(document.hidden)hideDock()});
    document.addEventListener("keydown",e=>{
      if(e.key!=="Escape"||e.isComposing)return;
      if(!root.hidden){e.preventDefault();close()}
      else if(!dock.hidden){e.preventDefault();hideDock()}
    });
    el("from-hz").value=cfg.lo;el("to-hz").value=cfg.hi;
    el("range-form").onsubmit=e=>{
      e.preventDefault();const lo=el("from-hz").valueAsNumber,hi=el("to-hz").valueAsNumber;
      if(!(lo>=1&&hi<=20000&&lo<hi))return tell(t("Tần số đầu phải nhỏ hơn tần số cuối.","Minimum must be below maximum."));
      cfg.lo=lo;cfg.hi=hi;save();sync(vi,mode,source);
      tell(t("Đã áp dụng ","Applied ")+lo+" – "+hi+" Hz");api.changeRange();
      if(source==="legacy")tell(t("Bridge cũ có dải cố định. Dùng AudioWide, Hệ thống hoặc Micrô.","Use AudioWide, Sys or Mic for adjustable limits."));
    };
    el("automatic").checked=cfg.automatic;el("automatic").onchange=e=>{cfg.automatic=e.target.checked;save();api.changeAuto(cfg.automatic)};
    effectEditor=colors.editor(el("effect-ink"),"effect",save,tell);
    textEditor=colors.editor(el("text-ink"),"text",()=>{
      const id=el("subject").value;
      if(mode!==id)api.select(id);
      save();
    },tell);
    el("subject").onchange=()=>{updateText();api.select(el("subject").value)};
    el("logo").oninput=e=>{
      const id=el("subject").value,field=e.target;
      const value=field.value.split(/\r?\n/).slice(0,3).join("\n");
      if(value!==field.value)field.value=value;
      cfg.labels[id]=value;
      if(mode!==id)api.select(id);
      if(value.trim())photos.revealTitle(id);
      if(id==="trapnation"){cfg.cover=false;el("cover").checked=false}
      save();
    };
    el("reset-label").onclick=()=>{const id=el("subject").value;cfg.labels[id]=labels[id];updateText();save()};
    el("cover").checked=cfg.cover;el("cover").onchange=e=>{cfg.cover=e.target.checked;save()};
    el("upload").onchange=e=>upload(e.target.files[0]);
    root.querySelector(".file").onkeydown=e=>{if(e.key==="Enter"||e.key===" "){e.preventDefault();el("upload").click()}};
    el("remove").onclick=()=>{uploadId++;photoUrl="";el("picture").removeAttribute("src");try{localStorage.removeItem(imageKey)}catch{}photoState()};
    el("fit").onchange=e=>{cfg.fit=e.target.value;save();photoState()};
    el("opacity").value=cfg.opacity;el("opacity").oninput=e=>{cfg.opacity=Number(e.target.value);photoState();save()};
    try{photoUrl=localStorage.getItem(imageKey)||"";if(photoUrl)el("picture").src=photoUrl}catch{}
    photoState();
  }
  return {config:cfg,air,photos,device,track,controls,barLayout,effectScale,init,sync,open,hideDock,brush,tint,title,finishTitle,warnRate,tell};
};
