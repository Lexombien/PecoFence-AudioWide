// Canvas drawings use frequency magnitudes, never a fabricated waveform or audio source.
window.drawAudioEffect = (function(){
  "use strict";
  const TAU=2*Math.PI, {sin,cos,pow,abs,min,max,sqrt}=Math;
  const fract=x=>x-Math.floor(x),noise=i=>fract(43758.5453*sin(i*127.1+23.8));
  const history=document.createElement("canvas");history.width=256;history.height=128;
  const hc=history.getContext("2d");
  let previous="";
  return function(c,id,w,h,time,arr,peaks,n,glow,studio){
    const scale=studio.effectScale();
    const x=w/2,y=h/2,d=min(w,h),unit=max(.8,min(2,d/300));
    const line=(x1,y1,x2,y2)=>{c.moveTo(x1,y1);c.lineTo(x2,y2)};
    const dot=(a,b,r)=>{c.moveTo(a+r,b);c.arc(a,b,max(.01,r),0,TAU)};
    const stroke=(width=1,alpha=1)=>{c.lineWidth=width;c.globalAlpha=alpha;c.stroke()};
    const fill=(alpha=1)=>{c.globalAlpha=alpha;c.fill()};
    const at=u=>{const k=min(n-1,max(0,u*(n-1))),i=Math.floor(k);return arr[i]+(arr[min(n-1,i+1)]-arr[i])*(k-i)};
    const sym=u=>at(abs(fract(u)*2-1));
    const path=(count,point,loop=false)=>{
      c.beginPath();for(let i=0;i<=count;i++){let [a,b]=point(i/count,i);if(i)c.lineTo(a,b);else c.moveTo(a,b)}
      if(loop)c.closePath();
    };
    const ring=(r,width,alpha=1)=>{c.beginPath();c.arc(x,y,r,0,TAU);stroke(width,alpha)};
    const polar=(a,r)=>[x+cos(a)*r,y+sin(a)*r];
    let total=0,peak=0;for(let i=0;i<n;i++){total+=arr[i];peak=max(peak,arr[i])}
    const power=min(1,total/n*1.4+peak*.35), t=time*.66;
    c.strokeStyle=c.fillStyle="white";c.lineCap="round";c.lineJoin="round";
    if(glow){c.shadowBlur=min(8,3*unit);c.shadowColor="rgba(255,255,255,.46)"}
    if(previous!==id){hc.clearRect(0,0,256,128);previous=id}
    if(["mirror","skyline","led"].includes(id)){
      const step=w*.94/n,layout=studio.barLayout(step,n,id==="mirror"?min(step*.65,5):step*.65);
      const bw=layout.width;
      for(let i=0;i<n;i++){
        const a=w*.03+step*.5+layout.offset+i*layout.step,b=h*.8*arr[i];
        if(id==="mirror"){
          c.beginPath();line(a,y-b*.52,a,y+b*.52);stroke(bw,.95);
        }else if(id==="led"){
          const size=h*.82/22;
          c.shadowBlur=0;
          for(let j=0;j<22;j++){
            c.globalAlpha=(j<=arr[i]*21)?.52+.48*j/21:.05;
            c.fillRect(a-bw/2,h*.9-(j+1)*size,bw,size*.74);
          }
          c.globalAlpha=1;c.fillRect(a-bw/2,h*.9-(1+21*peaks[i])*size,bw,max(1,size*.22));
        }else{
          c.shadowBlur=0;
          c.globalAlpha=.85;c.fillRect(a-bw/2,h*.73-b*.8,bw,b*.8+1);
          c.globalAlpha=.25;c.fillRect(a-bw/2,h*.75,bw,b*.27);
          c.globalAlpha=.8;c.fillRect(a-bw/2,h*.71-h*.65*peaks[i],bw,1.4);
        }
      }
    }else if(id==="braid"){
      const point=(u,sign)=>[w*(.035+u*.93),y+sign*h*(.065+.31*at(u))*sin(u*TAU*3+t*1.5)];
      c.beginPath();for(let i=0;i<=60;i++)line(...point(i/60,1),...point(i/60,-1));stroke(1,.48);
      for(const s of [1,-1]){path(220,u=>point(u,s));stroke(2*unit)}
      c.beginPath();for(let i=0;i<=30;i++)for(const s of [1,-1])dot(...point(i/30,s),2.1*unit);fill();
    }else if(id==="silk"){
      for(let j=0;j<13;j++){
        path(160,u=>[u*w,y+h*sin(Math.PI*u)*((.07+.33*at(u))*sin(t+u*TAU+j*.17)+.085*sin(u*13-t+j*.08))]);
        stroke(j===6?2*unit:1,.23+.65*sin(Math.PI*j/13));
      }
    }else if(id==="pulse"){
      path(320,u=>[u*w,y+.4*h*at(u)*sin(u*TAU*13+t)*pow(abs(cos(u*TAU*3-t*.26)),6)]);
      stroke(2.3*unit);const lead=fract(t*.14);c.beginPath();dot(lead*w,y,unit*(2+power*3));fill();
    }else if(id==="ripple"){
      for(let j=0;j<12;j++){
        path(140,u=>[w*(.5+(u-.5)*(.7+j*.021)),h*(.43+j*.041-.34*at(u)*(.77+.21*cos(t-j*.31+u*6))-.055*sin(u*9+j*.22+t))]);
        stroke(unit*(.8+j*.07),.2+.065*j);
      }
    }else if(id==="waterfall"){
      hc.globalCompositeOperation="copy";hc.drawImage(history,0,1);hc.globalCompositeOperation="source-over";hc.clearRect(0,0,256,1);
      hc.fillStyle="#fff";for(let i=0;i<256;i++){hc.globalAlpha=pow(max(0,at(i/255)),1.25);hc.fillRect(i,0,1,1)}
      hc.globalAlpha=1;c.shadowBlur=0;c.drawImage(history,0,0,w,h);
    }else if(["corona","iris","petal","orbit","rings","vinyl","hex","eclipse","prism"].includes(id)){
      const r=d*(.225+.028*power);
      // Use the actual inner radius for both the image and its centered 3-line title.
      const center=radius=>{
        const artwork=studio.photos.queue(id,x,y,radius);
        const text=studio.title(c,id,x,y,radius*1.66,radius*1.04,radius*.57);
        return artwork||text;
      };
      if(id==="corona"||id==="iris"){
        const inner=id==="iris";
        c.beginPath();
        for(let i=0;i<n;i++){
          const a=i/n*TAU-Math.PI/2;
          line(...polar(a,inner?d*.42:r),...polar(a,inner?d*(.41-.26*arr[i]):r+1+d*.216*arr[i]));
        }
        const pitch=TAU*(inner?d*.42:r)/n;
        stroke(studio.barLayout(pitch,n,min(4,TAU*r/n*.63),true).width);ring(inner?d*.435:r*.95,unit*1.6);
        if(inner){ring(d*.13,unit,.55);ring(d*.115,unit*2,.84)}
        center(inner?d*.115:r*.95);
      }else if(id==="petal"){
        for(let j=0;j<7;j++){
          path(360,u=>polar(u*TAU+t*.18,d*(.135+j*.009+(.065+.19*sym(4*u))*pow(abs(sin(4*u*TAU+j*.07)),1.6))),true);
          stroke(j===6?2:1,.2+j*.115);
        }
        ring(r*.48,unit*1.8);center(r*.48);
      }else if(id==="orbit"){
        for(let j=0;j<5;j++){
          c.save();c.translate(x,y);c.rotate(t*.16+j*Math.PI/5);
          const a=d*(.29+.14*at((j+1)/6)),b=d*(.08+.09*power),v=t*(1+j*.12)+j;
          c.beginPath();c.ellipse(0,0,a,b,0,0,TAU);stroke(1.1*unit,.68);
          c.beginPath();dot(a*cos(v),b*sin(v),unit*(2.4+3*at(j/5)));fill();c.restore();
        }
        const core=d*(.075+.085*power);
        if(center(core))ring(core,unit*1.4);
        else {c.beginPath();dot(x,y,d*(.025+power*.037));fill()}
      }else if(id==="rings"){
        const core=d*(.115+.025*power),withArt=center(core);
        if(withArt){ring(core,unit*1.5);c.save();c.beginPath();c.rect(0,0,w,h);c.arc(x,y,core,0,TAU);c.clip("evenodd")}
        for(let j=0;j<11;j++){
          const q=fract(j/11+t*.09);
          path(192,u=>polar(u*TAU,d*(.048+q*.38+sym(u)*.06*sin(q*9-t))),true);
          stroke(.65+unit*(1-q)*2,(1-q)*.9);
        }
        if(withArt)c.restore();
      }else if(id==="vinyl"){
        ring(d*.4,unit*2);c.shadowBlur=0;
        for(let j=0;j<25;j++){let a=t*.67+j*.084;
          c.beginPath();c.arc(x,y,d*(.19+j*.008),a,a+1.2+at(j/24)*4.9);stroke(1.1*unit,.3+.55*at(j/24))}
        studio.photos.queue(id,x,y,d*(.16+.015*power));
        ring(d*(.16+.015*power),unit*2);studio.title(c,id,x,y,d*.28,d*.17,d*.075);
      }else if(id==="hex"||id==="prism"){
        const sides=id==="hex"?6:3;
        for(let j=0;j<5;j++){
          const angle=t*(id==="hex"?.045:.13)+j*(id==="hex"?.019:.145)-Math.PI/2;
          const radius=d*(.275+j*.032);
          if(j===0)studio.photos.queue(id,x,y,radius,sides,angle);
          path(sides,u=>polar(angle+u*TAU,radius),true);stroke(j?1.2*unit:2*unit,1-j*.14);
          if(j!==4)continue;
          c.beginPath();
          for(let k=0;k<sides;k++){
            const a=angle+TAU*k/sides,b=a+TAU/sides;
            for(let i=0;i<36;i++){
              const f=(i+.5)/36,dx=cos(a)*(1-f)+cos(b)*f,dy=sin(a)*(1-f)+sin(b)*f;
              const length=d*.093*at(f);
              line(x+dx*radius,y+dy*radius,x+dx*(radius+length),y+dy*(radius+length));
            }
          }
          stroke(1.6*unit,.94);
        }
        c.globalAlpha=1;studio.title(c,id,x,y,d*(sides===3?.25:.41),d*.2,d*.08);
      }else{
        for(let j=0;j<8;j++){
          const contour=u=>polar(u*TAU,r+d*(.016*j+sym(u)*(.109-.009*j)*(.65+.35*cos(t*1.2+u*TAU*5))));
          if(j===0)studio.photos.queue(id,x,y,r+d*.109,0,0,contour);
          path(224,contour,true);
          stroke(j?unit:3*unit,1-j*.12);
        }
        c.globalAlpha=1;studio.title(c,id,x,y,d*.36,d*.22,d*.09);
      }
    }else if(["frame","edge","corners","sides","inward","halo"].includes(id)){
      const margin=max(3,d*.023),depth=d*.21*scale;
      for(let j=0;j<4;j++){
        if(id==="sides" && j%2===0)continue;
        c.save();c.translate(j===1||j===2?w:0,j>=2?h:0);c.rotate(j*Math.PI/2);
        const len=j%2?h:w,pitch=(len-margin*2)/n;
        if(id==="edge"){
          c.shadowBlur=0;
          for(let i=0;i<12;i++){
            const a=(i+.5)/12*len,b=sym(i/12+j*.17+t*.02),r=max(len/8,d*.18)*scale;
            const g=c.createRadialGradient(a,0,0,a,0,r);g.addColorStop(0,"white");g.addColorStop(1,"transparent");
            c.fillStyle=g;c.globalAlpha=.13+b*.62;c.fillRect(a-r,0,r*2,r);
          }
          c.beginPath();line(0,1,len,1);stroke(3*scale,.4+power*.6);
        }else if(id==="corners"){
          for(let k=0;k<6;k++){
            const off=margin+k*d*.019*scale,l=d*(.055+.18*at(k/7+.05))*(1-k*.09)*scale;
            c.beginPath();c.moveTo(off,l+off);c.lineTo(off,off);c.lineTo(l+off,off);stroke(unit*(2.7-k*.25)*scale,1-k*.13);
          }
        }else if(id==="inward"){
          for(let k=0;k<4;k++){
            path(160,u=>[u*len,margin+sin(u*Math.PI)*depth*(.14+k*.12+.52*sym(u)*(.75+.25*cos(t+u*9+j)))]);
            stroke(1.6*unit*scale,1-k*.2);
          }
        }else{
          const layout=studio.barLayout(pitch,n,id==="halo"?min(pitch*.9,7.7*unit*scale):min(pitch*.62,4*scale));
          c.beginPath();
          for(let i=0;i<n;i++){
            const u=(i+.5)/n,amp=at(j>=2?1-u:u),a=margin+pitch*.5+layout.offset+i*layout.step;
            if(id==="halo")dot(a,margin+amp*depth*.46,layout.width*.5*min(1,(.85+amp*3)*unit*scale/min(pitch*.45,3.85*unit*scale)));
            else line(a,margin,a,margin+1+amp*depth*(id==="sides"?1.45:1));
          }
          if(id==="halo")fill();else stroke(layout.width);
        }
        c.restore();
      }
    }else if(id==="stars"||id==="meteor"||id==="bokeh"){
      c.shadowBlur=0;
      for(let i=1;i<=115;i++){
        const seed=noise(i),q=fract(noise(i+31)+t*(.02+seed*.058)),a=at(noise(i+19)),sx=noise(i+107);
        let px=sx*w,py=(1-q)*h;
        if(id==="stars"){
          const v=noise(i+233)*TAU;px=x+w*.67*q*cos(v);py=y+h*.68*q*sin(v);
          c.beginPath();line(px,py,px-(px-x)*.081*a*scale,py-(py-y)*.081*a*scale);stroke((.5+seed*1.75)*scale,.15+a*.85);
          c.beginPath();dot(px,py,(.5+seed*1.7)*(.4+a)*scale);fill(.25+.72*a);
        }else if(id==="meteor"){
          py=q*h;px=fract(sx-q*.33)*w;
          const l=d*(.025+.155*a)*scale,g=c.createLinearGradient(px,py,px+l*.6,py-l);
          g.addColorStop(0,"white");g.addColorStop(1,"transparent");c.strokeStyle=g;
          c.beginPath();line(px,py,px+l*.6,py-l);stroke((.6+seed*1.6)*scale,.25+.73*a);
        }else{
          px+=d*.06*sin(i+t);const r=d*(.003+.025*seed+.016*a)*scale;
          c.beginPath();dot(px,py,r);fill(.09+.31*a);stroke(.9,.12+.4*a);
          c.beginPath();dot(px,py,unit*(.6+a)*scale);fill(.4+.6*a);
        }
      }
    }else if(id==="aurora"){
      c.shadowBlur=0;
      for(let j=0;j<3;j++){
        const step=max(2,w/280);
        for(let i=0;i<w;i+=step){
          const u=i/w,a=at(u),b=h*(.54+.12*j+.08*cos(8*u+t+j)+.064*sin(12*u-t*.55+j)),
            high=b-h*(.1+.38*a+.087*cos(11*u+t+j));
          const g=c.createLinearGradient(i,b,i,high);g.addColorStop(0,"white");g.addColorStop(1,"transparent");
          c.fillStyle=g;c.globalAlpha=.16+.38*a;c.fillRect(i,high,step+.25,b-high);
        }
      }
    }else if(id==="grid"){
      const horizon=h*.48;
      for(let j=0;j<15;j++){
        const q=fract(j/15+t*.066);
        path(96,u=>[u*w,horizon+q*q*h*.54-.19*h*at(u)*pow(1-q,3)]);
        stroke(.7+q,.9-q*.63);
      }
      c.beginPath();for(let i=-16;i<=16;i++)line(x+w*i/32,horizon-.19*h*at(.5+i/32),x+w*i*.14,h);
      stroke(.9,.37);c.beginPath();c.arc(x,horizon-h*.16,d*(.075+power*.071),Math.PI,TAU);stroke(2*unit);
    }else if(id==="tunnel"){
      for(let i=0;i<19;i++){
        const q=fract(t*.115+i/19),radius=d*(.035+q*q*.71),a=q*1.2+time*.08+.25*at(q);
        path(6,u=>polar(a+u*TAU,radius),true);stroke(.6+2*q*unit,sin(Math.PI*q)*.96);
      }
    }else if(id==="bloom"){
      for(let j=0;j<8;j++){
        const q=fract(t*.21+noise(j)),a=at((j+.5)/8),px=w*(.13+.74*noise(j+18)),py=h*(.15+.59*noise(j+65));
        const r=d*(.085+.29*a)*q*scale;
        c.beginPath();for(let k=0;k<25;k++){
          const angle=k/25*TAU+j,dx=cos(angle)*r,dy=sin(angle)*r,fall=q*q*d*.17;
          line(px+dx*.68,py+dy*.68+fall*.82,px+dx,py+dy+fall)}
        stroke(unit*(1.1+a*1.85)*scale,pow(sin(q*Math.PI),.7)*(.32+.68*a));
      }
    }
  };
})();
