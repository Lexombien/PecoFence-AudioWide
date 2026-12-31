/* Keep frame and inset artwork independent. Images are decoded only for the selected effect. */
window.createInsetPhotos = function(api,notify) {
  "use strict";
  const el=id=>document.getElementById(id);
  const supported=id=>Object.hasOwn(window.audioInsetLabels,id);
  const items=window.audioStyles.filter(([id])=>supported(id));
  const key="aw_inset_22", defaults={zoom:100,dx:0,dy:0,alpha:100,showText:false,pulse:false,bounce:12,motion:"beat"};
  const configs=Object.create(null);
  let saved={};try{saved=JSON.parse(localStorage.getItem(key)||"{}")||{}}catch{}
  for(const [id] of items){
    const o=configs[id]={...defaults},s=saved[id];
    if(!s)continue;
    for(const [k,lo,hi] of [["zoom",100,350],["dx",-100,100],["dy",-100,100],["alpha",0,100],["bounce",1,40]])
      if(Number.isFinite(s[k]))o[k]=Math.max(lo,Math.min(hi,s[k]));
    if(["beat","spectrum","level"].includes(s.motion))o.motion=s.motion;
    o.showText=s.showText===true;o.pulse=s.pulse===true;
  }
  let beat=0;
  function setBeat(value){beat=typeof value==="number"?value:value[configs[mode]?.motion||"beat"]}
  let vi=true,mode="",image=null,generation=0,pending=null,dbPromise,inside=false;
  const tr=(a,b)=>vi?a:b;
  function persist(){try{localStorage.setItem(key,JSON.stringify(configs))}catch{notify(tr("Không lưu được vị trí ảnh.","Could not save image position."))}}
  function database(){
    if(!dbPromise)dbPromise=new Promise(resolve=>{
      try{
        const req=indexedDB.open("AudioWideArtwork",1);
        req.onupgradeneeded=()=>req.result.createObjectStore("photos");
        req.onsuccess=()=>resolve(req.result);
        req.onblocked=req.onerror=()=>resolve(null);
      }catch{resolve(null)}
    });
    return dbPromise;
  }
  async function storage(id,action,value){
    const db=await database();
    if(!db){
      const k=key+"_"+id;
      if(action==="get")return localStorage.getItem(k);
      if(action==="delete")localStorage.removeItem(k);else localStorage.setItem(k,value);
      return;
    }
    return new Promise((resolve,reject)=>{
      const tx=db.transaction("photos",action==="get"?"readonly":"readwrite"),store=tx.objectStore("photos");
      const r=action==="put"?store.put(value,id):store[action](id);
      tx.oncomplete=()=>resolve(r.result);
      tx.onabort=tx.onerror=()=>reject(tx.error);
    });
  }
  async function decode(url){
    const i=new Image();i.src=url;await i.decode();return i;
  }
  function show(){
    const id=mode,ok=supported(id);
    el("frame-tab").classList.toggle("chosen",!inside);el("inset-tab").classList.toggle("chosen",inside);
    el("frame-editor").hidden=inside;el("inset-editor").hidden=!inside;
    el("inset-type").value=ok?id:"";
    el("inset-picker").hidden=!ok;
    el("inset-msg").hidden=ok;
    el("inset-use").disabled=!el("picture").getAttribute("src");
    el("inset-remove").disabled=!image;
    el("inset-edits").hidden=!image;
    el("inset-text-row").hidden=el("inset-reset").hidden=!image;
    if(!ok)return;
    const o=configs[id];
    el("inset-showText").checked=o.showText;
    el("inset-pulse").checked=o.pulse;
    el("image-motion").value=o.motion;el("image-motion-row").hidden=!o.pulse;
    el("pulse-amount").hidden=!o.pulse;
    for(const k of ["zoom","dx","dy","alpha","bounce"]){
      el("inset-"+k).value=o[k];el("inset-value-"+k).value=o[k]+"%";
    }
    const thumb=el("inset-thumb");
    if(image){if(thumb.src!==image.src)thumb.src=image.src}else thumb.removeAttribute("src");
    thumb.hidden=!image;
  }
  async function load(id){
    const token=++generation;
    image=null;pending=null;show();
    if(!supported(id))return;
    try{
      const url=await storage(id,"get");if(!url||token!==generation)return;
      const img=await decode(url);if(token!==generation)return;
      image=img;show();
    }catch{if(token===generation)notify(tr("Không đọc được ảnh đã lưu.","Saved image unavailable."))}
  }
  async function upload(input){
    if(!input||!supported(mode))return;
    const id=mode,token=++generation;
    try{
      let src;
      if(typeof input==="string")src=await decode(input);
      else{
        if(!/^image\/(png|jpeg|webp|avif)$/.test(input.type)||input.size>32*1024*1024)throw Error();
        src=await createImageBitmap(input);
      }
      if(token!==generation){src.close?.();return}
      const canvas=document.createElement("canvas");
      const scale=Math.min(1,1440/Math.max(src.width,src.height));
      canvas.width=Math.max(1,Math.round(src.width*scale));canvas.height=Math.max(1,Math.round(src.height*scale));
      canvas.getContext("2d").drawImage(src,0,0,canvas.width,canvas.height);src.close?.();
      const url=canvas.toDataURL("image/webp",.91),img=await decode(url);
      if(token!==generation)return;
      await storage(id,"put",url);if(token!==generation)return;
      Object.assign(configs[id],{zoom:100,dx:0,dy:0,alpha:100});image=img;persist();show();
      notify(tr("Đã lưu ảnh riêng cho hiệu ứng.","Image saved for this effect."));
    }catch{if(token===generation)notify(tr("Không lưu được ảnh. Thử JPG, PNG hoặc WebP dưới 32 MB.","Cannot save image. Try a JPG, PNG or WebP under 32 MB."))}
  }
  const strings={
    "frame-tab":["Cả khung","Widget"],"inset-tab":["Trong hình","Inside shape"],"inset-select":["Chọn ảnh","Choose image"],
    "inset-use":["Dùng ảnh nền","Use background"],"inset-remove":["Bỏ ảnh","Remove"],"inset-reset":["Căn giữa ảnh","Recenter image"],
    "inset-pulse-label":["Ảnh nảy theo nhạc","Pulse image to music"],"lbl-bounce":["Độ nảy","Pulse depth"],
    "inset-text-label":["Hiện chữ trên ảnh","Show text over image"],
    "inset-msg":["Chọn hiệu ứng hình tròn, tam giác hoặc lục giác để xem và đặt ảnh.","Choose a circular, triangular or hexagonal style to set its image."],
    "lbl-zoom":["Thu phóng","Zoom"],"lbl-dx":["Ngang","Horizontal"],"lbl-dy":["Dọc","Vertical"],"lbl-alpha":["Độ đậm","Opacity"]
  };
  function sync(isVi,id){
    if(vi!==isVi||!mode){
      vi=isVi;for(const [k,v] of Object.entries(strings))el(k).textContent=tr(...v);
      el("image-motion-label").textContent=tr("Nguồn nhịp ảnh","Image response");
      el("image-motion").replaceChildren(new Option("Bass","beat"),new Option(tr("Toàn phổ","Full spectrum"),"spectrum"),new Option(tr("Âm lượng","Level"),"level"));
      const tip=tr("Chọn hiệu ứng để đặt ảnh…","Choose an effect…");
      const blank=new Option(tip,"");blank.disabled=true;
      el("inset-type").setAttribute("aria-label",tip);
      el("inset-type").replaceChildren(blank,...items.map(([key,v,e])=>new Option(tr(v,e),key)));
      show();
    }
    if(id!==mode){mode=id;load(id)}
  }
  function init(){
    el("frame-tab").onclick=()=>{inside=false;show()};
    el("inset-tab").onclick=()=>{inside=true;show()};
    el("inset-type").onchange=e=>{if(supported(e.target.value))api.select(e.target.value)};
    el("inset-select").onclick=()=>el("inset-file").click();
    el("inset-file").onchange=e=>{const f=e.target.files[0];e.target.value="";upload(f)};
    el("inset-use").onclick=()=>upload(el("picture").getAttribute("src"));
    el("inset-remove").onclick=async()=>{
      const token=++generation;
      try{await storage(mode,"delete");if(token===generation){image=null;show()}}
      catch{notify(tr("Không xóa được ảnh.","Could not remove image."))}
    };
    el("inset-reset").onclick=()=>{Object.assign(configs[mode],{zoom:100,dx:0,dy:0});show();persist()};
    el("image-motion").onchange=e=>{configs[mode].motion=e.target.value;persist()};
    el("inset-pulse").onchange=e=>{
      el("image-motion-row").hidden=!e.target.checked;
      configs[mode].pulse=e.target.checked;
      el("pulse-amount").hidden=!e.target.checked;
      persist();
    };
    el("inset-showText").onchange=e=>{configs[mode].showText=e.target.checked;persist()};
    for(const k of ["zoom","dx","dy","alpha","bounce"]){
      const input=el("inset-"+k);
      input.oninput=()=>{configs[mode][k]=input.valueAsNumber;el("inset-value-"+k).value=input.value+"%"};
      input.onchange=persist;
    }
  }
  function revealTitle(id){
    if(!supported(id)||configs[id].showText)return;
    configs[id].showText=true;
    if(mode===id)el("inset-showText").checked=true;
    persist();
  }
  function active(id){return !!image && id===mode}
  // Clip in widget coordinates. The image stays upright while the polygon rotates.
  function draw(c,x,y,r,mask,behind){
    const o=configs[mode];
    const s=Math.max(2*r/image.width,2*r/image.height)*o.zoom/100;
    const w=image.width*s,h=image.height*s;
    const px=x-w/2+(w/2-r)*o.dx/100,py=y-h/2+(h/2-r)*o.dy/100;
    c.save();if(mask)c.clip(mask);else c.clip();
    c.globalCompositeOperation=behind?"destination-over":"source-over";c.globalAlpha=o.alpha/100;
    // Zoom about the current crop center, not the source image center. The clip,
    // text and frame never scale with the extra zoom, even at maximum pan.
    const k=o.pulse?1+beat*o.bounce/100:1;
    c.shadowBlur=0;c.imageSmoothingEnabled=true;
    c.drawImage(image,x+(px-x)*k,y+(py-y)*k,w*k,h*k);c.restore();
  }
  function direct(c,id,x,y,r){
    if(!active(id))return false;
    draw(c,x,y,r,null,false);return true;
  }
  // For the other styles wait until after the color pass so the artwork keeps its colors.
  function queue(id,x,y,r,sides=0,angle=0,outline=null){
    if(!active(id))return false;
    const mask=new Path2D();
    if(outline||sides){
      const n=outline?224:sides;
      for(let i=0;i<n;i++){
        const a=angle+i*2*Math.PI/n;
        const [px,py]=outline?outline(i/n):[x+r*Math.cos(a),y+r*Math.sin(a)];
        if(i)mask.lineTo(px,py);else mask.moveTo(px,py);
      }
      mask.closePath();
    }else mask.arc(x,y,r,0,Math.PI*2);
    pending={x,y,r,mask};return true;
  }
  function finish(c){
    if(pending&&image){const {x,y,r,mask}=pending;draw(c,x,y,r,mask,true)}
    pending=null;
  }
  return {init,sync,show,queue,finish,direct,active,setBeat,revealTitle,hideText:id=>active(id)&&!configs[id].showText};
};
