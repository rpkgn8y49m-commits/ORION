/* Drawing the O on a 2D canvas: the glow, the clock ticks and arcs, the sparkles, the ring (and how it
 * moves while Orion speaks), the inner rings, the working and thinking marks, the light that travels
 * round it, and the steps of a task drawn on it.
 *
 * createOrbPainter(get) → { draw(canvas, R, t, small, cf), steps(canvas, R, cf, now, prog) }
 *   get() returns this frame's view of the app: { P (settings), cur (eased state values), boot (0..1),
 *   S (state), stg (when it changed), mouse, breath, light, tone, streak, speakRing, reduce }.
 *   lite: draw less (fewer sparkles and less mist) on a machine that is struggling.
 *   cur.face (0..1) is how much the clock shows in the O; the line across the O fades with it.
 *   canvas is a fitCanvas(); cf is where the centre sits, as a fraction of the height. */
import { rgba, rnd } from "./draw.js";
import { stage, parallax, clockMarks, sparkFlow } from "./motion.js";
import { ringSegments } from "./progress-ring.js";
import { createRoguePainter } from "./rogue-orb.js";

/* how far the O reaches, as a multiple of its radius: the outer arcs, plus room for breathing, the
 * spring of a state change and the depth shift. The O is sized so this always fits on screen. */
export const O_OUTER=1.6;

