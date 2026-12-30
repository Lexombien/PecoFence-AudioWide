/* Shared by the spectrum, each title and each particle layer. Positions are percentages. */
window.AWColors=(()=>{
  "use strict";
  const modes=[
    ["match","Theo hiệu ứng","Match effect"],["solid","Một màu","Solid"],
    ["linear","Chuyển ngang","Horizontal"],["vertical","Chuyển dọc","Vertical"],
    ["diagonal","Chuyển chéo","Diagonal"],["radial","Tỏa tròn","Radial"],
    ["spin","Xoay màu","Rotating"],["rainbow","Cầu vồng","Rainbow"]
  ];
  const presets=[
    ["#ffffff"],["#5af7ff","#9473ff","#ff69ad"],["#ffe596","#ff8055","#e83e82"],
    ["#caff67","#27f9b2","#43b6ff"],["#9ab4ff","#fbf5ff","#cba0ff"],["#ff5479","#ffd4ab","#fff2ec"],
    ["#00c2ff","#efffff","#00dfff"],["#df9a37","#fff6ba","#df9a37"]
  ];
  const even=colors=>colors.map((color,i)=>[Math.round(100*i/(colors.length-1)),color]);
  const rainbow=even(["#ff5770","#ffcb65","#9df45c","#37ebde","#638bff","#d583ff","#ff5770"]);
  const hex=v=>typeof v==="string" && /^#[0-9a-f]{6}$/i.test(v);
  const valid=s=>Array.isArray(s)&&s.length>=2&&s.length<=16&&s.every((v,i)=>
    Array.isArray(v)&&Number.isInteger(v[0])&&v[0]>=0&&v[0]<=100&&hex(v[1])&&(!i||v[0]>s[i-1][0]));
  const copy=s=>s.map(([p,c])=>[p,c]);
  function read(v,kind){
    const allowed=modes.slice(kind==="text"?0:kind==="air"?2:1);
    const paint=allowed.some(m=>m[0]===v?.paint)?v.paint:allowed[0][0];
    const tone1=hex(v?.tone1)?v.tone1:"#ffffff";
    const old=[tone1,v?.tone2,v?.tone3];
    const custom=even(old.every(hex)?old:presets[1]);
    const stops=valid(v?.stops)?copy(v.stops):paint==="rainbow"?copy(rainbow):custom;
    const alternate=valid(v?.alternate)?copy(v.alternate):paint==="rainbow"?custom:undefined;
    return {paint,tone1,stops,alternate};
  }
  const css=s=>"linear-gradient(90deg,"+s.map(([p,c])=>c+" "+p+"%").join(",")+")";
  function points(o){
    const s=o.stops||even([o.tone1,o.tone2,o.tone3]);
    if(o.paint!=="spin"||s.at(-1)[1]===s[0][1])return s;
    // Close the color wheel smoothly without changing the editable handles.
    return [...s.map(([p,c])=>[p*.9,c]),[100,s[0][1]]];
  }
  function cssBrush(o){
    const prefix={vertical:"linear-gradient(180deg,",diagonal:"linear-gradient(135deg,",
      radial:"radial-gradient(ellipse farthest-corner,",spin:"conic-gradient(from var(--track-turn),"};
    return (prefix[o.paint]||"linear-gradient(90deg,")+points(o).map(([p,c])=>c+" "+p+"%").join(",")+")";
  }
  function brush(c,o,x,y,w,h,phase){
    if(o.paint==="solid")return o.tone1;
    let g;
    if(o.paint==="radial")g=c.createRadialGradient(x+w/2,y+h/2,0,x+w/2,y+h/2,Math.hypot(w,h)/2);
    else if(o.paint==="spin")g=c.createConicGradient(phase*.35,x+w/2,y+h/2);
    else g=c.createLinearGradient(x,y,x+(o.paint==="vertical"?0:w),y+(["vertical","diagonal"].includes(o.paint)?h:0));
    for(const [p,color] of points(o))g.addColorStop(p/100,color);
    return g;
  }
  function sample(s,p){
    const i=s.findIndex(v=>v[0]>=p);
    if(i<=0)return s[i<0?s.length-1:0][1];
    const [a,l]=s[i-1],[b,r]=s[i],f=(p-a)/(b-a);
    let v="#";
    for(const k of [1,3,5]){
      const u=parseInt(l.slice(k,k+2),16),t=parseInt(r.slice(k,k+2),16);
      v+=Math.round(u+(t-u)*f).toString(16).padStart(2,"0");
    }
    return v;
  }
  // Quantize only sprite tints. Avoid creating a new texture for every moving particle.
  const tables=new WeakMap();
  function table(o){
    const key=o.stops;
    if(!key)return [o.tone1,o.tone2,o.tone3];
    let item=tables.get(key);
    if(!item||item.paint!==o.paint){
      const s=points(o);
      item={paint:o.paint,colors:Array.from({length:65},(_,i)=>sample(s,100*i/64))};
      tables.set(key,item);
    }
    return item.colors;
  }
  function at(colors,mode,x,y,w,h,phase){
    let t=x/w;
    if(mode==="vertical")t=y/h;
    if(mode==="diagonal")t=(x*w+y*h)/(w*w+h*h);
    if(mode==="radial")t=Math.hypot(x-w/2,y-h/2)*2/Math.hypot(w,h);
    if(mode==="spin"){t=(Math.atan2(y-h/2,x-w/2)-phase*.35)/(Math.PI*2);t-=Math.floor(t)}
    return colors[Math.round(Math.max(0,Math.min(1,t))*(colors.length-1))];
  }

  const key="aw_saved_gradients_26",editors=[];
  let library=[];
  try{
    const items=JSON.parse(localStorage.getItem(key));
    if(Array.isArray(items))library=items.filter(v=>valid(v?.stops)).map(v=>read(v,"air"));
  }catch{}
  function editor(root,kind,change,tell){
    let o,vi=true,selected=0,drag=null;
    const tr=(a,b)=>vi?a:b;
    const node=(tag,cls,parent=root)=>{
      const e=document.createElement(tag);e.className=cls;parent.append(e);return e;
    };
    const btn=(cls,parent,fn)=>{
      const b=node("button",cls,parent);b.type="button";b.onclick=fn;return b;
    };
    const caption=(e,s)=>{e.title=s;e.setAttribute("aria-label",s)};
    const row=node("div","ink-row"),name=node("label","ink-name",row);
    const mode=node("select","ink-mode",row);mode.id=kind==="effect"?"paint":kind+"-gradient-mode";name.htmlFor=mode.id;
    const pick=node("input","ink-color",row);pick.type="color";pick.id=kind==="effect"?"tone1":kind+"-ink-color";
    const edit=node("div","ink-edit"),rail=node("div","ink-rail",edit);
    const tools=node("div","ink-tools",edit),count=node("span","ink-count",tools);
    const pos=node("input","ink-position",tools);Object.assign(pos,{type:"number",step:1,min:0,max:100});
    node("span","",tools).textContent="%";
    const code=node("input","ink-hex",tools);
    Object.assign(code,{type:"text",maxLength:7,spellcheck:false,autocomplete:"off"});
    code.onfocus=()=>code.select();
    code.onchange=()=>{
      const value=code.value.trim().replace(/^#?/,"#");
      if(hex(value)){pick.value=value;pick.oninput()}else code.value=pick.value;
    };
    code.onkeydown=e=>{if(e.key==="Enter")code.blur()};
    const add=btn("ink-add",tools,()=>addStop()),remove=btn("ink-remove",tools,removeStop);
    const choices=node("div","ink-presets");if(kind==="effect")choices.id="swatches";
    const store=node("div","ink-store"),saved=node("div","ink-saved",store);
    const save=btn("ink-save",store,()=>{
      const v=read(o,"air");
      if(!library.some(k=>k.paint===v.paint&&JSON.stringify(k.stops)===JSON.stringify(v.stops)))persist([...library,v]);
      else tell(tr("Dải màu này đã được lưu.","Gradient already saved."));
    });
    function persist(items){
      try{localStorage.setItem(key,JSON.stringify(items))}
      catch{tell(tr("Không đủ chỗ để lưu dải màu.","Not enough space to save the gradient."));return}
      library=items;editors.forEach(update=>update());
    }
    function isGradient(){return !["solid","match"].includes(o.paint)}
    function apply(paint,s){
      // Trying Rainbow and returning to a direction must not destroy either palette.
      if((paint==="rainbow")!==(o.paint==="rainbow")){
        const previous=o.stops;
        o.stops=o.alternate||copy(rainbow);
        o.alternate=previous;
      }
      if(s)o.stops=copy(s);
      o.paint=paint;selected=0;refresh();change();
    }
    function refreshLibrary(){
      if(!o)return;
      saved.replaceChildren();
      library.forEach((v,i)=>{
        const chip=node("div","ink-chip",saved);
        const use=btn("ink-use",chip,()=>apply(v.paint,v.stops));
        use.style.background=css(v.stops);caption(use,tr("Dùng dải ","Apply gradient ")+(i+1));
        const del=btn("ink-delete",chip,()=>persist(library.filter(k=>k!==v)));
        del.textContent="×";caption(del,tr("Xóa dải đã lưu ","Delete saved gradient ")+(i+1));
      });
      store.hidden=save.hidden&&!library.length;
    }
    editors.push(refreshLibrary);
    for(const colors of presets){
      if(kind==="air"&&colors.length===1)continue;
      const b=btn("ink-preset",choices,()=>{
        if(colors.length===1){o.tone1=colors[0];apply("solid")}
        else apply(isGradient()?o.paint:"linear",even(colors));
      });
      b.style.background=colors.length===1?colors[0]:css(even(colors));caption(b,colors.join(" · "));
    }
    function limits(){
      return [(o.stops[selected-1]?.[0]??-1)+1,(o.stops[selected+1]?.[0]??101)-1];
    }
    function updateRail(){
      const s=o.stops,point=s[selected];
      rail.style.background=css(s);
      for(let i=0;i<s.length;i++){
        const b=rail.children[i], [p,color]=s[i];
        b.style.left=p+"%";b.style.backgroundColor=color;
        b.setAttribute("aria-pressed",String(i===selected));
        caption(b,tr("Mốc ","Stop ")+(i+1)+" · "+p+"% · "+color);
      }
      count.textContent=tr("Mốc ","Stop ")+(selected+1)+"/"+s.length;
      pick.value=code.value=point[1];pos.value=point[0];[pos.min,pos.max]=limits();
      remove.disabled=s.length<=2;add.disabled=s.length>=16;
    }
    function refresh(){
      mode.value=o.paint;pick.hidden=o.paint==="match";
      edit.hidden=save.hidden=!isGradient();
      if(o.paint==="solid")pick.value=o.tone1;
      if(isGradient()){
        rail.replaceChildren();
        o.stops.forEach((_,i)=>{
          const b=btn("ink-marker",rail,()=>{selected=i;updateRail()});
          b.ondblclick=()=>pick.click();
          b.onkeydown=e=>{
            if(["ArrowLeft","ArrowRight"].includes(e.key)){
              e.preventDefault();selected=i;move(o.stops[i][0]+(e.key==="ArrowLeft"?-1:1)*(e.shiftKey?5:1));
            }else if(e.key==="Delete"){e.preventDefault();selected=i;removeStop()}
          };
        });
        updateRail();
      }
      refreshLibrary();
    }
    function commit(){tables.delete(o.stops);change()}
    function move(p){
      const [lo,hi]=limits();o.stops[selected][0]=Math.min(hi,Math.max(lo,Math.round(p)));
      updateRail();commit();
    }
    function addStop(p){
      const s=o.stops;if(s.length>=16)return;
      if(p==null){
        const gaps=[0,...s.map(a=>a[0]),100];
        let max=-1;
        for(let i=1;i<gaps.length;i++){
          const n=gaps[i]-gaps[i-1];if(n>max){max=n;p=gaps[i-1]+Math.round(n/2)}
        }
      }
      const found=s.findIndex(a=>a[0]===p);
      if(found!==-1){selected=found;updateRail();return}
      const next=[p,sample(s,p)];
      s.push(next);s.sort((a,b)=>a[0]-b[0]);selected=s.indexOf(next);refresh();commit();
    }
    function removeStop(){
      if(o.stops.length<=2)return;
      o.stops.splice(selected,1);selected=Math.min(selected,o.stops.length-1);refresh();commit();
    }
    function percent(e){
      const r=rail.getBoundingClientRect();
      return Math.min(100,Math.max(0,Math.round(100*(e.clientX-r.left)/r.width)));
    }
    rail.onpointerdown=e=>{
      if(!e.isPrimary||e.button!==0)return;
      const i=[...rail.children].indexOf(e.target);
      if(i<0){addStop(percent(e));return}
      selected=i;updateRail();e.target.setPointerCapture(e.pointerId);
      drag={id:e.pointerId,delta:o.stops[i][0]-percent(e)};
    };
    rail.onpointermove=e=>{if(drag?.id===e.pointerId)move(percent(e)+drag.delta)};
    rail.onlostpointercapture=()=>{drag=null};
    pos.onchange=()=>Number.isFinite(pos.valueAsNumber)?move(pos.valueAsNumber):updateRail();
    pos.onkeydown=e=>{if(e.key==="Enter")pos.blur()};
    pick.oninput=()=>{
      if(o.paint==="solid")o.tone1=pick.value;
      else {o.stops[selected][1]=pick.value;updateRail()}
      commit();
    };
    mode.onchange=()=>apply(mode.value);
    return (value,isVi)=>{
      if(value!==o)selected=0;
      o=value;vi=isVi;
      name.textContent=kind==="effect"?tr("Màu hiệu ứng","Effect color"):(kind==="text"||kind==="track")?tr("Màu chữ","Text color"):tr("Hướng màu","Direction");
      mode.replaceChildren(...modes.slice(kind==="text"?0:kind==="air"?2:1).map(v=>new Option(v[vi?1:2],v[0])));
      caption(pick,tr("Đổi màu đang chọn","Edit selected color"));
      caption(code,tr("Mã màu HEX","HEX color"));
      caption(pos,tr("Vị trí mốc (%)","Stop position (%)"));
      caption(rail,tr("Bấm để thêm mốc, kéo để di chuyển","Click to add a stop, drag to move"));
      add.textContent=tr("+ Mốc","+ Stop");remove.textContent=tr("Xóa","Remove");
      save.textContent=tr("+ Lưu dải","+ Save gradient");
      refresh();
    };
  }
  return {read,brush,table,at,editor,cssBrush};
})();
