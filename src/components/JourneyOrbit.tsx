import { useEffect, useRef, useState } from 'react';
import { useReducedMotion } from 'framer-motion';
import { Pause, Play } from 'lucide-react';

type Point = [number,number,number];
type Face = { vertices:Point[]; hue:number; light:number };

function model(kind:number, hue:number) {
  const mesh:Face[] = [];
  function box(x:number,y:number,z:number,w:number,h:number,d:number,light:number) {
    const corners = Array.from({length:8},(_,i):Point=>[
      x+(i&1?w:-w)/2,y+(i&2?h:-h)/2,z+(i&4?d:-d)/2
    ]);
    for (const side of [[0,1,3,2],[4,5,7,6],[0,2,6,4],[1,3,7,5],[0,4,5,1],[2,6,7,3]])
      mesh.push({vertices:side.map(i=>corners[i]),hue,light});
  }
  // Surface of revolution, using height and radius pairs.
  function lathe(profile:number[][],light:number,x=0,z=0) {
    const ring = (i:number,[y,r]:number[]):Point =>
      [x+r*Math.cos(i*Math.PI/14),y,z+r*Math.sin(i*Math.PI/14)];
    for(let k=1;k<profile.length;k++) for(let i=0;i<28;i++){
      const a=profile[k-1], b=profile[k];
      mesh.push({vertices:[ring(i,a),ring(i+1,a),ring(i+1,b),ring(i,b)],hue,light});
    }
  }
  if(kind===0){
    box(0,-4,-12,58,38,4,56);
    box(0,-4,-9,52,31,2,12);
    for(let i=0;i<4;i++) box(i%2?0:-5,i*5-12,-7,i%2?19:30,2,1,80);
    box(0,16,4,60,4,36,68);
    box(0,13,1,49,1,18,28);
    box(0,13,15,16,1,7,84);
  } else if(kind===1){
    lathe([[-9,19],[10,19],[14,17],[14,0]],43);
    box(0,-10,0,50,4,50,62);
    lathe([[-15,0],[-14,4],[-12,4]],86);
    box(12,-13,0,25,1,2,88);
    box(26,0,0,2,26,2,86);
    lathe([[10,2],[20,4],[20,0]],75,26);
  } else if(kind===2){
    lathe([[-28,0],[-28,18],[-29,20],[-25,21],[-8,16],[0,10],[4,4],[16,4],[19,14],[22,14]],58);
    box(0,25,0,34,7,25,27);
    box(0,25,13,19,4,1,81);
    for(const s of [-1,1]){
      box(s*24,-22,0,14,4,5,68);
      box(s*30,-14,0,4,19,5,62);
      box(s*22,-5,0,19,4,5,53);
    }
  } else {
    lathe([[-37,0],[-30,7],[-21,12]],57);
    lathe([[-21,12],[-8,15],[16,12],[19,9]],79);
    box(0,-6,15,13,13,2,25);
    box(0,-6,17,8,8,2,63);
    for(const s of [-1,1]) box(s*14,15,0,8,20,8,49);
    lathe([[19,9],[25,10],[25,0]],33);
    lathe([[25,6],[37,0]],64);
  }
  return mesh;
}

const satellites = ['Work','Education','Leadership','Next chapter'].map((label,i)=>({
  label, mesh:model(i,[34,45,26,16][i])
}));

function drawModel(ctx:CanvasRenderingContext2D, mesh:Face[], yaw:number) {
  const c=Math.cos(yaw), s=Math.sin(yaw);
  const faces=mesh.map(({vertices,hue,light})=>{
    const points=vertices.map(([x,y,z])=>{
      const depth=z*c-x*s;
      return [x*c+z*s,y*.94+depth*.34,depth*.94-y*.34];
    });
    const [a,b,,d]=points;
    const u=b.map((n,i)=>n-a[i]), v=d.map((n,i)=>n-a[i]);
    const nx=u[1]*v[2]-u[2]*v[1], ny=u[2]*v[0]-u[0]*v[2], nz=u[0]*v[1]-u[1]*v[0];
    const shade=Math.sign(nz)*(-nx*.45-ny*.85+nz*.2)/(Math.hypot(nx,ny,nz)||1);
    return {points,depth:points.reduce((n,p)=>n+p[2],0),color:'hsl('+hue+',54%,'+Math.min(97,light+shade*28)+'%)'};
  });
  for(const {points,color} of faces.sort((a,b)=>a.depth-b.depth)){
    ctx.beginPath();
    for(const [x,y] of points) ctx.lineTo(x,y);
    ctx.closePath();
    ctx.fillStyle=ctx.strokeStyle=color;
    ctx.lineWidth=.65;
    ctx.fill();
    ctx.stroke();
  }
}

