/* Decorative particle layers. Each layer runs from the widget's own frame clock.
   Paint the sprite artwork once, then animate depth, drift and orientation. */
window.createAir = function () {
  "use strict";
  const {sin,cos,PI,min,max,sqrt,abs} = Math, tau = 2*PI;
  // id, Vietnamese, English, count, typical sprite size, seconds per crossing, natural colors
  const types = [
    ["burst","Hạt tỏa tròn","Radial dust",56,10,2.4,["#defaff","#ffffff","#a6e4ff"]],
    ["sakura","Hoa anh đào","Cherry blossoms",32,23,9,["#ff94b2","#ffd8e0","#fba4ce"]],
    ["butterfly","Bướm lượn","Butterflies",13,32,12,["#ac94ff","#60d2ff","#ffa3ce"]],
    ["snow","Tuyết rơi","Snowflakes",44,16,11,["#d7efff","#ffffff","#addefa"]],
    ["maple","Lá phong","Maple leaves",22,24,8,["#fb703c","#ffc14a","#de3f33"]],
    ["feather","Lông vũ","Feathers",16,33,13,["#eadeff","#fef6ff","#c8eaff"]],
    ["seed","Bồ công anh","Dandelion seeds",26,25,15,["#fff2cc","#fffffa","#dbfbff"]],
    ["firefly","Đom đóm","Fireflies",42,23,13,["#d2ff68","#ffec77","#9bffb4"]],
    ["ember","Tàn lửa","Embers",57,18,4.5,["#ff7032","#ffb33e","#ffe296"]],
    ["twinkle","Sao lấp lánh","Twinkling stars",38,19,18,["#fff6cf","#fffaff","#bfe6ff"]],
    ["comet","Sao băng","Shooting stars",13,67,2.1,["#bde9ff","#fff5fc","#c8afff"]],
    ["rain","Mưa xiên","Slanting rain",90,33,1.25,["#99d8ff","#cbaeff","#d3ebff"]],
    ["bubble","Bong bóng","Soap bubbles",20,33,10,["#84eaff","#ffa6d7","#b39bff"]],
    ["bokeh","Đốm sáng mờ","Bokeh",25,52,17,["#86c6ff","#ffc1ce","#bd9eff"]]
  ];
  const ink=window.AWColors;
  let gradientEditor;
  const byId=Object.fromEntries(types.map(item=>[item[0],item]));
  const key="audio_wide_air_21", $=id=>document.getElementById(id);
  const profiles=Object.create(null);
  const slots=[{clock:0,wingTime:0,cache:new Map()},{clock:0,wingTime:0,cache:new Map()}];
  let mode="", vi=true, index=0, pair, notify, lastPulse=0;
  const tr=(a,b)=>vi?a:b;
  const defaults=(type,on=false)=>({type,on,speed:1,count:byId[type][3],size:1,opacity:.85,
    screen:"frame",motion:"beat",strength:3.5,bassVersion:1,fade:.16,front:false,paint:type==="burst"?"match":"natural",color:"#ffaec7",ramp:ink.read(null,"air")});
  function parse(v,base){
    if(!v||!Object.hasOwn(byId,v.type))return base;
    const r=defaults(v.type);
    // A layer explicitly set to ignore audio must stay that way on upgrade.
    if(typeof v.screen==="string"&&v.screen.length<=100)r.screen=v.screen;
    r.motion=["beat","spectrum","level","steady"].includes(v.motion)?v.motion:v.reactive===false?"steady":"beat";
    for(const k of ["on","front"]) if(typeof v[k]==="boolean")r[k]=v[k];
    for(const [k,a,b] of [["speed",.1,3],["count",4,160],["size",.4,2.5],["opacity",.05,1],["strength",.1,6],["fade",0,.35]])
      if(Number.isFinite(v[k]))r[k]=max(a,min(b,v[k]));
    // Rescale old beat settings once, preserving their order and the base speed.
    if(!v.bassVersion && Number.isFinite(v.strength))
      r.strength=min(6,Math.round(r.strength*3.5*20)/20);
    if(["match","natural","custom","gradient"].includes(v.paint))r.paint=v.paint;
    r.ramp=ink.read(v.ramp,"air");
    if(/^#[0-9a-f]{6}$/i.test(v.color))r.color=v.color;
    return r;
  }
  let stored={};try{stored=JSON.parse(localStorage.getItem(key)||"{}")||{}}catch{}
  for(const [id] of window.audioStyles){
    profiles[id]=[parse(stored[id]?.[0],defaults("burst",id==="trapnation")),parse(stored[id]?.[1],defaults("sakura"))];
  }
  // The host supplies display IDs and manages one transparent surface per
  // selected output. No second audio capture or second media session.
  let monitors=[],ready=false,pending=false,wanted="",nextCheck=0,lastSend=-Infinity,lastConfig="",resend=0;
  const external=()=>pair?.map(a=>a.on?a.screen:"frame")||[];
  const available=a=>ready && a.screen!=="frame" && monitors.some(m=>a.screen==="all"||m.id===a.screen);
  function screenOptions(){
    if(!pair)return;
    const a=pair[index],select=$("air-screen");
    $("air-screen-label").textContent=tr("Phạm vi","Display");
    const choices=[new Option(tr("Trong khung","Inside frame"),"frame")];
    monitors.forEach((m,i)=>{
      const num=i+1;
      choices.push(new Option(tr("Màn hình ","Display ")+num+(m.primary?tr(" · Chính"," · Primary"):"")+" · "+m.width+" × "+m.height,m.id));
    });
    choices.push(new Option(tr("Tất cả màn hình","All displays"),"all"));
    if(!choices.some(o=>o.value===a.screen))choices.push(new Option(tr("Màn hình đã ngắt","Disconnected display"),a.screen));
    select.replaceChildren(...choices);select.value=a.screen;
    select.disabled=!window.pf?.particles?.screens;
    $("air-screen-info").textContent=select.disabled?tr("Cần PecoFence hỗ trợ hạt toàn màn hình.","Update PecoFence to enable desktop particles."):
      a.screen!=="frame"&&ready&&!available(a)?tr("Màn hình đã ngắt. Tạm hiện trong khung.","Display disconnected. Showing in frame."):
      tr("Chọn riêng cho mỗi lớp. Hạt ngoài khung không chặn chuột.","Set each layer independently. Desktop particles let clicks through.");
  }
  function reconnect(){wanted="";nextCheck=0;resend=0}
  function requestScreens(now){
    if(!window.pf?.particles?.screens||pending||!pair)return;
    const targets=external(),id=JSON.stringify(targets);
    if(id===wanted&&(now<nextCheck||(!targets.some(k=>k!=="frame")&&!panelOpen())))return;
    pending=true;wanted=id;nextCheck=now+3000;
    pf.particles.screens(targets).then(list=>{
      if(!Array.isArray(list))throw Error();
      const changed=!ready||JSON.stringify(list)!==JSON.stringify(monitors);
      monitors=list;ready=true;resend=0;
      if(changed)screenOptions();
    }).catch(()=>{ready=false;wanted=id;nextCheck=performance.now()+5000;screenOptions()})
      .finally(()=>pending=false);
  }
  function transmit(cfg,phase){
    const now=performance.now();
    requestScreens(now);
    if(!ready||now-lastSend<32||!pair.some(a=>a.on&&available(a)))return;
    lastSend=now;
    const {paint,tone1,tone2,tone3,stops,alternate}=cfg;
    const data={pair,colors:{paint,tone1,tone2,tone3,stops,alternate}};
    const sig=JSON.stringify(data);
    const frame={phase,signals};
    if(sig!==lastConfig||now>=resend){frame.config=data;resend=now+550;lastConfig=sig}
    window.chrome?.webview?.postMessage({call:"particles.frame",args:[frame]});
  }
  function save(){
    try{localStorage.setItem(key,JSON.stringify(profiles));return true}
    catch{notify(tr("Không lưu được hạt bay.","Cannot save particle settings."));return false}
  }

  // All drawing coordinates below use a 100-unit artboard centered at the origin.
  function sprite(type,color,variant){
    const img=document.createElement("canvas");img.width=img.height=112;
    const c=img.getContext("2d");c.translate(56,56);c.scale(1.12,1.12);
    c.lineCap=c.lineJoin="round";
    function path(d,fill,stroke,width=1){
      const p=new Path2D(d);
      if(fill){c.fillStyle=fill;c.fill(p)}
      if(stroke){c.strokeStyle=stroke;c.lineWidth=width;c.stroke(p)}
    }
    function disc(x,y,r,fill){c.beginPath();c.arc(x,y,r,0,tau);c.fillStyle=fill;c.fill()}
    function grad(g,colors){colors.forEach((v,i)=>g.addColorStop(i/(colors.length-1),v));return g}
    function linear(colors){return grad(c.createLinearGradient(-24,-29,22,29),colors)}
    function glow(x,y,r,a){const g=c.createRadialGradient(x,y,0,x,y,r);for(const [t,v] of a)g.addColorStop(t,v);disc(x,y,r,g)}
    const white="#ffffff";
    if(type==="sakura"){
      const petal="M0 3 C-10 0 -29 -24 -13 -38 Q-6 -44 0 -34 Q7 -45 14 -38 C29 -25 12 -2 0 3Z";
      const blossom=variant===0;
      if(!blossom){c.translate(0,36);c.scale(1.7,1.82)}
      for(let j=0;j<(blossom?5:1);j++){
        path(petal,grad(c.createLinearGradient(0,3,4,-43),[color,color+"ed","#fff9f6"]),color+"b0",.7);
        path("M0 0 Q-9 -12 -8 -23 M0 0 Q3 -13 2 -27 M0 0 Q9 -12 11 -20",null,"#fff7f79a",.85);
        if(blossom)c.rotate(tau/5);
      }
      if(blossom){
        disc(0,0,6,"#ef6287");
        for(let i=0;i<10;i++){c.rotate(tau/10);path("M0 0L0 -10",null,"#fff0ba",1.2);disc(0,-10,1.7,"#ffdb74")}
      }
    }else if(type==="butterfly"){
      for(let j=0;j<2;j++){
        c.save();if(j)c.scale(-1,1);
        path("M2 2 C6 -11 34 -41 44 -31 Q52 -13 28 3 C41 13 23 36 14 27 Q4 22 2 2Z",
          linear(["#ffffff",color,"#553087"]),"#211837",2.6);
        path("M2 0 Q25 -6 42 -27 M2 1L28 3 M2 1 Q20 9 19 25 M2 1L30 -27 M1 -5Q2 -16 10 -21",null,"#342042bf",1.3);
        for(let i=0;i<4;i++)disc(38-i*3,-23+i*5,1.6,"#ffffffda");
        disc(21,13,3,"#ffecc5");c.restore();
      }
      path("M0 -10Q-3 0 0 18Q4 4 0 -10","#201b34");
    }else if(type==="snow"){
      for(let i=0;i<6;i++){
        path("M0 0V-43 M-9 -31L0 -21L9 -31 M-6 -39L0 -32L6 -39 M-11 -15L0 -9L11 -15",null,color,3.1);
        c.rotate(PI/3);
      }
      disc(0,0,5,white);
    }else if(type==="maple"){
      path("M0 -46L9 -26L17 -31L14 -9L33 -26L32 -13L46 -14L39 0L46 3L22 18L26 26L3 22L1 44L-2 44L-2 22L-25 26L-21 17L-46 3L-38 0L-46 -14L-32 -13L-33 -26L-14 -9L-17 -31L-9 -26Z",linear(["#ffe18b",color,color+"cb"]));
      path("M0 26V-40 M0 12L-34 -8 M0 13L34 -8 M0 4L-14 -19 M0 4L14 -19",null,"#7a251c7a",1.4);
    }else if(type==="feather"){
      path("M-17 32 Q-40 -10 24 -46 Q32 -29 20 -15L14 -13L19 -13Q17 -2 5 5L12 3Q4 23 -17 32",linear([white,color,color+"7a"]));
      path("M-23 46Q-13 3 23 -43",null,white,2);
      for(let i=0;i<10;i++){c.save();c.translate(-15+i*3,24-i*6);path("M0 0L-4 -12 M0 0L9 -6",null,"#ffffff94",.9);c.restore()}
    }else if(type==="seed"){
      for(let i=0;i<20;i++){
        const a=(i-9.5)*.155; c.beginPath();c.moveTo(0,-8);c.lineTo(sin(a)*31,-8-cos(a)*29);c.lineWidth=1;c.strokeStyle=color;c.stroke();
        disc(sin(a)*31,-8-cos(a)*29,1.5,color);
      }
      path("M0 -8Q-4 13 8 33",null,color,1.7);path("M8 28L12 43",null,"#e3b570",3.5);
    }else if(type==="bubble"){
      glow(0,0,43,[[0,color+"04"],[.7,color+"11"],[.91,color+"3c"],[.975,color+"cc"],[1,white+"99"]]);
      path("M-34 -13Q-26 -34 -7 -35 M22 31Q34 23 35 12",null,"#ffffffcf",3.4);
      path("M-30 24Q-8 48 20 32",null,"#ffc2e8cc",2);disc(-18,-23,4,white);
    }else if(type==="comet"||type==="rain"){
      const g=grad(c.createLinearGradient(0,-46,0,39),[color+"00",color+"63",color]);
      path("M0 -46L1.8 37L-1.8 37Z",g);
      if(type==="comet"){glow(0,36,13,[[0,white],[.23,color],[1,color+"00"]]);disc(0,36,2,white)}
    }else if(type==="bokeh"){
      glow(0,0,49,[[0,color+"62"],[.62,color+"55"],[.76,color+"80"],[1,color+"00"]]);
    }else{
      glow(0,0,49,[[0,white],[.1,color],[.24,color+"8f"],[.52,color+"30"],[1,color+"00"]]);
      if(type==="twinkle")path("M0 -48Q2 -4 33 0Q2 2 0 48Q-2 3 -33 0Q-2 -3 0 -48",white);
      if(type==="ember")path("M0 -29Q11 12 0 14Q-10 11 0 -29","#ffebaf");
      else disc(0,0,type==="burst"?14:7,white);
    }
    return img;
  }
  function texture(slot,type,color,variant){
    const k=type+color+variant;
    if(!slot.cache.has(k)){
      if(slot.cache.size>=132)slot.cache.clear();
      slot.cache.set(k,sprite(type,color,variant));
    }
    return slot.cache.get(k);
  }
  const fract=x=>x-Math.floor(x);
  // Repeatable seeds keep a particle's position stable as sliders move.
  function seeds(seed){
    const rnd=()=>{seed=(Math.imul(1664525,seed)+1013904223)>>>0;return seed/4294967296};
    return Array.from({length:160},()=>({x:rnd(),y:rnd(),depth:rnd(),spin:tau*rnd(),freq:.67+.66*rnd(),dir:rnd()<.5?-1:1}));
  }
  slots.forEach((s,i)=>s.items=seeds(57691+i*773));
  // The large FFT windows used to draw bass bars smear short kick transients.
  // Use the short spectrum already sent by AudioWide / Web Audio, independently
  // of the number of columns, visible frequency range and automatic gain.
  const powerTable=Float32Array.from({length:256},(_,v)=>v?10**((v-255)*74/2550):0);
  let input=null,background=0,recentPeak=.009,hold=0,cooldown=0,goal=0,boost=0;
  function feedBass(bins,sampleRate,fftSize){
    const step=sampleRate/fftSize;
    const lo=max(1,Math.round(32/step)),hi=min(bins.length-1,Math.round(155/step));
    let power=0;
    for(let i=lo;i<=hi;i++)power+=powerTable[bins[i]]||0;
    input=sqrt(power);
    return input>.0018;
  }
  // Positive changes across every displayed band. Unlike level, a sustained
  // chord settles back to base speed. Integrating velocity keeps paths continuous.
  let past=new Float32Array(0),swell=0;
  function spectrumPulse(raw,n,dt){
    if(past.length!==n){past=new Float32Array(n);swell=0}
    let flux=0,rise=0;
    for(let i=0;i<n;i++){
      const x=raw?max(0,raw[i]||0):0,d=max(0,x-past[i]);
      flux+=d*d;rise=max(rise,d);
      past[i]+= (x-past[i])*(1-Math.exp(-dt/(x>past[i]?42:105)));
    }
    const goal=min(1,4.2*sqrt(flux/max(1,n))+.85*rise);
    swell+=(goal-swell)*(1-Math.exp(-dt/(goal>swell?24:177)));
    return swell;
  }
  function dynamic(a){return a.motion==="beat"||a.motion==="spectrum"}
  function resetBass(){
    past.fill(0);swell=lastPulse=0;
    input=null;background=hold=cooldown=goal=boost=0;recentPeak=.009;
  }
  function trackBeat(raw,n,bassEnd,dt){
    // With a legacy grouped spectrum, only the first few bands are available.
    let level=0;
    if(raw){
      if(input!==null)level=input;
      else for(let i=0;i<min(n,bassEnd||Math.ceil(n*.18));i++)level=max(level,raw[i]*raw[i]);
    }
    cooldown=max(0,cooldown-dt);
    recentPeak=max(.006,level,recentPeak*Math.exp(-dt/1550));
    const excess=max(0,level-background*1.10-min(.0018,recentPeak*.04));
    // Raise the target as the hit grows, even if an early frame only saw its
    // leading edge. A sustained bass note converges to the reference instead
    // of repeatedly firing on every frame.
    const lift=min(1,excess/max(.006,recentPeak*.66));
    const intensity=lift*min(1,level/max(.009,recentPeak*.65));
    if(level>.0018 && intensity>.055){
      if(cooldown<=0){
        goal=intensity;hold=105;cooldown=175;
      }else if(hold>0 && intensity>goal){
        goal=intensity;hold=max(hold,80);
      }
    }
    background+=(level-background)*(1-Math.exp(-dt/(level>background?96:65)));
    // Accelerate along the existing path and coast to the exact base speed.
    const attack=min(hold,dt);
    boost+=(goal-boost)*(1-Math.exp(-attack/35));
    hold-=attack;
    boost*=Math.exp(-(dt-attack)/118);
    if(boost<.001)boost=0;
    return boost;
  }
  function paintLayer(c,w,h,opt,slot,cfg,pulse,preview,phase){
    const type=opt.type, def=byId[type],time=slot.clock, d=min(w,h);
    const scale=opt.size*(preview?.74:max(.74,min(2,d/365)));
    const ramp=opt.paint==="gradient"?opt.ramp:opt.paint==="match"?cfg:null;
    const lookup=ramp&&ramp.paint!=="solid"?ink.table(ramp):null;
    if(slot.lookup!==lookup||slot.type!==type){
      slot.cache.clear();slot.lookup=lookup;slot.type=type;
    }
    const solid=ramp?ramp.tone1:opt.color;
    const volume=opt.motion==="level"?pulse:0;
    const fadeWidth=d*opt.fade;
    const count=preview?min(17,Math.ceil(opt.count*.25)+3):opt.count;
    c.save();c.globalCompositeOperation=opt.front||preview?"source-over":"destination-over";
    for(let i=0;i<count;i++){
      const z=slot.items[i],depth=.48+.7*z.depth,angle=z.spin;
      const progress=z.y+time*z.freq*(.72+.46*z.depth)/def[5],q=fract(progress);
      const flutter=time*z.freq+angle,cycle=Math.floor(progress);
      const size=min(def[4]*scale*depth*(1+volume*.16),d*.48);
      let x=z.x*w,y=q*h,rot=0,sx=1,sy=1,alpha=.48+.52*z.depth;
      const wind=sin(time*.48+angle)*.045+sin(flutter*1.13)*.021;
      if(type==="burst"){
        const a=angle+cycle*2.39996,dx=cos(a),dy=sin(a);
        const end=min(w*.5/max(.0001,abs(dx)),h*.5/max(.0001,abs(dy)));
        const start=d*.18,r=start+(end-start)*q;
        x=w*.5+dx*r;y=h*.5+dy*r;alpha*=sin(q*PI)*(.68+.32*volume);
      }else if(type==="comet"||type==="rain"){
        rot=type==="comet"?.79:.17;
        const run=(h+size*2)*Math.tan(rot);
        x=fract(z.x+cycle*.381)*(w+run)-q*run;y=q*(h+size*2)-size;
        alpha*=min(1,q*12,(1-q)*8);if(type==="rain")alpha*=.7;
      }else if(type==="butterfly"||type==="seed"){
        x=(z.dir>0?q:1-q)*(w+size*2)-size;
        y=(.14+.72*z.x+.1*sin(flutter*1.37)+.036*cos(time*2.1+angle))*h;
        if(type==="butterfly"){
          sx=.16+.84*abs(sin((slot.wingTime*z.freq+angle)*8));rot=z.dir*.64+.4*sin(flutter*2.3);
          y+=sin(flutter*5.1)*d*.018;
        }else rot=z.dir*.53+.39*sin(flutter);
      }else if(type==="twinkle"||type==="firefly"||type==="bokeh"){
        x=(.5+(z.x-.5)*.96+wind)*w;
        y=(1-q)*(h+size*2)-size+sin(flutter*1.3)*d*.046;
        const light=.5+.5*sin(flutter*(type==="twinkle"?3.1:1.72));
        if(type==="twinkle"){sx=sy=.51+.61*light;rot=.45*sin(flutter*.6)}
        if(type==="firefly")x+=d*.07*cos(flutter*1.61);
        alpha*=type==="bokeh"?.75:.19+.81*light;
      }else{
        const rise=type==="bubble"||type==="ember",sway=type==="ember"?.43:1;
        x=(fract(z.x+.17*cycle)*1.14-.07+wind*sway+.094*(q-.5))*w;
        y=(rise?1-q:q)*(h+size*2)-size;
        if(type==="ember")rot=.36+.32*cos(flutter*2.8);
        else if(type==="bubble")rot=.15*sin(flutter);
        else if(type==="snow")rot=angle+time*.47*z.dir;
        else {
          rot=angle+.98*sin(flutter*1.3)+time*z.dir*(type==="feather"?.12:.5);
          sx=.17+.83*abs(cos(flutter*1.8));sy=.86+.14*sin(flutter);
        }
      }
      if(x < -size || x>w+size || y < -size || y>h+size)continue;
      if(fadeWidth>0){
        // Clear the entire rotated sprite, including extended wings, before clipping.
        // Use a stable bounding circle so flapping doesn't modulate the opacity.
        const radius=size*(type==="twinkle"?.8:.71)+1;
        const clearance=min(x,w-x,y,h-y)-radius;
        if(clearance<=0)continue;
        const f=min(1,clearance/min(fadeWidth,max(1,d*.5-radius)));
        alpha*=f*f*(3-2*f);
      }
      const variant=type==="sakura"&&i%5===0?0:1;
      const color=lookup?ink.at(lookup,ramp.paint,x,y,w,h,phase):
        opt.paint==="natural"?def[6][i%def[6].length]:solid;
      const img=texture(slot,type,color,variant);
      c.save();c.globalAlpha=min(1,alpha*opt.opacity*(1+.32*volume));c.translate(x,y);
      c.rotate(rot);c.scale(sx,sy);c.drawImage(img,-size*.5,-size*.5,size,size);c.restore();
    }
    c.restore();
  }
  const sliders=[["strength",.1,6,.05,"Tăng tốc","Boost"],["speed",.1,3,.1,"Tốc độ","Speed"],["fade",0,.35,.01,"Mờ mép","Edge fade"],["count",4,160,1,"Số hạt","Count"],["size",.4,2.5,.1,"Kích thước","Size"],["opacity",.05,1,.05,"Độ đậm","Opacity"]];
  const words={
    on:["Bật","On"],motion:["Chuyển động","Motion"],front:["Phía trước","In front"],
    all:["Áp dụng cho cả 40","Apply to all 40"],reset:["Đặt lại lớp","Reset layer"],
    hint:["Lưu riêng cho từng hiệu ứng","Saved per effect"],type:["Kiểu hạt","Particle type"],
    color:["Chọn màu","Pick color"],paint:["Màu hạt","Particle color"]
  };
  let preview, previewContext;
  function label(slider,value){
    return slider==="count"?String(value):["opacity","fade","strength"].includes(slider)?Math.round(value*100)+"%":value.toFixed(1)+"×";
  }
  function refresh(){
    const a=pair[index];
    for(let i=0;i<2;i++){
      const b=$("air-slot"+i);
      b.textContent=tr("Lớp ","Layer ")+(i+1);
      b.classList.toggle("lit",pair[i].on);
      b.classList.toggle("chosen",i===index);
      b.setAttribute("aria-pressed",String(i===index));
      b.title=byId[pair[i].type][vi?1:2];
    }
    for(const k of ["on","front"])$("air-"+k).checked=a[k];
    for(const k of ["type","paint","color","motion"])$("air-"+k).value=a[k];
    screenOptions();
    $("air-color").hidden=a.paint!=="custom";
    $("air-ink").hidden=a.paint!=="gradient";
    if(a.paint==="gradient")gradientEditor(a.ramp,vi);
    $("air-strength").closest("label").hidden=!dynamic(a);
    $("air-rate").hidden=!dynamic(a);
    $("air-now").textContent=tr("Tốc độ hiện tại","Current speed");
    $("air-label-speed").textContent=dynamic(a)?tr("Tốc độ nền","Base speed"):tr("Tốc độ","Speed");
    $("air-strength").title=tr("Mức tăng tối đa so với tốc độ nền khi có nhịp mạnh","Maximum speed increase on strong beats");
    for(const [k] of sliders){
      $("air-"+k).value=String(a[k]);$("air-val-"+k).value=label(k,a[k]);
    }
    preview.style.opacity=a.on?1:.43;
  }
  function sync(isVi,id){
    if(vi===isVi && mode===id)return;
    vi=isVi;mode=id;pair=profiles[id];index=0;
    const name=vi?1:2;
    $("air-motion").replaceChildren(new Option(tr("Tăng tốc theo bass","Bass acceleration"),"beat"),
      new Option(tr("Tăng tốc theo toàn phổ","Full-spectrum acceleration"),"spectrum"),new Option(tr("Theo âm lượng","Follow volume"),"level"),new Option(tr("Bay đều","Steady"),"steady"));
    $("air-type").replaceChildren(...types.map(row=>new Option(row[name],row[0])));
    $("air-paint").replaceChildren(new Option(tr("Màu gốc","Natural"),"natural"),
      new Option(tr("Theo phổ","Match effect"),"match"),new Option(tr("Một màu","Solid"),"custom"),new Option(tr("Chuyển màu","Gradient"),"gradient"));
    for(const node of $("air-panel").querySelectorAll("[data-air]"))node.textContent=tr(...words[node.dataset.air]);
    for(const k of ["type","paint","color","motion"])$("air-"+k).setAttribute("aria-label",tr(...words[k]));
    for(const [k,,,,vn,en] of sliders)$("air-label-"+k).textContent=tr(vn,en);
    refresh();
  }
  function init(tell){
    notify=tell;gradientEditor=ink.editor($("air-ink"),"air",save,tell);preview=$("air-preview");previewContext=preview.getContext("2d");
    for(let i=0;i<2;i++)$("air-slot"+i).onclick=()=>{index=i;refresh()};
    for(const k of ["on","front"])$("air-"+k).onchange=e=>{pair[index][k]=e.target.checked;refresh();save()};
    $("air-screen").onchange=e=>{
      const a=pair[index];a.screen=e.target.value;a.on=true;reconnect();refresh();save();
    };
    $("air-motion").onchange=e=>{pair[index].motion=e.target.value;refresh();save()};
    $("air-type").onchange=e=>{
      const a=pair[index];a.type=e.target.value;a.on=true;a.count=byId[a.type][3];
      if(a.paint!=="custom"&&a.paint!=="gradient")a.paint=a.type==="burst"?"match":"natural";
      refresh();save();
    };
    $("air-paint").onchange=e=>{
      pair[index].paint=e.target.value;refresh();save();
      if(e.target.value==="gradient")$("air-ink").scrollIntoView({block:"nearest"});
    };
    $("air-color").oninput=e=>{pair[index].color=e.target.value;save()};
    for(const [k,lo,hi,step] of sliders){
      const row=document.createElement("label");row.className="air-scale";
      const txt=document.createElement("span"), input=document.createElement("input"), val=document.createElement("output");
      txt.id="air-label-"+k;val.id="air-val-"+k;
      Object.assign(input,{type:"range",id:"air-"+k,min:lo,max:hi,step});
      input.setAttribute("aria-labelledby",txt.id);
      input.oninput=()=>{pair[index][k]=input.valueAsNumber;val.value=label(k,input.valueAsNumber)};
      input.onchange=save;
      row.append(txt,input,val);$("air-scales").append(row);
    }
    $("air-reset").onclick=()=>{pair[index]=index?defaults("sakura"):defaults("burst",mode==="trapnation");refresh();save()};
    $("air-all").onclick=()=>{
      for(const id in profiles)if(id!==mode)profiles[id]=pair.map(o=>({...o,ramp:ink.read(o.ramp,"air")}));
      if(save())notify(tr("Đã áp dụng hai lớp cho cả 40 hiệu ứng.","Both layers applied to all 40 styles."));
    };
  }
  function panelOpen(){return !$("studio").hidden&&!$("air-panel").hidden}
  function active(){return !!pair && (pair[0].on||pair[1].on||panelOpen())}

  // Compute once per frame, even with both particle layers off.
  const signals={beat:0,spectrum:0,level:0};
  function sample(raw,bands,n,dt,beat){
    signals.beat=beat;signals.spectrum=spectrumPulse(raw,n,dt);
    let peak=0,total=0;
    if(raw)for(let i=0;i<n;i++){peak=max(peak,bands[i]);total+=bands[i]}
    const energy=min(1,.55*peak+1.35*total/max(n,1));
    lastPulse+=(energy-lastPulse)*(1-Math.exp(-dt/(energy>lastPulse?45:215)));
    signals.level=lastPulse;
    return signals;
  }
  function draw(c,w,h,dt,bands,n,cfg,raw=bands,bassEnd=Math.ceil(n*.43),phase=0,acceleration=trackBeat(raw,n,bassEnd,dt)){
    if(!pair)return;
    transmit(cfg,phase);
    if(!active())return;
    const spectrum=signals.spectrum;
    const show=panelOpen();
    for(let i=0;i<2;i++){
      const a=pair[i],s=slots[i];
      if(!a.on && !(show&&i===index))continue;
      // Only advance time. Changing the rate never offsets a position or resets
      // a flight phase. A beat at 100% can add up to one base speed.
      const response=a.motion==="spectrum"?spectrum:acceleration;
      const extra=dynamic(a) ? response*a.strength :
        a.motion==="level" ? lastPulse*(a.type==="burst"?1.8:.45) : 0;
      const speed=a.speed*(1+extra);
      s.clock+=dt*.001*speed;
      // Keep wings readable even when a hit makes the flight several times faster.
      s.wingTime+=dt*.001*a.speed*(1+min(.32,extra*.12));
      if(show && i===index && dynamic(a)){
        const label=speed.toFixed(2)+"×";
        if($("air-readout").value!==label){
          $("air-readout").value=label;
          $("air-meter").style.transform="scaleX("+response.toFixed(3)+")";
        }
      }
      if(a.on&&!available(a))paintLayer(c,w,h,a,s,cfg,lastPulse,false,phase);
      if(show&&i===index){
        previewContext.setTransform(2,0,0,2,0,0);previewContext.clearRect(0,0,132,48);
        paintLayer(previewContext,132,48,a,s,cfg,lastPulse,true,phase);
      }
    }
  }
  function project(canvas,display){
    const c=canvas.getContext("2d");
    let current=null,last="",pulse={beat:0,spectrum:0,level:0},phase=0,at=0,received=0,raf=0;
    const number=Number(display.match(/([0-9]+)$/)?.[1]||1);
    slots.forEach((s,i)=>s.items=seeds(57691+i*773+number*3421));
    function resize(){canvas.width=innerWidth;canvas.height=innerHeight}
    resize();addEventListener("resize",resize);
    function tick(now){
      raf=0;
      if(!current||now-received>2000){c.clearRect(0,0,canvas.width,canvas.height);return}
      raf=requestAnimationFrame(tick);
      if(now-at<30)return;
      const dt=Math.min(80,now-at)/1000;at=now;
      c.clearRect(0,0,canvas.width,canvas.height);
      for(let i=0;i<2;i++){
        const a=current.pair[i],s=slots[i];
        if(!a.on||(a.screen!=="all"&&a.screen!==display))continue;
        const extra=dynamic(a)?pulse[a.motion]*a.strength:a.motion==="level"?pulse.level*(a.type==="burst"?1.8:.45):0;
        s.clock+=dt*a.speed*(1+extra);s.wingTime+=dt*a.speed*(1+min(.32,extra*.12));
        paintLayer(c,canvas.width,canvas.height,a,s,current.colors,pulse.level,false,phase);
      }
    }
    window.pf.on("airFrame",msg=>{
      if(msg.config){
        const id=JSON.stringify(msg.config);
        if(last!==id){last=id;current=msg.config}
      }
      if(!current)return;
      received=performance.now();pulse=msg.signals;phase=msg.phase;
      if(!raf)raf=requestAnimationFrame(tick);
    });
  }
  return {init,sync,draw,sample,active,feedBass,resetBass,trackBeat,project,reconnect};
};
