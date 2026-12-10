/* Orion compromised (the Compromised theme, agreed from the mock-up 10 Dec): drawn in place of the ring.
 * Three glowing red arcs that lock round in mechanical steps, a ring of sixty ticks whose bright patch turns to
 * face you, an inner dashed ring turning the other way, three red moons that stop dead and reverse, and in the
 * centre a grid of red LEDs forming an eye: it follows the pointer in quick jumps like a real eye, looks about by
 * itself when you are still, blinks, and brightens with the voice. What it does shows the state:
 * listening, the pupil opens wide; thinking or working, the arcs and ticks race and the pupil narrows;
 * waiting for your OK, it stares; asleep, the eye closes to a slit. No flashes: everything eases.
 *
 * createRoguePainter() → { draw(x, R, t, v), clunk }
 *   x: a 2D context already translated to the centre; R: the ring's radius;
 *   v: { S (state), amp (voice level 0..1), mouse {x, y} (-1..1, y up), k (0..1: how far the eye has woken),
 *        reduce, onStep() (a step of the arcs, for its sound) } */
const RED=[255,42,31],DIM=[90,14,10];
const rgba=(c,a)=>`rgba(${c[0]|0},${c[1]|0},${c[2]|0},${Math.max(0,Math.min(1,a))})`;
const lerp=(a,b,k)=>a+(b-a)*k,clamp=(v,a,b)=>Math.max(a,Math.min(b,v));

