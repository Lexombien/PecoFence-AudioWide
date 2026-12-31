/* The panel belongs to the widget's WebView. Keep its handle inside the viewport. */
window.createPanel = function(root) {
  "use strict";
  const handle=root.querySelector("header"), fold=document.getElementById("fold");
  const peek=document.getElementById("peek");
  const key="aw_panel_position_22";
  const grip=document.getElementById("panel-resize"),sizeKey="aw_panel_size_30";
  let pos=null,drag=null,vi=true,size=null,stretch=null;
  try{const v=JSON.parse(localStorage.getItem(sizeKey));if(v&&[v.w,v.h].every(n=>Number.isFinite(n)&&n>0))size=v}catch{}
  function fit(){
    const custom=!!size&&!root.classList.contains("folded");
    root.classList.toggle("sized",custom);
    root.style.width=custom?Math.max(1,Math.min(innerWidth-12,Math.max(300,size.w)))+"px":"";
    root.style.height=custom?Math.max(1,Math.min(innerHeight-12,Math.max(150,size.h)))+"px":"";
  }
  function resizeFrom(box,w,h){
    const x=Math.max(5,box.left),y=Math.max(5,box.top);
    size={w:Math.min(Math.max(300,w),innerWidth-x-5),h:Math.min(Math.max(150,h),innerHeight-y-5)};
    fit();
    pos={x:Math.min(1,(x-5)/Math.max(1,innerWidth-root.offsetWidth-10)),y:Math.min(1,(y-5)/Math.max(1,innerHeight-root.offsetHeight-10))};
    place();
  }
  function saveSize(){
    try{localStorage.setItem(sizeKey,JSON.stringify(size));localStorage.setItem(key,JSON.stringify(pos))}catch{}
  }
  grip.addEventListener("pointerdown",e=>{
    if(e.button!==0||!e.isPrimary)return;
    const box=root.getBoundingClientRect();
    stretch={id:e.pointerId,box,x:e.clientX,y:e.clientY};
    grip.setPointerCapture(e.pointerId);e.preventDefault();
  });
  grip.addEventListener("pointermove",e=>{
    if(stretch?.id!==e.pointerId)return;
    const {box,x,y}=stretch;
    resizeFrom(box,box.width+e.clientX-x,box.height+e.clientY-y);
  });
  for(const event of ["pointerup","pointercancel","lostpointercapture"])grip.addEventListener(event,e=>{
    if(stretch?.id===e.pointerId){stretch=null;saveSize()}
  });
  grip.addEventListener("keydown",e=>{
    const delta={ArrowDown:[0,20],ArrowUp:[0,-20],ArrowRight:[20,0],ArrowLeft:[-20,0]}[e.key];
    if(!delta)return;
    e.preventDefault();const r=root.getBoundingClientRect();
    resizeFrom(r,r.width+delta[0],r.height+delta[1]);saveSize();
  });
  try {
    const p=JSON.parse(localStorage.getItem(key));
    if(p&&[p.x,p.y].every(v=>Number.isFinite(v)&&v>=0&&v<=1))pos=p;
  } catch {}
  function place(){
    if(root.hidden)return;
    fit();
    if(!pos)return;
    const x=5+Math.max(0,innerWidth-root.offsetWidth-10)*pos.x;
    const y=5+Math.max(0,innerHeight-root.offsetHeight-10)*pos.y;
    Object.assign(root.style,{left:Math.round(x)+"px",top:Math.round(y)+"px",right:"auto",bottom:"auto",margin:"0"});
  }
  function setFold(value){
    root.classList.toggle("folded",value);
    fold.textContent=value?"□":"–";
    fold.title=value?(vi?"Mở rộng":"Expand"):(vi?"Thu gọn":"Collapse");
    fold.setAttribute("aria-label",fold.title);
    fold.setAttribute("aria-expanded",String(!value));
    place();
  }
  function lang(isVi){
    vi=isVi;
    grip.title=vi?"Kéo góc để đổi kích thước · Có thể dùng phím mũi tên":"Drag to resize or use arrow keys";
    grip.setAttribute("aria-label",grip.title);
    peek.title=vi?"Giữ để ẩn bảng và xem hiệu ứng":"Hold to preview without controls";
    peek.setAttribute("aria-label",peek.title);
    handle.title=vi?"Kéo để di chuyển · Nhấp đúp để đặt lại":"Drag to move · Double-click to reset";
    setFold(root.classList.contains("folded"));
  }
  function finish(e){
    if(!drag||e.pointerId!==drag.id)return;
    drag=null;root.classList.remove("moving");
    if(pos)try{localStorage.setItem(key,JSON.stringify(pos))}catch{}
  }
  handle.addEventListener("pointerdown",e=>{
    if(e.button!==0 || !e.isPrimary || e.target.closest("button"))return;
    const bounds=root.getBoundingClientRect();
    drag={id:e.pointerId,x:e.clientX-bounds.left,y:e.clientY-bounds.top};
    handle.setPointerCapture(e.pointerId);root.classList.add("moving");e.preventDefault();
  });
  handle.addEventListener("pointermove",e=>{
    if(!drag||drag.id!==e.pointerId)return;
    const f=(v,space)=>Math.min(1,Math.max(0,(v-5)/Math.max(1,space-10)));
    pos={x:f(e.clientX-drag.x,innerWidth-root.offsetWidth),y:f(e.clientY-drag.y,innerHeight-root.offsetHeight)};
    place();
  });
  for(const event of ["pointerup","pointercancel","lostpointercapture"])handle.addEventListener(event,finish);
  handle.addEventListener("dblclick",e=>{
    if(e.target.closest("button"))return;
    pos=null;size=null;fit();try{localStorage.removeItem(key);localStorage.removeItem(sizeKey)}catch{}
    for(const prop of ["left","top","right","bottom","margin"])root.style.removeProperty(prop);
  });
  fold.onclick=()=>setFold(!root.classList.contains("folded"));
  function reveal(){root.classList.remove("peeking","adjusting")}
  peek.addEventListener("pointerdown",e=>{
    if(!e.isPrimary||e.button!==0)return;
    peek.setPointerCapture(e.pointerId);root.classList.add("peeking");
  });
  peek.addEventListener("lostpointercapture",reveal);
  peek.addEventListener("keydown",e=>{
    if(e.key===" "||e.key==="Enter"){e.preventDefault();root.classList.add("peeking")}
  });
  peek.addEventListener("keyup",reveal);
  peek.addEventListener("blur",reveal);
  // Fade only while a range control is being dragged so the effect remains visible.
  root.addEventListener("pointerdown",e=>{
    if(e.target.matches('input[type="range"]'))root.classList.add("adjusting");
  });
  for(const event of ["pointerup","pointercancel","blur"])window.addEventListener(event,reveal);
  window.addEventListener("resize",place);
  new ResizeObserver(place).observe(root);
  return {lang,place,expand:()=>{reveal();setFold(false)}};
};
