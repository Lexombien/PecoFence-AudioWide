// Desktop transport controls and per-effect offsets. The original visualizer,
// artwork and text keep their shared coordinate system.
window.createControls=function(){
  "use strict";
  const $=id=>document.getElementById(id),key="aw_controls_31";
  const clamp=(n,a,b)=>Math.min(b,Math.max(a,n));
  const defaults={on:false,x:50,y:85,width:520,scale:100,rail:4,ink:"#f4f8ff",accent:"#94dcff",back:"#0d1424",alpha:84};
  const zero={x:0,y:0,tx:0,ty:0,pulse:false,amount:14,font:100,motion:"beat"};
  let data={};
  try{data=JSON.parse(localStorage.getItem(key))||{}}catch{}
  function read(def,v){
    const out={...def};
    for(const k in def){
      const n=v?.[k];
      if(typeof def[k]==="boolean"&&typeof n==="boolean")out[k]=n;
      if(k==="motion"&&["beat","spectrum","level"].includes(n))out[k]=n;
      if(k!=="motion"&&typeof def[k]==="string"&&/^#[\da-f]{6}$/i.test(n))out[k]=n;
      if(typeof def[k]==="number"&&Number.isFinite(n)){
        const [a,b]=k==="font"?[25,300]:k==="scale"?[60,180]:k==="rail"?[2,14]:k==="amount"?[1,50]:k==="width"?[260,880]:def===zero?[-100,100]:[0,100];
        out[k]=clamp(n,a,b);
      }
    }
    return out;
  }
  const cfg=read(defaults,data.player);
  const pos=Object.fromEntries(window.audioStyles.map(([id])=>[id,read(zero,data.positions?.[id])]));
  let vi=true,mode="",subject="",translated,media=null,stamp=0,drag=null;
  const strings=[],rows=[],bar=$("player"),editor=$("play-editor");
  const t=(a,b)=>vi?a:b;
  function save(){try{localStorage.setItem(key,JSON.stringify({player:cfg,positions:pos}))}catch{}}
  function node(parent,tag,id,cls){
    const n=document.createElement(tag);if(id)n.id=id;if(cls)n.className=cls;parent.append(n);return n;
  }
  function words(n,a,b){strings.push(()=>{n.textContent=t(a,b)});return n}
  function hint(n,a,b){strings.push(()=>{n.title=t(a,b);n.setAttribute("aria-label",n.title)})}
  function group(root,a,b,reset){
    const line=node(root,"div",null,"line aw-heading");words(node(line,"strong"),a,b);
    const btn=words(node(line,"button",root.id+"-reset"),"Đặt lại","Reset");btn.onclick=()=>{reset();edit();save()};
  }
  function field(parent,id,k,a,b,get,min,max){
    const range=typeof min==="number",type=range?"range":typeof min==="string"?"color":"checkbox";
    const l=node(parent,"label",null,range?"air-scale":"aw-check");
    words(node(l,"span"),a,b);
    const input=node(l,"input",id);
    input.type=type;hint(input,a,b);
    if(!range)l.prepend(input);
    let out;
    if(range){input.min=min;input.max=max;input.step=1;out=node(l,"output");out.htmlFor.add(id)}
    const paint=()=>{
      const v=get()?.[k];if(v==null)return;
      if(range){input.value=v;out.value=Math.round(v)+(k==="width"||k==="rail"?" px":"%")}
      else if(type==="checkbox")input.checked=v;else input.value=v;
    };
    rows.push(paint);
    input.oninput=()=>{get()[k]=range?input.valueAsNumber:type==="checkbox"?input.checked:input.value;paint();apply()};
    input.onchange=save;
    return l;
  }
  const effect=()=>pos[mode],text=()=>pos[subject],player=()=>cfg;
  const fx=$("effect-place"),tx=$("text-place");
  group(fx,"Vị trí hiệu ứng","Effect position",()=>Object.assign(effect(),{x:0,y:0}));
  group(tx,"Vị trí chữ","Text position",()=>Object.assign(text(),{tx:0,ty:0,pulse:false,amount:14,font:100,motion:"beat"}));
  for(const [parent,prefix,get] of [[fx,"",effect],[tx,"t",text]]){
    field(parent,parent.id+"-x",prefix+"x","Ngang","Horizontal",get,-100,100);
    field(parent,parent.id+"-y",prefix+"y","Dọc","Vertical",get,-100,100);
  }
  field(tx,"text-size","font","Cỡ chữ","Text size",text,25,300);
  field(tx,"text-pulse","pulse","Chữ nảy theo nhạc","Pulse text to music",text);
  const sourceRow=node(tx,"div",null,"line");
  const sourceLabel=words(node(sourceRow,"label"),"Nguồn nhịp chữ","Text response");
  sourceLabel.htmlFor="text-motion";
  const source=node(sourceRow,"select","text-motion");
  for(const [k,a,b] of [["beat","Bass","Bass"],["spectrum","Toàn phổ","Full spectrum"],["level","Âm lượng","Level"]]){
    const opt=words(node(source,"option"),a,b);opt.value=k;
  }
  source.onchange=()=>{text().motion=source.value;save()};
  rows.push(()=>source.value=text()?.motion||"beat");
  words(node(fx,"p"),"Giữ chuột trái trên vùng hiệu ứng và kéo để đổi vị trí.","Drag the visualizer with the left mouse button to move it.");
  const depth=field(tx,"text-depth","amount","Độ nảy","Pulse depth",text,1,50);
  const lockKey="aw_position_locks_v1";
  let stored;
  try{stored=JSON.parse(localStorage.getItem(lockKey))}catch{}
  const locks={},checks={};
  const heading=node(editor,"div",null,"line aw-heading");
  words(node(heading,"strong"),"Khóa vị trí","Position locks");
  const toggleLocks=node(heading,"button","lock-all");
  const lockRow=node(editor,"div","position-locks");
  for(const [id,a,b] of [["effect","Hiệu ứng","Effect"],["track","Tên bài hát","Song title"],["player","Thanh phát","Playback bar"]]){
    const label=node(lockRow,"label",null,"aw-check");
    const box=checks[id]=node(label,"input","lock-"+id);
    box.type="checkbox";locks[id]=stored?.[id]===true;
    words(node(label,"span"),a,b);
    box.onchange=()=>{locks[id]=box.checked;commitLocks()};
  }
  const allLocked=()=>Object.values(locks).every(Boolean);
  toggleLocks.onclick=()=>{
    const next=!allLocked();
    for(const id in locks)locks[id]=next;
    commitLocks();
  };
  function commitLocks(){
    refreshLocks();
    try{localStorage.setItem(lockKey,JSON.stringify(locks))}catch{}
  }
  function refreshLocks(){
    for(const id in locks)checks[id].checked=locks[id];
    toggleLocks.textContent=allLocked()?t("Mở khóa cả 3","Unlock all"):t("Khóa cả 3","Lock all");
    $("track-pill").classList.toggle("position-locked",locks.track);
    icon(grip,locks.player?"locked":"grip");
    grip.disabled=locks.player;
    if(locks.player)grip.setAttribute("aria-label",grip.title=t("Đã khóa vị trí","Position locked"));
    else grip.setAttribute("aria-label",grip.title=t("Kéo để di chuyển","Drag to move"));
  }
  group(editor,"Thanh phát nhạc","Playback bar",()=>Object.assign(cfg,defaults));
  field(editor,"play-enabled","on","Hiện thanh điều khiển","Show playback bar",player);
  const options=node(editor,"div","play-options");
  for(const [k,a,b,max] of [["x","Ngang","Horizontal",100],["y","Dọc","Vertical",100],["width","Chiều rộng","Width",880],["alpha","Độ nền","Opacity",100]])
    field(options,"play-"+k,k,a,b,player,k==="width"?260:0,max);
  field(options,"play-scale","scale","Cỡ thanh","Bar size",player,60,180);
  field(options,"play-rail","rail","Độ dày","Track height",player,2,14);
  const colors=node(options,"div",null,"play-colors");
  for(const [k,a,b] of [["ink","Biểu tượng","Icons"],["accent","Tiến trình","Progress"],["back","Nền","Background"]])
    field(colors,"play-"+k,k,a,b,player,"color");
  words(node(options,"p"),"Kéo tay cầm ⋮⋮ để di chuyển.","Drag the grip to move.");
  words(node(editor,"p"),"Phát và tua dùng phiên đa phương tiện của Windows, tùy ứng dụng hỗ trợ. Âm lượng và tắt tiếng áp dụng cho loa mặc định của Windows, kể cả ứng dụng khác.","Playback and seeking depend on the Windows media session. Volume and mute affect the default Windows output, including other apps.");
  const paths={
    previous:"M5 5v14M19 5 8 12l11 7z",next:"M19 5v14M5 5l11 7-11 7z",
    play:"M7 4l12 8-12 8z",pause:"M8 5v14M16 5v14",
    volume:"M3 9h4l5-4v14l-5-4H3zM16 8q4 4 0 8M19 5q7 7 0 14",
    mute:"M3 9h4l5-4v14l-5-4H3zM16 9l6 6m0-6-6 6",
    locked:"M6 10H18V20H6Z M8 10V7a4 4 0 0 1 8 0v3",
    grip:"M9 6h.1M15 6h.1M9 12h.1M15 12h.1M9 18h.1M15 18h.1"
  };
  function icon(b,name){
    if(b.dataset.icon===name)return;b.dataset.icon=name;
    const ns="http://www.w3.org/2000/svg",svg=document.createElementNS(ns,"svg"),path=document.createElementNS(ns,"path");
    svg.setAttribute("viewBox","0 0 24 24");svg.setAttribute("aria-hidden","true");
    path.setAttribute("d",paths[name]);svg.append(path);b.replaceChildren(svg);
  }
  function btn(id,name,a,b){
    const n=node(bar,"button","player-"+id);icon(n,name);hint(n,a,b);return n;
  }
  const grip=btn("grip","grip","Kéo để di chuyển","Drag to move");
  const prev=btn("prev","previous","Bài trước","Previous track"),play=btn("toggle","play","Phát","Play"),next=btn("next","next","Bài sau","Next track");
  const time=node(bar,"div","player-time"),at=node(time,"span");
  function range(root,id,a,b){
    const n=node(root,"input",id);n.type="range";n.min=0;n.max=100;n.value=0;n.step=.1;hint(n,a,b);return n;
  }
  const seek=range(time,"player-seek","Tua bài","Seek"),end=node(time,"span");
  const mute=btn("mute","volume","Tắt tiếng Windows","Mute Windows output");
  const volume=range(bar,"player-volume","Âm lượng Windows","Windows volume");volume.step=1;
  const message=node($("stage"),"div","player-note");message.hidden=true;message.setAttribute("role","status");
  let noteTimer,timer,volTimer,volumeBusy=false,output=null,editing="",pending=false,serial=0;
  function note(a,b){
    message.textContent=t(a,b);message.hidden=false;clearTimeout(noteTimer);
    noteTimer=setTimeout(()=>message.hidden=true,2600);
  }
  function zoom(){return Math.min(cfg.scale/100,Math.max(.45,(innerWidth-12)/218),Math.max(.45,(innerHeight-12)/90))}
  function position(){
    if(bar.hidden)return;
    bar.style.zoom=zoom();bar.style.maxWidth=(innerWidth-12)/zoom()+"px";
    const rect=bar.getBoundingClientRect();
    const w=Math.max(0,innerWidth-rect.width-12),h=Math.max(0,innerHeight-rect.height-12);
    bar.style.left=(6+w*cfg.x/100)/zoom()+"px";bar.style.top=(6+h*cfg.y/100)/zoom()+"px";
    bar.classList.toggle("compact",bar.offsetWidth<421);
  }
  const fmt=s=>{
    s=Math.floor(Math.max(0,s||0));
    return (s>=3600?Math.floor(s/3600)+":":"")+String(Math.floor(s/60)%60).padStart(s>=3600?2:1,"0")+":"+String(s%60).padStart(2,"0");
  };
  function fill(r){r.style.setProperty("--pct",100*r.valueAsNumber/(Number(r.max)||1)+"%")}
  function paintTime(){
    if(bar.hidden)return;
    const duration=Number(media?.duration)||0;
    if(editing!=="seek"){
      seek.max=duration>0?duration:1;
      seek.value=duration>0?Math.min(duration,(Number(media?.position)||0)+(media?.playing?(performance.now()-stamp)/1000:0)):0;
    }
    at.textContent=duration>0?fmt(seek.valueAsNumber):"–:––";end.textContent=duration>0?fmt(duration):"–:––";
    fill(seek);seek.setAttribute("aria-valuetext",at.textContent+" / "+end.textContent);
  }
  function paint(){
    const running=!!media?.playing;
    icon(play,running?"pause":"play");
    play.title=running?t("Tạm dừng","Pause"):t("Phát","Play");
    play.setAttribute("aria-label",play.title);
    for(const b of [prev,next,play])b.disabled=!media||pending;
    seek.disabled=!(media?.duration>0)||pending;
    volume.disabled=mute.disabled=!output||volumeBusy;
    icon(mute,output?.muted?"mute":"volume");
    mute.title=output?.muted?t("Bật tiếng Windows","Unmute Windows output"):t("Tắt tiếng Windows","Mute Windows output");
    mute.setAttribute("aria-label",mute.title);
    if(output&&editing!=="volume")volume.value=Math.round(output.volume*100);
    volume.title=t("Âm lượng Windows","Windows volume")+" · "+volume.value+"%";
    fill(volume);paintTime();
  }
  async function readOutput(){
    if(bar.hidden||editing==="volume"||volumeBusy||!window.pf?.media)return;
    const request=++serial;
    try{
      const v=await pf.media.current("output");
      if(request===serial&&Number.isFinite(v?.volume)&&typeof v.muted==="boolean"){output=v;paint()}
    }catch{if(request===serial){output=null;paint()}}
  }
  async function send(name,value){
    const sound=name==="volume"||name==="mute",before=media;
    if(sound ? volumeBusy : pending)return;
    if(sound){volumeBusy=true;serial++}else pending=true;
    try{
      const result=await (value===undefined?pf.media.control(name):pf.media.control(name,value));
      if(!result)throw Error();
      if(sound){if(!Number.isFinite(result.volume))throw Error();output=result}
      else if(name==="seek"&&media&&media===before){media={...media,position:value};stamp=performance.now()}
      else if(name==="playpause"&&media&&media===before){media={...media,position:seek.valueAsNumber,playing:!media.playing};stamp=performance.now()}
    }catch{
      if(!output&&(name==="seek"||sound))note("Cần cập nhật pecofence.exe để tua và chỉnh âm lượng.","Update pecofence.exe for seeking and volume.");
      else note("Lệnh chưa được hỗ trợ. Kiểm tra ứng dụng phát và bản PecoFence mới.","Command unavailable. Check the player and PecoFence version.");
    }finally{
      if(sound)volumeBusy=false;else pending=false;
      editing="";paint();
    }
  }
  prev.onclick=()=>send("previous");play.onclick=()=>send("playpause");next.onclick=()=>send("next");
  mute.onclick=()=>send("mute",output.muted?0:1);
  for(const [r,name] of [[seek,"seek"],[volume,"volume"]]){
    // Map screen coordinates directly. Native range input hit testing in
    // some WebView builds uses unscaled coordinates under CSS zoom.
    let pointer=null;
    function scrub(e){
      const box=r.getBoundingClientRect(),pad=Math.max(11,cfg.rail+5)*zoom()/2;
      const fraction=clamp((e.clientX-box.left-pad)/Math.max(1,box.width-2*pad),0,1);
      r.value=fraction*Number(r.max);editing=name;paint();
    }
    r.onpointerdown=e=>{
      if(r.disabled||e.button!==0||!e.isPrimary)return;
      e.preventDefault();pointer=e.pointerId;r.setPointerCapture(pointer);scrub(e);
    };
    r.onpointermove=e=>{if(pointer===e.pointerId)scrub(e)};
    r.onpointerup=e=>{
      if(pointer!==e.pointerId)return;
      scrub(e);pointer=null;
      send(name,r.valueAsNumber/(name==="volume"?100:1));
    };
    r.onlostpointercapture=()=>{if(pointer!==null){pointer=null;editing="";paint()}};
    r.oninput=()=>{editing=name;paint()};
    r.onchange=()=>send(name,r.valueAsNumber/(name==="volume"?100:1));
    r.onpointercancel=()=>{pointer=null;editing="";paint()};
    r.onblur=()=>{if(!pending&&!volumeBusy){editing="";paint()}};
  }
  strings.push(refreshLocks);
  grip.onpointerdown=e=>{
    if(locks.player)return;
    if(e.button!==0)return;
    drag={id:e.pointerId,x:e.clientX-bar.getBoundingClientRect().left,y:e.clientY-bar.getBoundingClientRect().top};
    grip.setPointerCapture(e.pointerId);
  };
  grip.onpointermove=e=>{
    if(locks.player||!drag||e.pointerId!==drag.id)return;
    cfg.x=Math.round(clamp((e.clientX-drag.x-6)*100/Math.max(1,innerWidth-bar.getBoundingClientRect().width-12),0,100));
    cfg.y=Math.round(clamp((e.clientY-drag.y-6)*100/Math.max(1,innerHeight-bar.getBoundingClientRect().height-12),0,100));
    position();rows.forEach(f=>f());
  };
  grip.onlostpointercapture=()=>{drag=null;save()};
  addEventListener("resize",position);new ResizeObserver(position).observe(bar);
  function apply(){
    options.hidden=!cfg.on;depth.hidden=sourceRow.hidden=!text()?.pulse;
    bar.style.setProperty("--rail",cfg.rail+"px");
    bar.style.setProperty("--knob",Math.max(11,cfg.rail+5)+"px");
    bar.hidden=!cfg.on||document.hidden;
    bar.style.width=cfg.width+"px";
    for(const k of ["ink","accent"])bar.style.setProperty("--"+k,cfg[k]);
    const rgb=[1,3,5].map(i=>parseInt(cfg.accent.slice(i,i+2),16));
    bar.style.setProperty("--play-contrast",rgb[0]*.299+rgb[1]*.587+rgb[2]*.114<135?"#ffffff":"#101422");
    bar.style.backgroundColor=cfg.back+Math.round(cfg.alpha*2.55).toString(16).padStart(2,"0");
    position();
    if(bar.hidden){serial++;clearInterval(timer);clearInterval(volTimer);timer=volTimer=null;message.hidden=true}
    else if(!timer){paint();readOutput();timer=setInterval(paintTime,250);volTimer=setInterval(readOutput,2000)}
  }
  const canvas=$("viz");
  let move=null;
  canvas.addEventListener("pointerdown",e=>{
    if(locks.effect||!e.isPrimary||e.button!==0||!effect())return;
    const r=canvas.getBoundingClientRect();
    move={id:e.pointerId,p:effect(),x:e.clientX,y:e.clientY,left:effect().x,top:effect().y,w:r.width,h:r.height,active:false};
    canvas.setPointerCapture(e.pointerId);
  });
  canvas.addEventListener("pointermove",e=>{
    if(locks.effect||!move||e.pointerId!==move.id||move.p!==effect())return;
    const dx=e.clientX-move.x,dy=e.clientY-move.y;
    if(!move.active&&Math.hypot(dx,dy)<5)return;
    move.active=true;canvas.classList.add("moving");
    move.p.x=clamp(move.left+200*dx/Math.max(1,move.w),-100,100);
    move.p.y=clamp(move.top+200*dy/Math.max(1,move.h),-100,100);
    rows.forEach(f=>f());
  });
  canvas.addEventListener("lostpointercapture",()=>{
    if(move?.active)save();move=null;canvas.classList.remove("moving");
  });
  function edit(){rows.forEach(f=>f());apply()}
  document.addEventListener("visibilitychange",apply);
  return {
    sync(isVi,id){
      const changed=mode!==id;mode=id;
      if(translated!==isVi){translated=vi=isVi;strings.forEach(f=>f());paint();edit()}
      else if(changed)edit();
    },
    subject(id){subject=id;edit()},
    session(m){media=m;stamp=performance.now();if(!bar.hidden)paint()},
    translate(c,w,h){const p=effect();if(p)c.translate(p.x*w/200,p.y*h/200)},
    transformTitle(c,id,x,y,w,h,beat){
      const p=pos[id];if(!p)return;
      const response=typeof beat==="number"?beat:beat[p.motion]||0;
      const k=p.font/100*(p.pulse?1+response*p.amount/100:1);
      c.translate(x+p.tx*w/200,y+p.ty*h/200);c.scale(k,k);c.translate(-x,-y);
    }
  };
};
