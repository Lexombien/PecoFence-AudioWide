/* The track belongs to the widget, independent of the text inside a shape. */
window.createTrack=function(tell){
  "use strict";
  const $=id=>document.getElementById(id),key="aw_track_27",pill=$("track-pill"),stage=$("stage");
  const defaults={x:0,y:0,size:12,back:true,bg:"#141418",alpha:62,ink:AWColors.read(null,"track")};
  const s={...defaults};
  const clamp=(n,min,max)=>Math.max(min,Math.min(max,n));
  try{
    const v=JSON.parse(localStorage.getItem(key)||"{}");
    for(const [k,a,b] of [["x",0,100],["y",0,100],["size",9,56],["alpha",0,100]])
      if(Number.isFinite(v[k]))s[k]=clamp(v[k],a,b);
    if(typeof v.back==="boolean")s.back=v.back;
    if(/^#[\da-f]{6}$/i.test(v.bg))s.bg=v.bg;
    s.ink=AWColors.read(v.ink,"track");
  }catch{}
  const places=[
    [50,100,"Dưới hiệu ứng","Below effect"],[0,100,"Dưới bên trái","Bottom left"],[100,100,"Dưới bên phải","Bottom right"],
    [0,0,"Trên bên trái","Top left"],[50,0,"Trên chính giữa","Top center"],[100,0,"Trên bên phải","Top right"],
    [50,50,"Giữa khung","Center"],[null,null,"Tùy chỉnh","Custom"]
  ];
  const words={
    "style-main":["Hiệu ứng & chữ","Effect & text"],"style-track":["Tên bài hát","Track title"],
    "track-place-label":["Vị trí","Position"],"track-size-label":["Cỡ chữ","Text size"],
    "track-x-label":["Ngang","Horizontal"],"track-y-label":["Dọc","Vertical"],
    "track-back-label":["Nền tên bài hát","Title background"],"track-alpha-label":["Độ đậm nền","Background"],
    "track-reset":["Đặt lại","Reset"]
  };
  let vi=null,visible=false,drag=null;
  const tr=(a,b)=>vi?a:b;
  function save(){try{localStorage.setItem(key,JSON.stringify(s))}catch{tell(tr("Không lưu được tên bài hát.","Could not save track settings."))}}
  function tab(song){
    $("style-track").classList.toggle("chosen",song);$("style-main").classList.toggle("chosen",!song);
    $("look-main").hidden=song;$("track-editor").hidden=!song;
    $("size-tools").hidden=song;$("pages").scrollTop=0;
  }
  $("style-track").onclick=()=>tab(true);
  $("style-main").onclick=()=>tab(false);
  const edit=AWColors.editor($("track-ink"),"track",()=>{paint();save()},tell);
  function paint(){
    for(const node of [pill,$("track-sample")]){
      const text=node.querySelector(".track-text"),solid=s.ink.paint==="solid";
      node.style.fontSize=s.size+"px";node.style.color=solid?s.ink.tone1:s.ink.stops[0][1];
      node.classList.toggle("clear-back",!s.back||s.alpha===0);
      node.style.backgroundColor=s.back?s.bg+Math.round(255*s.alpha/100).toString(16).padStart(2,"0"):"transparent";
      text.classList.toggle("track-gradient",!solid);
      text.classList.toggle("track-spin",s.ink.paint==="spin");
      text.style.backgroundImage=solid?"none":AWColors.cssBrush(s.ink);
    }
    $("track-back").checked=s.back;$("track-bg").value=s.bg;
    $("track-bg").hidden=$("track-alpha-row").hidden=!s.back;
    for(const k of ["size","alpha"]){
      $("track-"+k).value=s[k];$("track-"+k+"-out").value=s[k]+(k==="size"?" px":"%");
    }
    position();
  }
  function reserveSpace(){
    // Keep enough room for a caption on short widgets, retaining the requested size on resize.
    const padding=s.back&&s.alpha?26:14;
    const size=Math.min(s.size,Math.max(9,Math.floor((stage.clientHeight*.5-padding)/1.25)));
    pill.style.fontSize=size+"px";
    const space=visible&&s.y===100?Math.ceil(size*1.25)+padding:0;
    stage.style.setProperty("--track-space",space+"px");
  }
  if(typeof ResizeObserver!=="undefined")new ResizeObserver(reserveSpace).observe(stage);
  else window.addEventListener("resize",reserveSpace);
  function position(){
    const n=places.findIndex(a=>a[0]===s.x&&a[1]===s.y);
    $("track-placement").value=String(n<0?places.length-1:n);
    for(const k of ["x","y"]){
      $("track-"+k).value=s[k];$("track-"+k+"-out").value=Math.round(s[k])+"%";
    }
    // Position within the available travel, so even a new, longer title fits.
    pill.style.left="calc("+s.x+"% + "+(12-.24*s.x)+"px)";
    pill.style.top="calc("+s.y+"% + "+(10-.2*s.y)+"px)";
    pill.style.transform="translate("+(-s.x)+"%,"+(-s.y)+"%)";
    stage.classList.toggle("dock-above",visible&&s.y>60);
    reserveSpace();
  }
  $("track-placement").onchange=e=>{
    const [x,y]=places[+e.target.value];
    if(x===null){$("track-x").focus();return}
    s.x=x;s.y=y;position();save();
  };
  for(const k of ["x","y","size","alpha"]){
    $("track-"+k).oninput=e=>{s[k]=e.target.valueAsNumber;if(k==="x"||k==="y")position();else paint()};
    $("track-"+k).onchange=save;
  }
  $("track-bg").oninput=e=>{s.bg=e.target.value;paint();save()};
  $("track-back").onchange=e=>{s.back=e.target.checked;paint();save()};
  $("track-reset").onclick=()=>{Object.assign(s,defaults,{ink:AWColors.read(null,"track")});edit(s.ink,vi);paint();save()};
  pill.onpointerdown=e=>{
    if(pill.classList.contains("position-locked"))return;
    if(!visible||!e.isPrimary||e.button!==0)return;
    const box=pill.getBoundingClientRect();
    drag={id:e.pointerId,x:e.clientX-box.left,y:e.clientY-box.top};
    pill.setPointerCapture(e.pointerId);pill.classList.add("moving");e.preventDefault();e.stopPropagation();
  };
  pill.onpointermove=e=>{
    if(pill.classList.contains("position-locked"))return;
    if(!drag||e.pointerId!==drag.id)return;
    const b=stage.getBoundingClientRect();
    const coord=(v,space,pad,old)=>space>2*pad?Math.round(clamp(100*(v-pad)/(space-2*pad),0,100)):old;
    s.x=coord(e.clientX-b.left-drag.x,b.width-pill.offsetWidth,12,s.x);
    s.y=coord(e.clientY-b.top-drag.y,b.height-pill.offsetHeight,10,s.y);
    position();
  };
  pill.onlostpointercapture=()=>{if(drag){drag=null;pill.classList.remove("moving");save()}};
  function sync(isVi,enabled,media){
    if(vi!==isVi){
      vi=isVi;
      for(const [id,pair] of Object.entries(words))$(id).textContent=tr(...pair);
      $("track-placement").replaceChildren(...places.map(([x,y,a,b],i)=>new Option(tr(a,b),String(i))));
      $("track-bg").setAttribute("aria-label",tr("Màu nền tên bài hát","Track background color"));
      edit(s.ink,vi);paint();
    }
    const title=media?.title?media.title+(media.artist?" · "+media.artist:""):"";
    visible=!!(enabled&&title);
    if($("track-text").textContent!==title)$("track-text").textContent=title;
    $("track-sample-text").textContent=title||tr("Tên bài hát · Nghệ sĩ","Track title · Artist");
    $("track-hint").textContent=!enabled?tr("Bật “Hiện tên bài đang phát” trong cài đặt tiện ích PecoFence để hiện trên màn hình.","Enable “Show playing track pill” in PecoFence plugin settings."):
      title?tr("Kéo tên bài hát trên khung để đặt vị trí tùy ý.","Drag the track title to position it anywhere."):
      tr("Đây là mẫu xem trước. Tên thật sẽ hiện khi có thông tin bài hát.","Preview only. The title appears when track information is available.");
    pill.title=visible?title:"";pill.classList.toggle("hidden",!visible);
    pill.setAttribute("aria-hidden",String(!visible));
    position();
  }
  return {sync,top:()=>visible&&s.y===0};
};
