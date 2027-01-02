import { useEffect, useRef, useState } from 'react';
import { useReducedMotion } from 'framer-motion';
import { Pause, Play } from 'lucide-react';

// Each bit is one coordinate. Adjacent vertices differ in exactly one bit.
const vertices = Array.from({length:16}, (_,i) =>
  [1,2,4,8].map(bit => i & bit ? 1 : -1)
);
const edges = vertices.flatMap((_,i) =>
  [1,2,4,8].filter(bit => !(i & bit)).map(bit => [i,i | bit])
);
const faces = vertices.flatMap((_,i) =>
  [1,2,4,8].flatMap(a => [1,2,4,8]
    .filter(b => a < b && !(i & (a | b)))
    .map(b => [i,i | a,i | a | b,i | b]))
);

function rotate(a:number,b:number,angle:number) {
  const c = Math.cos(angle), s = Math.sin(angle);
  return [a*c-b*s,a*s+b*c];
}

function project([x,y,z,w]:number[], t:number) {
  [x,w] = rotate(x,w,t);
  [y,z] = rotate(y,z,.39+.24*Math.sin(t*2));
  [x,z] = rotate(x,z,.62+.32*Math.sin(t));
  [x,y] = rotate(x,y,-.15);
  // Radius 2 in 4D projects to at most 6 / sqrt(5) at camera distance 3.
  const scale = 134 * 3 / (3-w);
  return {x:400+x*scale,y:400+y*scale,depth:z*scale};
}

function draw(ctx:CanvasRenderingContext2D, t:number, light:boolean) {
  const points = vertices.map(v => project(v,t));
  const tone = (i:number) => {
    const p = points[i];
    const hue = 36 + (p.y-p.x)*.018;
    return 'hsl('+hue+',56%,'+((light ? 43 : 72)+p.depth*.043)+'%)';
  };
  ctx.clearRect(0,0,800,800);
  ctx.save();
  ctx.globalAlpha = light ? .042 : .055;
  for (const face of faces) {
    ctx.beginPath();
    for (const i of face) ctx.lineTo(points[i].x,points[i].y);
    ctx.closePath();
    ctx.fillStyle = tone(face[0]);
    ctx.fill();
  }
  ctx.lineCap = 'round';
  for (const [i,j] of edges) {
    const a = points[i], b = points[j];
    const gradient = ctx.createLinearGradient(a.x,a.y,b.x,b.y);
    gradient.addColorStop(0,tone(i));
    gradient.addColorStop(1,tone(j));
    ctx.strokeStyle = gradient;
    ctx.beginPath();
    ctx.moveTo(a.x,a.y);
    ctx.lineTo(b.x,b.y);
    const depth = (a.depth+b.depth)/720;
    ctx.globalAlpha = .09;
    ctx.lineWidth = 12;
    ctx.stroke();
    ctx.globalAlpha = .76+.23*depth;
    ctx.lineWidth = 3.5+2*depth;
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
  points.forEach(({x,y,depth},i)=>{
    const r = 6+depth/130;
    const glow = ctx.createRadialGradient(x,y,0,x,y,r*3);
    glow.addColorStop(0,'#fff');
    glow.addColorStop(.17,'#fff');
    glow.addColorStop(.33,tone(i));
    glow.addColorStop(1,'transparent');
    ctx.fillStyle = glow;
    ctx.fillRect(x-r*3,y-r*3,r*6,r*6);
  });
  ctx.restore();
}

export default function Sculpture() {
  const canvas = useRef<HTMLCanvasElement>(null);
  const reduced = useReducedMotion();
  const [paused,setPaused] = useState(false);
  const angle = useRef(0);
  useEffect(()=>{
    const element = canvas.current;
    const ctx = element?.getContext('2d');
    if (!element || !ctx) return;
    const paint = () => draw(ctx,angle.current,document.documentElement.dataset.theme === 'light');
    paint();
    const theme = new MutationObserver(paint);
    theme.observe(document.documentElement,{attributes:true,attributeFilter:['data-theme']});
    let frame = 0, previous = 0;
    const render = (now:number) => {
      if (now-previous >= 32) {
        angle.current += Math.min(64,now-previous)*.00022;
        paint();
        previous = now;
      }
      frame = requestAnimationFrame(render);
    };
    const observer = new IntersectionObserver(([entry])=>{
      cancelAnimationFrame(frame);
      if (entry.isIntersecting && !paused && !reduced) frame = requestAnimationFrame(render);
    });
    observer.observe(element);
    return ()=>{theme.disconnect();observer.disconnect();cancelAnimationFrame(frame)};
  },[paused,reduced]);

  return <figure className="sculpture">
    <canvas ref={canvas} width="800" height="800" aria-hidden="true"/>
    <figcaption>
      <span>TESSERACT &nbsp; / &nbsp; 4D</span>
      {!reduced && <button type="button" aria-label={paused ? 'Play sculpture' : 'Pause sculpture'}
        onClick={()=>setPaused(!paused)}>{paused ? <Play size={14}/> : <Pause size={14}/>}</button>}
    </figcaption>
  </figure>;
}