const turn = 2*Math.PI;

function paint(ctx:CanvasRenderingContext2D,seconds:number) {
  const t = seconds*.15;
  const ringAngle = -turn*seconds/70;
  const globeAngle = turn*seconds/180;
  ctx.clearRect(0,0,500,360);
  ctx.save();
  ctx.translate(250,173);
  ctx.strokeStyle='rgba(183,143,86,.48)';
  ctx.beginPath();
  ctx.ellipse(0,0,178,111,0,0,turn);
  ctx.stroke();
  // Move the dots along the ellipse without tilting the orbital plane.
  for(let i=0;i<96;i++){
    const phase = ringAngle+turn*i/96;
    const highlight = Math.max(0,1-i/10);
    ctx.fillStyle = 'rgba(196,157,103,'+(.54+.46*highlight)+')';
    ctx.beginPath();
    ctx.arc(158.42*Math.cos(phase),98.79*Math.sin(phase),1.1+highlight,0,turn);
    ctx.fill();
  }
  ctx.save();
  ctx.rotate(.32);
  const globe=ctx.createRadialGradient(-17,-19,1,0,0,45);
  globe.addColorStop(0,'#fff0cf');
  globe.addColorStop(.5,'#bc9057');
  globe.addColorStop(1,'#49321c');
  ctx.fillStyle=globe;
  ctx.shadowBlur=40;
  ctx.shadowColor='#d6b98c99';
  ctx.beginPath();
  ctx.arc(0,0,43,0,Math.PI*2);
  ctx.fill();
  ctx.shadowBlur=0;
  ctx.strokeStyle='#fff0cf88';
  // Project the visible half of each rotating meridian onto the tilted globe.
  for(let i=0;i<16;i++){
    const longitude = globeAngle+i*turn/16;
    if(Math.cos(longitude)<0) continue;
    const x = 43*Math.sin(longitude);
    ctx.beginPath();
    ctx.ellipse(0,0,Math.abs(x),43,x<0?Math.PI:0,-Math.PI/2,Math.PI/2);
    ctx.stroke();
  }
  for(let i=-3;i<=3;i++){
    ctx.beginPath();
    ctx.ellipse(0,11*i,Math.sqrt(43**2-(11*i)**2),5,0,0,Math.PI*2);
    ctx.stroke();
  }
  ctx.restore();
  satellites.forEach(({mesh,label},i)=>{
    const angle=t+i*Math.PI/2+Math.PI*1.19;
    const depth=Math.sin(angle);
    ctx.save();
    ctx.translate(178*Math.cos(angle),111*depth);
    ctx.save();
    const scale=.92+depth*.13;
    ctx.scale(scale,scale);
    if(i===3) ctx.rotate(.45);
    drawModel(ctx,mesh,(i===1?.79:-.38)+.22*Math.sin(angle*3));
    ctx.restore();
    ctx.font='500 14px "Inter Variable", sans-serif';
    ctx.fillStyle=getComputedStyle(ctx.canvas).color;
    ctx.textAlign='center';
    ctx.fillText(label,0,49);
    ctx.restore();
  });
  ctx.restore();
}

export default function JourneyOrbit(){
  const canvas=useRef<HTMLCanvasElement>(null);
  const elapsed=useRef(0);
  const reduced=useReducedMotion();
  const [paused,setPaused]=useState(false);
  useEffect(()=>{
    const el=canvas.current,ctx=el?.getContext('2d');
    if(!el||!ctx) return;
    ctx.setTransform(2,0,0,2,0,0);
    const draw=()=>paint(ctx,elapsed.current);
    let frame=0,last=0;
    const animate=(now:number)=>{
      if(now-last>=40){
        elapsed.current+=Math.min(70,now-last)/1000;
        last=now;
        draw();
      }
      frame=requestAnimationFrame(animate);
    };
    const visibility=new IntersectionObserver(([entry])=>{
      cancelAnimationFrame(frame);
      if(!entry.isIntersecting) return;
      draw();
      if(!reduced&&!paused) frame=requestAnimationFrame(animate);
    });
    const theme=new MutationObserver(draw);
    theme.observe(document.documentElement,{attributes:true,attributeFilter:['data-theme']});
    visibility.observe(el);
    return ()=>{cancelAnimationFrame(frame);visibility.disconnect();theme.disconnect()};
  },[paused,reduced]);
  return <div className="journey-orbit">
    <canvas ref={canvas} width="1000" height="720" aria-hidden="true"/>
    {!reduced && <button type="button" className="icon-button" aria-label={paused?'Resume journey orbit':'Pause journey orbit'} onClick={()=>setPaused(!paused)}>
      {paused?<Play size={15}/>:<Pause size={15}/>}
    </button>}
  </div>;
}