const PT_ON={sparks:true,glow:true,light:true};let PT=PT_ON;
export function createOrbPainter(get){
/* the half-size canvas the ring's glow is drawn on */
const GLOW={cv:null,ctx:null};
function glowPass(x,shape){
  const cv=x.canvas,w=Math.ceil(cv.width/2),h=Math.ceil(cv.height/2);
  if(!GLOW.cv){GLOW.cv=document.createElement("canvas");GLOW.ctx=GLOW.cv.getContext("2d");if(!GLOW.ctx)return false}
  const g=GLOW.ctx;if(GLOW.cv.width!==w||GLOW.cv.height!==h){GLOW.cv.width=w;GLOW.cv.height=h}
  const m=x.getTransform(),OFF=w+4*x.shadowBlur+100;
  g.setTransform(1,0,0,1,0,0);g.clearRect(0,0,w,h);
  // the shape is drawn off to the left and only its shadow falls on the canvas
  g.setTransform(m.a/2,m.b/2,m.c/2,m.d/2,m.e/2-OFF,m.f/2);
  g.globalAlpha=x.globalAlpha;g.strokeStyle=x.strokeStyle;g.fillStyle=x.fillStyle;g.lineWidth=x.lineWidth;g.lineCap=x.lineCap;g.lineJoin=x.lineJoin;
  g.setLineDash(x.getLineDash().map(v=>v));g.lineDashOffset=x.lineDashOffset;
  g.shadowColor=x.shadowColor;g.shadowBlur=x.shadowBlur/2;g.shadowOffsetX=OFF;g.shadowOffsetY=0;
  shape(g);
  x.save();x.setTransform(1,0,0,1,0,0);x.globalAlpha=1;x.shadowBlur=0;x.drawImage(GLOW.cv,0,0,w,h,0,0,w*2,h*2);x.restore();
  return true}
/* where the launch ring starts drawing: straight above the name's first O (set at each launch) */
let S0=-1.5708;
let RM=false,LITE=false;
const SPARK_BINS=new Array(12);
const pool=Array.from({length:900},()=>({a:rnd(0,6.283),o:Math.random()+Math.random()-1,sz:rnd(.5,1.4),v:rnd(.5,1.5),p:rnd(0,6.28)}));
const ORI=[[.49,.06],[.30,.18],[.68,.22],[.42,.52],[.50,.50],[.58,.48],[.36,.86],[.72,.82]],ORL=[[0,1],[0,2],[1,3],[2,5],[3,4],[4,5],[3,6],[5,7]];
/* Steps drawn on the O (ui/progress-ring.js): finished arcs bright, the current one breathing. */
function ring(o,R,cf,now,prog){const{cur,light}=get(),x=o.ctx,cx=o.W/2,cy=o.H*cf,c=light?cur.c.map(v=>v*.6):cur.c,r=R*1.17;
  x.save();x.globalCompositeOperation="source-over";x.lineCap="round";x.lineWidth=Math.max(2,R*.026);
  for(const g of ringSegments(prog.n,prog.at)){x.strokeStyle=rgba(c,g.state==="done"?.9:g.state==="now"?.35+.5*Math.sin(now/280)**2:.14);x.beginPath();x.arc(cx,cy,r,g.from,g.to);x.stroke()}
  x.restore()}
/* The natural wave: waves of different sizes moving at uneven speeds, each swelling and fading on
 * its own, plus one slow swell that travels round, so the shape never repeats. Off for reduced motion. */
const NW=[[2,.31,.26,.9],[3,-.53,.3,1.7],[5,.97,.2,2.9],[7,-1.41,.13,4.1],[11,2.3,.07,5.3]];
function naturalWave(th,t){let v=0;for(const[k,sp,w,ph]of NW)v+=w*(.45+.55*Math.sin(t*.43*Math.sqrt(k)+ph))*Math.sin(k*th+sp*t+ph);
  const d=Math.atan2(Math.sin(th-t*.6),Math.cos(th-t*.6));return v+.35*Math.exp(-d*d*2.2)*Math.sin(t*2.3)}
/* how thick the line is at each point: fuller on the crests, finer in the dips */
const naturalWidth=(th,t,a)=>Math.max(.25,1+a*(1.1*naturalWave(th,t+.15)+.4*Math.sin(3*th-t*.8+1)));
/* a soft ring sent out each time Orion starts speaking again after a pause (Combined) */
const rip={list:[],low:true};
/* While Orion speaks (a = how strongly): the extra layer for the chosen speaking ring. */
/* The launch: a flash of light where the ring starts, a bright soft head as it draws round, and a bigger
   flash where it joins up. Each flash is a soft bloom with a fine streak of light through it. */
function flash(x,px,py,R,k,c,LT){
  if(k<.02)return;const cc=`${c[0]|0},${c[1]|0},${c[2]|0}`;
  const s=R*(.12+.22*Math.min(k,1.4)),g=x.createRadialGradient(px,py,0,px,py,s);
  g.addColorStop(0,LT?`rgba(255,250,235,${Math.min(1,.95*k)})`:`rgba(255,255,255,${Math.min(1,k)})`);g.addColorStop(.18,`rgba(255,244,220,${.7*Math.min(k,1)})`);
  g.addColorStop(.5,`rgba(${cc},${.28*Math.min(k,1)})`);g.addColorStop(1,`rgba(${cc},0)`);x.fillStyle=g;x.fillRect(px-s,py-s,s*2,s*2);
  const len=R*(.35+.5*Math.min(k,1.4)),st=x.createLinearGradient(px-len,py,px+len,py);
  st.addColorStop(0,"rgba(255,248,230,0)");st.addColorStop(.5,`rgba(255,250,240,${.85*Math.min(k,1)})`);st.addColorStop(1,"rgba(255,248,230,0)");
  x.fillStyle=st;x.fillRect(px-len,py-Math.max(.6,R*.004),len*2,Math.max(1.2,R*.008))}
function launchSparks(x,R,ringR,B,age,dur,c,LT){
  const LCo=x.globalCompositeOperation;x.globalCompositeOperation=LT?"source-over":"lighter";
  const top=S0,r0=ringR(top),sx=Math.cos(top)*r0,sy=Math.sin(top)*r0;
  flash(x,sx,sy,R,Math.exp(-age*7)*1.1,c,LT);                                                        // where it starts
  if(B<1&&age>.03){const th=top+B*6.283,r=ringR(th),hx=Math.cos(th)*r,hy=Math.sin(th)*r,s=R*.11,g=x.createRadialGradient(hx,hy,0,hx,hy,s);
    g.addColorStop(0,"rgba(255,255,255,.9)");g.addColorStop(.3,"rgba(255,246,225,.45)");g.addColorStop(1,"rgba(255,240,210,0)");x.fillStyle=g;x.fillRect(hx-s,hy-s,s*2,s*2)} // the head
  const j=age-dur*.86;if(j>0)flash(x,sx,sy,R,1.4*Math.exp(-j*5),c,LT);                               // where it joins
  x.globalCompositeOperation=LCo}
/* Thinking and working: the ring splits into two arcs, the second slightly smaller, turning round each other
 * (the inner dashed ring keeps turning inside). When Orion is done they swing back into one ring, with a soft
 * flash where they join. At no split the two arcs are exactly the two halves of the ring, so the change is seamless.
 * Draws with the ring's current stroke; returns false (and draws nothing) when the ring is whole. */
const RING_WEIGHT=.5;
/* The eclipse at start-up, about the ring's centre: k 0 to 1. */
function eclipse(x,R,k,t){
  x.save();x.globalCompositeOperation="source-over";
  const lw=R*.0325,m=x.createRadialGradient(0,0,R*.2,0,0,R);m.addColorStop(0,`rgba(3,4,10,${.42*k})`);m.addColorStop(.92,`rgba(3,4,10,${.3*k})`);m.addColorStop(1,"rgba(3,4,10,0)");
  x.fillStyle=m;x.beginPath();x.arc(0,0,R-lw/2,0,6.283);x.fill();                                         // the moon
  const b=x.createRadialGradient(0,0,R*.95,0,0,R*1.75);b.addColorStop(0,`rgba(40,58,110,${.32*k})`);b.addColorStop(1,"rgba(40,58,110,0)");
  x.fillStyle=b;x.beginPath();x.arc(0,0,R*1.75,0,6.283);x.arc(0,0,R*.95,0,6.283,true);x.fill();          // the night-blue glow
  x.globalCompositeOperation="lighter";const A=-.698,px=Math.cos(A)*R,py=Math.sin(A)*R,tw=.92+.08*Math.sin(t*1.7);
  x.lineCap="round";x.lineWidth=lw*1.1;x.shadowColor=`rgba(255,240,210,${.7*k})`;x.shadowBlur=R*.05;
  for(let i=0;i<8;i++){const u=(i+.5)/8,w=.32*(1-u);x.strokeStyle=`rgba(255,248,232,${(.16*k).toFixed(3)})`;x.beginPath();x.arc(0,0,R,A-w,A+w);x.stroke()} // the glint, brightest at the flare, fading along the ring
  x.shadowBlur=0;
  const f=x.createRadialGradient(px,py,0,px,py,R*.3);f.addColorStop(0,`rgba(255,250,240,${.95*k*tw})`);f.addColorStop(.22,`rgba(251,238,210,${.55*k*tw})`);f.addColorStop(.55,`rgba(232,207,156,${.12*k})`);f.addColorStop(1,"rgba(232,207,156,0)");
  x.fillStyle=f;x.fillRect(px-R*.3,py-R*.3,R*.6,R*.6);                                                       // the flare
  x.translate(px,py);x.rotate(A+Math.PI/2+.52);const ry=x.createLinearGradient(-R*.45,0,R*.45,0);ry.addColorStop(0,"rgba(255,244,220,0)");ry.addColorStop(.5,`rgba(255,248,234,${.6*k})`);ry.addColorStop(1,"rgba(255,244,220,0)");
  x.fillStyle=ry;x.fillRect(-R*.45,-.6,R*.9,1.2);                                                           // one fine ray
  x.fillStyle=`rgba(255,250,240,${k})`;x.beginPath();x.arc(0,0,Math.max(1.6,R*.014),0,6.283);x.fill();x.restore()}
const SPLIT={a:-1.5708,ph:0,last:0,peak:0,flashT:-1};
/* How Orion waits (16 Dec, option C chosen from the mock-up): "moons": the ring stays whole and still while you pause
   and while Orion thinks or works; only the three moons move, spreading out evenly and circling the ring. "split" is
   the old way (the pause line, then the ring splitting into two turning arcs), kept for comparison. */
const RING_WAIT="moons";
function splitRing(x,R,cur,t,c,LT){
  if(RING_WAIT!=="split")return false;
  const sp=Math.min(1,Math.max(0,cur.think+Math.min(1,cur.work))),dt=Math.min(.05,Math.max(0,t-SPLIT.last));SPLIT.last=t;
  if(sp>SPLIT.peak)SPLIT.peak=sp;
  if(sp<.04){if(SPLIT.peak>.6){SPLIT.flashT=t;SPLIT.peak=0}SPLIT.ph=0;return false}
  const w=Math.min(2,cur.work);SPLIT.a+=dt*(1.1+.9*w);SPLIT.ph-=dt*(2.4+1.4*w);
  const L=Math.PI*(1-.36*sp),a1=SPLIT.a,a2=SPLIT.a+Math.PI+sp*SPLIT.ph,r2=R*(1-.075*sp);
  x.lineCap="round";x.beginPath();x.arc(0,0,R,a1,a1+L);x.stroke();x.beginPath();x.arc(0,0,r2,a2,a2+L);x.stroke();return true}
/* Orion's three moons: tiny rings on the outer track. Each has its own speed; what they do shows the state.
 * Resting: a slow drift at three speeds. Listening: they gather at the top and swell with the voice. Thinking: they
 * chase round. Working: faster on a tighter track (faster still working harder). Speaking: they pulse with the words.
 * Waiting for your OK: they stop together at the top. Asleep: side by side, still and dim. */
const MOON={a:[1.9,3.6,5.2],last:0,g:0,spd:1,rad:1,al:1,ev:0,lead:0};
function moons(x,R,ar,S,cur,a,t,B,LT,c){
  const dt=Math.min(.05,Math.max(0,t-MOON.last));MOON.last=t;
  const st={idle:[1,0,1,1],listening:[1,1,1,1],thinking:[1.6,0,1,RING_WAIT==="moons"?1:.8],working:[2.2,0,1,.8],working_harder:[2.8,0,1,.8],speaking:[2.2,0,1,1],confirm:[0,1,1,1],sleeping:[0,1,1,.35],error:[1,0,1,1]}[S]||[1,0,1,1];
  const k=1-Math.exp(-dt*3);MOON.spd+=(st[0]-MOON.spd)*k;MOON.g+=(st[1]-MOON.g)*k;MOON.rad+=(st[2]-MOON.rad)*k;MOON.al+=(st[3]-MOON.al)*k;
  const base=[.05,.08,.12],home=S==="sleeping"?[-2.5,-2.38,-2.26]:[-1.75,-1.57,-1.39];
  const lw=Math.max(1.2,R*.008);x.lineWidth=lw;
  /* waiting (RING_WAIT "moons"): thinking or working, they spread out a third of the way round from each other and
     circle the ring together, faster the harder Orion works */
  const busy=RING_WAIT==="moons"&&(S==="thinking"||S==="working"||S==="working_harder"),orbit={thinking:1.25,working:1.8,working_harder:2.4}[S]||0;
  MOON.ev+=((busy?1:0)-MOON.ev)*k;
  if(busy&&MOON.ev<.05)MOON.lead=MOON.a[0];
  MOON.lead+=orbit*dt;
  for(let i=0;i<3;i++){
    MOON.a[i]+=base[i]*MOON.spd*dt*(1-MOON.ev);
    if(MOON.ev>.01){let d=MOON.lead+i*2.0944-MOON.a[i];d=Math.atan2(Math.sin(d),Math.cos(d));MOON.a[i]+=d*Math.min(1,dt*3)*MOON.ev+orbit*dt*MOON.ev}
    if(MOON.g>.01){let d=home[i]-MOON.a[i];d=Math.atan2(Math.sin(d),Math.cos(d));MOON.a[i]+=d*Math.min(1,dt*2.4)*MOON.g}
    const an=MOON.a[i],r=ar*MOON.rad,px=Math.cos(an)*r,py=Math.sin(an)*r;
    const swell=S==="listening"?.35*(cur.heard||0)+.15*(1-(cur.pz||0))*Math.sin(t*3+i):S==="speaking"?.6*a*(.6+.4*Math.sin(t*9+i*2)):0;
    const rr=Math.max(3,R*.026)*(1+swell),al=(.62+.2*Math.sin(t*1.3+i*2))*B*cur.gm*MOON.al;
    x.strokeStyle=LT?rgba(c,al):`rgba(255,250,240,${al})`;x.shadowColor=LT?"rgba(0,0,0,0)":rgba(c,.9*al);x.shadowBlur=LT?0:rr*2;
    x.beginPath();x.arc(px,py,rr,0,6.283);x.stroke()}
  x.shadowBlur=0}
function speakingRing(x,R,ringR,SR,a,c,t,LT,LC){
  if(SR==="natural"||SR==="blend"){
    if(SR==="blend"){mist(x,R,ringR,a,c,t,LC);
      if(a<.14)rip.low=true;else if(rip.low&&a>.32&&!RM){rip.low=false;rip.list.push(t)}
      rip.list=rip.list.filter(t0=>t-t0<1.8);x.globalCompositeOperation=LC;
      for(const t0 of rip.list){const ph=(t-t0)/1.8;x.strokeStyle=rgba(c,.6*Math.pow(1-ph,1.5));x.lineWidth=Math.max(1,R*.022*(1-ph*.7));x.beginPath();x.arc(0,0,R*(1.03+ph*.45),0,6.283);x.stroke()}}
    if(LT)return;x.globalCompositeOperation="lighter";x.strokeStyle=`rgba(255,255,255,${.45*a})`;x.lineWidth=Math.max(1,R*.008);x.beginPath();
    for(let i=0;i<=200;i++){const th=-1.5708+i/200*6.283,r=ringR(th);i?x.lineTo(Math.cos(th)*r,Math.sin(th)*r):x.moveTo(Math.cos(th)*r,Math.sin(th)*r)}x.closePath();x.stroke();
    x.globalCompositeOperation="source-over";return}
  if(SR==="sharp"){if(LT)return;x.globalCompositeOperation="lighter";x.strokeStyle=`rgba(255,255,255,${.5*a})`;x.lineWidth=Math.max(1,R*.009);x.beginPath();
    for(let i=0;i<=160;i++){const th=-1.5708+i/160*6.283,r=ringR(th);i?x.lineTo(Math.cos(th)*r,Math.sin(th)*r):x.moveTo(Math.cos(th)*r,Math.sin(th)*r)}x.closePath();x.stroke()}
  else if(SR==="particles"){x.globalCompositeOperation=LC;const n=460;
    for(let i=0;i<n;i++){const h=Math.sin(i*12.9898)*43758.5453,f=h-Math.floor(h),h2=Math.sin(i*78.233)*12345.678,f2=h2-Math.floor(h2);
      const th=i/n*6.283+t*.05,d=Math.sin(t*(1.1+f*2)+f2*6.283)*.5+.5,off=(f2-.5)*2*R*(.015+.15*a*d),r=ringR(th)+off,al=Math.max(0,1-Math.abs(off)/(R*.19));
      x.fillStyle=rgba(c,(.3+.6*f)*(.35+.65*a)*al);x.beginPath();x.arc(Math.cos(th)*r,Math.sin(th)*r,Math.max(.8,R*(.005+.007*f)),0,6.283);x.fill()}}
  else{x.globalCompositeOperation=LC;for(let k=0;k<3;k++){const ph=(t*.45+k/3)%1;x.strokeStyle=rgba(c,.9*Math.pow(1-ph,1.4)*a);x.lineWidth=Math.max(1.2,R*.028*(1-ph*.6));x.beginPath();x.arc(0,0,R*(1.04+ph*.5),0,6.283);x.stroke()}}
  x.globalCompositeOperation="source-over"}
/* Mist (Combined): a soft haze along the line and many faint specks that drift out from it and fade,
 * spreading further when Orion speaks louder. */
function mist(x,R,ringR,a,c,t,LC){x.globalCompositeOperation=LC;
  const line=()=>{x.beginPath();for(let i=0;i<=120;i++){const th=i/120*6.283,r=ringR(th);i?x.lineTo(Math.cos(th)*r,Math.sin(th)*r):x.moveTo(Math.cos(th)*r,Math.sin(th)*r)}x.closePath()};
  for(const[w,al]of[[.08,.16],[.18,.095],[.32,.055]]){x.strokeStyle=rgba(c,al*a);x.lineWidth=R*w*(.7+.6*a);line();x.stroke()}
  const n=RM?0:LITE?300:900;
  for(let i=0;i<n;i++){const h=Math.sin(i*12.9898)*43758.5453,f=h-Math.floor(h),h2=Math.sin(i*78.233)*12345.678,f2=h2-Math.floor(h2);
    const life=(t*(.18+.22*f)+f2)%1,th=i/n*6.283+f*.05+t*.02*(f2-.5),dir=f2<.5?-1:1,off=dir*life*R*(.04+.3*a*(.5+f)),r=ringR(th)+off;
    const al=Math.sin(Math.PI*life)*(.34+.6*f)*a;if(al<.01)continue;
    x.fillStyle=rgba(c,al);x.beginPath();x.arc(Math.cos(th)*r,Math.sin(th)*r,Math.max(.7,R*(.004+.006*f)),0,6.283);x.fill()}}
/* how far the O reaches, as a multiple of its radius: the outer arcs, plus room for breathing, the
 * spring of a state change and the depth shift. The O is sized so this always fits on screen. */
/* Compromised (ui/rogue-orb.js): get().rogue is how far it has taken over (0..1). Part-way, Orion's own ring fades
 * out under it; fully, only the red rings and the eye are drawn, a little larger than the ring. */
const ROGUE=createRoguePainter(),ROGUE_SIZE=1.12;
function orb(o,R,t,small,cf){
  const g=get(),k=small?0:Math.max(0,Math.min(1,g.rogue||0));
  if(k<1)orbNormal(o,R,t,small,cf);
  if(!small&&g.wink>0){const x=o.ctx,cy=o.H*(cf||.5),w=g.wink;x.save();x.globalCompositeOperation="source-over";x.fillStyle=`rgba(255,42,31,${w})`;
    x.shadowColor="rgba(255,42,31,1)";x.shadowBlur=R*.08;x.beginPath();x.arc(o.W/2,cy-R,Math.max(2,R*.024),0,6.283);x.fill();x.restore()} // …for now
  if(k<=0)return;
  const x=o.ctx,cx=o.W/2,cy=o.H*(cf||.5);
  if(k<1){x.save();x.setTransform(1,0,0,1,0,0);x.globalCompositeOperation="destination-out";x.fillStyle=`rgba(0,0,0,${k})`;x.fillRect(0,0,x.canvas.width,x.canvas.height);x.restore()}
  else x.clearRect(0,0,o.W,o.H);
  const br=g.reduce?1:1+.012*Math.sin(t*.82);
  x.save();x.translate(cx,cy);x.scale(br,br);
  ROGUE.draw(x,R*ROGUE_SIZE,t,{S:g.S,amp:g.cur.amp,mouse:g.mouse,k:g.boot*k,reduce:g.reduce,onStep:g.rogueStep});
  x.restore()}
function orbNormal(o,R,t,small,cf){
  const{P,cur,boot,bootAge=99,bootDur=1,bootStart=-1.5708,S,stg,mouse,breath,light,tone,streak,speakRing,reduce,lite,pt}=get();PT=pt||PT_ON;RM=reduce;LITE=!!lite;S0=bootStart;
  const LT=light&&!small,LC=LT?"source-over":"lighter",x=o.ctx,cx=o.W/2,cy=o.H*(cf||.5),c=LT?cur.c.map(v=>v*.6):cur.c,a=cur.amp,g=P.glow*cur.gm,B=boot,wk=cur.work;
  x.clearRect(0,0,o.W,o.H);
  if(!small){
    if(P.theme==="constellation"){const s=Math.min(o.W*.5,o.H*1.05),ox=cx-s*.6,oy=cy-s*.5;x.strokeStyle=rgba(c,.07*B);x.lineWidth=1;x.beginPath();
    ORL.forEach(([i,j])=>{x.moveTo(ox+ORI[i][0]*s*1.2,oy+ORI[i][1]*s);x.lineTo(ox+ORI[j][0]*s*1.2,oy+ORI[j][1]*s)});x.stroke();
    ORI.forEach(([u,v],i)=>{x.fillStyle=rgba([235,238,255],(.25+.2*Math.sin(t*1.3+i))*B);x.beginPath();x.arc(ox+u*s*1.2,oy+v*s,i>2&&i<6?1.8:1.4,0,6.283);x.fill()})}
    const sa=1-Math.min(1,cur.face||0);/* the line fades while the clock shows in the O */
    if(streak&&!LT&&S!=="sleeping"&&sa>.01){const lg=x.createLinearGradient(0,0,o.W,0);lg.addColorStop(0,rgba(c,0));lg.addColorStop(.5,`rgba(255,255,255,${.7*B*cur.gm*sa})`);lg.addColorStop(1,rgba(c,0));x.fillStyle=lg;x.fillRect(o.W*.08,cy-1,o.W*.84,2);x.globalAlpha=.35*B*sa;x.fillRect(0,cy-5,o.W,10);x.globalAlpha=1}
  }
  const sg=small||RM?stage(99):stage(performance.now()/1000-stg.at),pl=small||RM?parallax(0,0,R):parallax(mouse.x,-mouse.y,R);
  const br=(1+.012*Math.sin(t*1.3)+a*.03)*sg.ring;
  x.save();x.translate(cx,cy);x.scale(br,br);
  x.save();x.translate(pl.glow[0],pl.glow[1]);
  const glow=x.createRadialGradient(0,0,R*.5,0,0,R*1.9);glow.addColorStop(0,rgba(c,.16*g*B*sg.glow));glow.addColorStop(1,rgba(c,0));
  x.fillStyle=glow;x.fillRect(-R*2,-R*2,R*4,R*4);x.restore();
  x.globalCompositeOperation=LC;
  if(!small&&P.hud){x.save();x.translate(pl.ticks[0],pl.ticks[1]);const ha=.32*B*cur.gm*sg.tickAlpha,tr=R*1.3*sg.tickScale,rot=(P.clockTicks?-1.5708:t*.03)+sg.tickTurn;x.strokeStyle=rgba(c,ha);x.lineWidth=1;x.beginPath();
    for(let i=0;i<120;i++){const an=rot+i/120*6.283,l=i%30===0?R*.09:i%10===0?R*.05:R*.025;x.moveTo(Math.cos(an)*tr,Math.sin(an)*tr);x.lineTo(Math.cos(an)*(tr+l),Math.sin(an)*(tr+l))}x.stroke();
    /* clock: the hour and the minute picked out on the ticks, quietly */
    if(P.clockTicks)clockMarks(new Date()).forEach(([an,len,w,al])=>{const q=rot+an;x.strokeStyle=`rgba(255,255,255,${al*B*cur.gm*sg.tickAlpha})`;x.lineWidth=Math.max(1,R*w);x.lineCap="round";
      x.beginPath();x.moveTo(Math.cos(q)*tr,Math.sin(q)*tr);x.lineTo(Math.cos(q)*(tr+R*len),Math.sin(q)*(tr+R*len));x.stroke();x.lineCap="butt"});x.lineWidth=1;
    const ar=R*1.46,a0=-t*.06+1;x.strokeStyle=rgba(c,ha*.8);x.beginPath();x.arc(0,0,ar,a0,a0+1.9);x.stroke();x.beginPath();x.arc(0,0,ar,a0+3.3,a0+4.1);x.stroke();
    moons(x,R,ar,S,cur,a,t,B,LT,c);x.restore()}
  const n=small||PT.sparks?Math.floor((small?70:LITE?Math.min(P.halo,150):P.halo)*B*cur.gm):0,rot=t*.25*cur.spin*P.spin;
  /* sparkles: drawn in towards the ring while Orion listens, streaming out while it speaks */
  const inF=small?0:cur.listen,outF=small||S!=="speaking"?0:Math.min(1,a*1.6);
  x.save();x.translate(pl.sparks[0],pl.sparks[1]);
  /* grouped by brightness (12 steps, too fine to see) and filled once per group: a dozen fills a frame, not hundreds */
  const SB=12,bins=SPARK_BINS;for(let k=0;k<SB;k++)bins[k]=null;
  for(let i=0;i<n;i++){const p=pool[i],an=p.a+rot*p.v,fl=sparkFlow(t,p,inF,outF),r=R*(1.3+p.o*(.07+a*.08+wk*.05)+fl.dr+sg.burst*(.4+p.o*.3)),tw=.4+.6*Math.sin(t*2.4+p.p)**2;
    const al=tw*fl.al;if(al<=.004)continue;const k=Math.min(SB-1,Math.floor(al*SB)),px=Math.cos(an)*r,py=Math.sin(an)*r,rr=p.sz*Math.max(R/140,.45);
    const b=bins[k]||(bins[k]=new Path2D());b.moveTo(px+rr,py);b.arc(px,py,rr,0,6.283)}
  for(let k=0;k<SB;k++)if(bins[k]){x.fillStyle=rgba(c,.55*(k+.5)/SB);x.fill(bins[k])}
  x.restore();
  if(cur.listen>.02){const ph=(t*.7)%1;x.strokeStyle=rgba([255,255,255],.35*(1-ph)*cur.listen);x.lineWidth=Math.max(1,R*.015);x.beginPath();x.arc(0,0,R*(1+ph*.55),0,6.283);x.stroke()}
  if((cur.mic??cur.listen)>.02){
    /* listening: a small mic in the middle of the O, so you can always see it is hearing you */
    const s=R*.13;x.save();x.globalCompositeOperation="source-over";x.globalAlpha=Math.min(1,cur.mic??cur.listen)*(.8+.2*(cur.heard||0));const sc=1+.08*(cur.heard||0);x.scale(sc,sc);x.strokeStyle=LT?rgba(c,1):"#fff";
    x.shadowColor=LT?"rgba(0,0,0,0)":rgba(c,.9);x.shadowBlur=s*.6;x.lineWidth=Math.max(1.5,s*.15);x.lineCap="round";
    x.beginPath();x.roundRect(-s*.3,-s*.95,s*.6,s*1.15,s*.3);x.stroke();x.beginPath();x.arc(0,-s*.12,s*.58,.12,Math.PI-.12);x.stroke();
    x.beginPath();x.moveTo(0,s*.46);x.lineTo(0,s*.82);x.stroke();x.restore()}
  if(cur.conf>.02){const ph=(t*.45)%1;x.strokeStyle=rgba(c,.5*(1-ph)*cur.conf);x.lineWidth=Math.max(1.5,R*.03);x.beginPath();x.arc(0,0,R*(1.05+ph*.35),0,6.283);x.stroke()}
  const cg=x.createConicGradient?x.createConicGradient(t*.4*cur.spin*P.spin,0,0):null;
  /* light themes: deeper shading with bright, near-white highlights, slowly turning (option 3, chosen from mock-ups;
     it replaces the moving light there, which could only show as a dark smudge on a pale ring) */
  if(cg&&LT){cg.addColorStop(0,rgba(c,1));cg.addColorStop(.18,tone.lo);cg.addColorStop(.32,tone.peak||tone.hi);cg.addColorStop(.45,rgba(c,1));cg.addColorStop(.6,tone.lo);cg.addColorStop(.72,rgba(c,.9));cg.addColorStop(.84,tone.peak2||tone.peak||tone.hi);cg.addColorStop(1,rgba(c,1))}
  /* dark themes: the same deeper shading, darker bands in the ring's own colour (option A, chosen from mock-ups) */
  else if(cg){const lo=rgba(c.map(v=>v*.5),1);cg.addColorStop(0,rgba(c,1));cg.addColorStop(.18,lo);cg.addColorStop(.32,"#ffffff");cg.addColorStop(.45,rgba(c,1));cg.addColorStop(.6,lo);cg.addColorStop(.72,rgba(c,.9));cg.addColorStop(.84,"#fffdf6");cg.addColorStop(1,rgba(c,1))}
  x.globalCompositeOperation="source-over";
  const fl=cur.err>.05?(Math.sin(t*31)>.2?1:.45):1;
  x.globalAlpha=(.35+.65*cur.gm)*fl;
  x.shadowColor=LT?tone.shadow:rgba(c,.9);x.shadowBlur=(LT?8:small?10:34)*g*(1+a*.6);
  x.strokeStyle=cg||rgba(c,1);/* the ring's shape: one function, so the line and its highlight always agree */
  const SR=small?"sharp":speakRing,NAT=SR==="natural"||SR==="blend",sw=RM?0:SR==="natural"?a*R*.075:SR==="blend"?a*R*.06:SR==="sharp"?a*R*.032:SR==="particles"?a*R*.01:0;
  const ringR=NAT?th=>R+sw*naturalWave(th,t)
    :SR==="sharp"?th=>R+sw*(Math.sin(th*3+t*2.4)*.6+Math.sin(th*5-t*3.3)*.4)
    :SR==="particles"?th=>R+sw*(Math.sin(th*4+t*3)*.6+Math.sin(th*7-t*4)*.4):()=>R*(1+.018*a);
  if(SR==="particles")x.globalAlpha*=1-.6*a;
  /* the ring's weight: half what it was (16 Dec, the user's wish), so it matches the Halo lettering's own line, in every state */
  x.lineWidth=R*(.065-(SR==="sharp"||NAT?.018:SR==="particles"?.02:0)*a+cur.conf*.012*Math.sin(t*5))*(small?1:RING_WEIGHT);
  if(cur.err>.05)x.setLineDash([R*.9,R*.22]);
  const seg=Math.max(2,Math.round(160*B));if(B<1)x.lineCap="round";/* the ring's shape, drawn on ctx x (the glow pass draws it once more, on the half-size glow canvas) */
  const shape=x=>{x.beginPath();
  if(NAT&&!small&&a>.01&&B>=1&&cur.err<=.05&&!RM&&cur.think+cur.work<.04){const hw=x.lineWidth/2,N=200,pt=(i,sg)=>{const th=-1.5708+i/N*6.283,r=ringR(th)+sg*hw*naturalWidth(th,t,a);return[Math.cos(th)*r,Math.sin(th)*r]};
    x.fillStyle=x.strokeStyle;x.beginPath();for(let i=0;i<=N;i++){const[u,v]=pt(i,1);i?x.lineTo(u,v):x.moveTo(u,v)}x.closePath();
    for(let i=N;i>=0;i--){const[u,v]=pt(i,-1);i===N?x.moveTo(u,v):x.lineTo(u,v)}x.closePath();x.fill("evenodd")}
  else if(!small&&B>=1&&splitRing(x,R,cur,t,c,LT)){}
  else{for(let i=0;i<=seg;i++){const th=S0+i/160*6.283,r=ringR(th);i?x.lineTo(Math.cos(th)*r,Math.sin(th)*r):x.moveTo(Math.cos(th)*r,Math.sin(th)*r)}
  if(B>=1)x.closePath();x.stroke()}};
  /* The glow: drawn at half resolution (it is a soft blur, so it looks the same) and laid under the ring;
   * a big canvas blur every frame was the costliest thing Orion drew. */
  if(!small&&!PT.glow)x.shadowBlur=0;
  if(!small&&x.shadowBlur>0&&glowPass(x,shape))x.shadowBlur=0;
  shape(x);x.shadowBlur=0;x.setLineDash([]);x.globalAlpha=1;x.lineCap="butt";
  /* the start-up eclipse: while the name shows (cur.name), a darker moon inside the ring, a faint night-blue glow round it
     and a warm flare at the top right, like the icon (agreed from the mock-up, 16 Dec); not on light themes */
  {const ek=small||LT?0:(cur.name||0)*B*B;if(ek>.01)eclipse(x,R,ek,t)}
  /* the pause line: the moment you pause, a faint line travels round just inside the ring over the end pause (cur.pz, 0 to 1),
     so you can see the answer is coming; it pulls back if you carry on (agreed from the mock-up, 9 Dec) */
  if(!small&&RING_WAIT==="split"&&cur.pz>.005&&cur.pzA>.01){const al=cur.pzA,end=-1.5708+cur.pz*6.283,rr=R*.9;x.save();x.globalCompositeOperation=LC;x.lineCap="round";
    x.strokeStyle=LT?rgba(c.map(v=>v*.55),.55*al):`rgba(255,252,244,${.62*al})`;x.lineWidth=Math.max(1.2,R*.013);x.shadowColor=LT?"rgba(0,0,0,0)":rgba(c,.8*al);x.shadowBlur=LT?0:R*.04;
    x.beginPath();x.arc(0,0,rr,-1.5708,end);x.stroke();
    x.fillStyle=LT?rgba(c.map(v=>v*.5),.8*al):`rgba(255,255,255,${.85*al})`;x.beginPath();x.arc(Math.cos(end)*rr,Math.sin(end)*rr,Math.max(1.5,R*.014),0,6.283);x.fill();x.restore()}
  if(!small&&!RM&&bootAge<bootDur+.7)launchSparks(x,R,ringR,B,bootAge,bootDur,c,LT);
  if(!small&&SPLIT.flashT>-1&&t-SPLIT.flashT<1.2){const k=Math.exp(-(t-SPLIT.flashT)*4.5);for(const [an,m] of [[SPLIT.a+Math.PI,1.2],[SPLIT.a,.7]])flash(x,Math.cos(an)*R,Math.sin(an)*R,R,m*k,c,LT)}
  if(!small&&a>.02&&B>=1)speakingRing(x,R,ringR,SR,a,c,t,LT,LC);
  x.globalCompositeOperation=LC;
  x.save();x.translate(pl.inner[0],pl.inner[1]);
  x.lineWidth=Math.max(1,R*.014);x.strokeStyle=rgba(c,(.45+.3*cur.think)*B*cur.gm*sg.innerAlpha*(1-(cur.name||0)));
  const still=RING_WAIT==="moons"; // option C: nothing turns while Orion waits but the moons
  if(cur.think>.02){x.setLineDash([R*.22,R*.12]);x.lineDashOffset=still?0:-t*R*1.2}
  x.beginPath();x.arc(0,0,R*.8*sg.inner,0,6.283);x.stroke();x.setLineDash([]);
  if(cur.think>.02){x.strokeStyle=rgba(c,.35*cur.think*sg.innerAlpha);x.setLineDash([R*.06,R*.1]);x.lineDashOffset=still?0:t*R*.8;x.beginPath();x.arc(0,0,R*.68*sg.inner,0,6.283);x.stroke();x.setLineDash([])}
  x.restore();
  if(wk>.02&&RING_WAIT==="split"){const k=wk>1.5?3:2,tr=R*1.13;x.strokeStyle=rgba(c,.18*Math.min(wk,1));x.lineWidth=Math.max(1,R*.01);x.beginPath();x.arc(0,0,tr,0,6.283);x.stroke();
    x.strokeStyle=rgba([255,255,255],.8*Math.min(wk,1));x.lineWidth=Math.max(1.2,R*(.025+.01*wk));x.lineCap="round";
    for(let i=0;i<k;i++){const a0=t*(1.4+wk*1.3)+i*6.283/k,len=.5+.25*Math.sin(t*2+i);x.beginPath();x.arc(0,0,tr,a0,a0+len);x.stroke()}x.lineCap="butt"}
  /* the light that travels round the ring: a soft pulse (chosen over the angled bar, which showed every frame's jump on
     slower computers). It fades in, drifts a short way round and fades out, then comes again a few seconds later
     somewhere else, so there is no one point to follow. It steps back while Orion speaks. */
  if(B>=1&&cur.gm>.5&&(small||PT.light)&&!LT){const hl=small?1:1-.8*Math.min(1,breath*1.8),P0=4.6,k=Math.floor(t/P0),p=(t/P0)%1,
      env=Math.pow(Math.sin(Math.PI*Math.min(1,p*1.15)),2)*hl;
    if(env>.01){const a0=((Math.sin(k*12.9898)*43758.5453)%1+1)%1*6.2832,hd=a0+p*.9,T=6.2832,cc=c.map(Math.round).join(","),core="255,252,244";
      x.save();x.globalCompositeOperation="lighter";
      /* kept on the ring itself: nothing of the glint spills past its edges as a fuzzy ball (the user's choice) */
      if(!small){const e=R*.045+sw;x.beginPath();x.arc(0,0,R+e,0,T);x.arc(0,0,Math.max(1,R-e),0,T,true);x.clip()}
      /* a soft arc of light behind the head, along the ring (a conic gradient: no edges to jump) */
      const sweep=(span,ahead,wid,al,col)=>{const g=x.createConicGradient(hd-span,0,0),f=span/T,fa=Math.min(.49,(span+ahead)/T);
        g.addColorStop(0,`rgba(${col},0)`);g.addColorStop(f*.55,`rgba(${col},${al*.35})`);g.addColorStop(f,`rgba(${col},${al})`);g.addColorStop(fa,`rgba(${col},0)`);g.addColorStop(1,`rgba(${col},0)`);
        x.strokeStyle=g;x.lineWidth=wid;x.beginPath();x.arc(0,0,ringR(hd),0,T);x.stroke()};
      sweep(.8,.22,R*.18,.45*env,cc);sweep(.45,.14,R*.07,.7*env,core);
      const r=ringR(hd),px=Math.cos(hd)*r,py=Math.sin(hd)*r,rad=R*.26,g=x.createRadialGradient(px,py,0,px,py,rad);
      g.addColorStop(0,`rgba(${core},${.85*env})`);g.addColorStop(.35,`rgba(${cc},${.38*env})`);g.addColorStop(1,`rgba(${cc},0)`);x.fillStyle=g;x.fillRect(px-rad,py-rad,rad*2,rad*2);
      x.restore()}}
  x.restore();
}
return {draw:orb,steps:ring};
}