export function createRoguePainter(){
  const st={last:0,step:{from:0,to:0,t0:-9},scan:0,spin:0,gaze:{x:0,y:0,tx:0,ty:0,at:0},mouse:{x:9,y:9,at:-99},
    lid:1,blinkAt:4,blinkEnd:0,pupil:1,moons:[0,2.1,4.2].map(a=>({a,v:.4,tv:.4}))};

  function draw(x,R,t,v){
    const dt=Math.min(.05,Math.max(0,t-st.last));st.last=t;
    const S=v.S,k=clamp(v.k??1,0,1),busy=S==="thinking"||S==="working"||S==="working_harder",asleep=S==="sleeping",RM=!!v.reduce;
    const now=t;
    // the pointer: noticed when it moves
    if(v.mouse&&(Math.abs(v.mouse.x-st.mouse.x)>.004||Math.abs(v.mouse.y-st.mouse.y)>.004)){st.mouse.x=v.mouse.x;st.mouse.y=v.mouse.y;st.mouse.at=now}
    const watching=now-st.mouse.at<2.5&&!asleep;
    x.save();x.globalAlpha=k;x.globalCompositeOperation="source-over";

    /* the three arcs: a step every 1.25 s (faster while it works), snapping past and settling back */
    const every=busy?.42:asleep?6:S==="confirm"?3:1.25;
    if(!RM&&now-st.step.t0>every){st.step.from=st.step.to;st.step.to+=Math.PI/6*(Math.random()<.15&&!busy?-1:1);st.step.t0=now;v.onStep?.()}
    const p=clamp((now-st.step.t0)/.28,0,1),ease=1+2.2*Math.pow(p-1,3)+1.2*Math.pow(p-1,2);
    const A=p<1?lerp(st.step.from,st.step.to,ease):st.step.to;
    const glowK=asleep?.35:1;
    x.lineCap="butt";x.shadowColor=rgba(RED,.9*glowK);x.shadowBlur=R*.16;
    x.strokeStyle=rgba(RED,(.95*glowK)*(1+.08*(v.amp||0)));x.lineWidth=R*.07;
    for(let i=0;i<3;i++){const s0=A+i*Math.PI*2/3;x.beginPath();x.arc(0,0,R,s0+.12,s0+Math.PI*2/3-.12);x.stroke()}
    x.shadowBlur=0;
    x.strokeStyle="rgba(8,2,3,.9)";x.lineWidth=Math.max(1.5,R*.008);
    for(let i=0;i<12;i++){const s0=A+i*Math.PI/6;x.beginPath();x.moveTo(Math.cos(s0)*R*.965,Math.sin(s0)*R*.965);x.lineTo(Math.cos(s0)*R*1.035,Math.sin(s0)*R*1.035);x.stroke()}

    /* sixty ticks: the bright patch turns to face the pointer, or sweeps round by itself */
    const pAng=Math.atan2(-st.mouse.y,st.mouse.x);
    st.spin=lerp(st.spin,busy?5:0,1-Math.exp(-dt*2));
    if(watching&&!busy){const d=Math.atan2(Math.sin(pAng-st.scan),Math.cos(pAng-st.scan));st.scan+=d*(1-Math.exp(-dt*6))}
    else if(!RM)st.scan+=dt*(asleep?.1:.6+st.spin);
    for(let i=0;i<60;i++){const an=i/60*Math.PI*2,d=Math.abs(Math.atan2(Math.sin(an-st.scan),Math.cos(an-st.scan))),hi=Math.max(0,1-d/.5)*glowK;
      const r0=R*1.13,r1=R*(1.13+(i%5===0?.08:.045)+hi*.05);x.strokeStyle=rgba(hi>.05?RED:DIM,.35+.65*hi);x.lineWidth=Math.max(1,R*(i%5===0?.01:.006));
      x.beginPath();x.moveTo(Math.cos(an)*r0,Math.sin(an)*r0);x.lineTo(Math.cos(an)*r1,Math.sin(an)*r1);x.stroke()}

    /* the inner dashed ring, turning the other way */
    x.save();x.rotate(RM?0:-t*(.22+(busy?.9:0))-A*.25);x.setLineDash([R*.06,R*.035]);x.strokeStyle=rgba(RED,.55*glowK);x.lineWidth=Math.max(1,R*.018);
    x.beginPath();x.arc(0,0,R*.74,0,Math.PI*2);x.stroke();x.restore();x.setLineDash([]);
    x.strokeStyle=rgba(RED,.28*glowK);x.lineWidth=1;x.beginPath();x.arc(0,0,R*.5,0,Math.PI*2);x.stroke();

    /* the moons: erratic, now and then stopping dead or turning back; gathered at the top while it listens */
    st.moons.forEach((m,i)=>{
      if(!RM&&Math.random()<dt*.5)m.tv=(Math.random()<.25?-1:1)*(Math.random()<.3?0:.3+Math.random()*1.4);
      const tv=asleep?0:S==="listening"?0:busy?2.2:m.tv;m.v=lerp(m.v,tv,1-Math.exp(-dt*3));if(!RM)m.a+=m.v*dt;
      if(S==="listening"){let d=-1.75+i*.18-m.a;d=Math.atan2(Math.sin(d),Math.cos(d));m.a+=d*Math.min(1,dt*2.4)}
      x.fillStyle=rgba(RED,.9*glowK);x.shadowColor=rgba(RED,1);x.shadowBlur=R*.05;
      x.beginPath();x.arc(Math.cos(m.a)*R*.86,Math.sin(m.a)*R*.86,Math.max(2,R*.028),0,Math.PI*2);x.fill();x.shadowBlur=0});

    eye(x,R,now,v,S,watching,busy,asleep,RM);
    x.restore();
  }

  /* the eye: an 11 × 11 grid of red LEDs inside a dark housing */
  function eye(x,R,now,v,S,watching,busy,asleep,RM){
    const N=11,rc=R*.36,sp=rc*2/N,dot=sp*.62,g=st.gaze;
    // where it looks: at you (in quick jumps), straight ahead while it thinks or waits, about the room otherwise
    if(now-g.at>(watching?.11:1.4+Math.random()*2.6)){g.at=now;
      if(busy||S==="confirm"||S==="speaking"&&!watching){g.tx=0;g.ty=.05}
      else if(watching){const m=Math.hypot(st.mouse.x,st.mouse.y),s=clamp(m*1.3,0,1)/(m||1),nx=st.mouse.x*s,ny=-st.mouse.y*s;if(Math.hypot(nx-g.tx,ny-g.ty)>.06){g.tx=nx;g.ty=ny}}
      else if(!RM){const a=Math.random()*Math.PI*2,m=Math.random()<.3?0:.3+Math.random()*.6;g.tx=Math.cos(a)*m;g.ty=Math.sin(a)*m*.7}}
    if(busy&&!RM&&Math.random()<.04){g.tx=(Math.random()-.5)*.5;g.ty=(Math.random()-.5)*.3} // darting while it thinks
    const gk=RM?1:.42;g.x=lerp(g.x,g.tx,gk);g.y=lerp(g.y,g.ty,gk);
    // blinks, now and then a double one; shut while asleep
    if(!RM&&!asleep&&now>st.blinkAt){st.blinkEnd=now+(Math.random()<.25?.55:.16);st.blinkAt=now+4+Math.random()*6}
    const blinking=now<st.blinkEnd&&!((st.blinkEnd-now)>.3&&(st.blinkEnd-now)<.4);
    const lidT=asleep?.12:blinking?0:1;st.lid=lerp(st.lid,lidT,RM?1:.35);
    const pT=S==="listening"?1.45:busy?.7:S==="confirm"?.85:1;st.pupil=lerp(st.pupil,pT,.08);
    const amp=v.amp||0,px=g.x*sp*2.6,py=g.y*sp*2.6,pr=sp*(2.05*st.pupil+amp*.45),dim=asleep?.4:1;
    x.fillStyle="rgba(10,2,2,.88)";x.beginPath();x.arc(0,0,rc*1.12,0,Math.PI*2);x.fill();
    x.strokeStyle=rgba(RED,.18);x.lineWidth=1;x.stroke();
    const gg=x.createRadialGradient(px,py,0,px,py,pr*3.2);gg.addColorStop(0,rgba(RED,.45*st.lid*dim*(.8+.2*amp)));gg.addColorStop(1,rgba(RED,0));
    x.fillStyle=gg;x.beginPath();x.arc(0,0,rc*1.1,0,Math.PI*2);x.fill();
    const lit=new Path2D(),mid=new Path2D(),off=new Path2D(),r=dot/2;
    for(let j=0;j<N;j++)for(let i=0;i<N;i++){
      const lx=-rc+sp*(i+.5),ly=-rc+sp*(j+.5);if(Math.hypot(lx,ly)>rc)continue;
      const d=Math.hypot(lx-px,ly-py);let b=d<pr?(d<pr*.42?.6:1):d<pr+sp*1.6?.32:.06;
      if(Math.abs(ly-py*.4)>rc*st.lid)b=.03;
      (b>.9?lit:b>.2?mid:off).rect(lx-r,ly-r,dot,dot)}
    x.fillStyle=rgba(DIM,.55);x.fill(off);
    x.fillStyle=rgba([255,60,40],.4*dim);x.fill(mid);
    x.shadowColor=rgba(RED,1);x.shadowBlur=dot*1.6*dim;x.fillStyle=rgba([255,Math.round(46+60*amp),32],dim);x.fill(lit);x.shadowBlur=0;
  }
  return {draw};
}
