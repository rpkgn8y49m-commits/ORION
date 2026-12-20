/* Orion compromised (the Compromised theme, agreed from the mock-up 10 Dec): drawn in place of the ring.
 * Three glowing red arcs that lock round in mechanical steps, a ring of sixty ticks whose bright patch turns to
 * face you, an inner dashed ring turning the other way, three red moons that stop dead and reverse, and in the
 * centre an eye (a glass lens with one laser point since 20 Dec; it was a grid of red LEDs): it follows the pointer in quick jumps like a real eye, looks about by
 * itself when you are still, and brightens with the voice (it never blinks). What it does shows the state:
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
    lid:1,blinkAt:4,blinkEnd:0,flickAt:20+Math.random()*40,pupil:1,moons:[0,2.1,4.2].map(a=>({a,v:.4,tv:.4}))};

  function draw(x,R,t,v){
    const dt=Math.min(.05,Math.max(0,t-st.last));st.last=t;
    const S=v.S,k=clamp(v.k??1,0,1),busy=S==="thinking"||S==="working"||S==="working_harder",asleep=S==="sleeping",RM=!!v.reduce;
    const now=t;
    // the pointer: noticed when it moves
    if(v.mouse&&(Math.abs(v.mouse.x-st.mouse.x)>.004||Math.abs(v.mouse.y-st.mouse.y)>.004)){st.mouse.x=v.mouse.x;st.mouse.y=v.mouse.y;st.mouse.at=now}
    const watching=now-st.mouse.at<2.5&&!asleep;
    /* 20 Dec: now and then (every 20 to 60 s) the whole thing flickers for a split second, as if it nearly lost hold */
    let fl=1;if(!RM&&!asleep&&k>.9){if(now>st.flickAt+.16)st.flickAt=now+20+Math.random()*40;else if(now>st.flickAt){const p=(now-st.flickAt)/.16;fl=p<.25||(p>.5&&p<.7)?.15:1}}
    x.save();x.globalAlpha=k*fl;x.globalCompositeOperation="source-over";

    /* the three arcs: a step every 1.25 s (faster while it works), snapping past and settling back */
    const every=busy?.42:asleep?6:S==="confirm"?3:1.25;
    if(!RM&&now-st.step.t0>every){st.step.from=st.step.to;st.step.to+=Math.PI/6*(Math.random()<.15&&!busy?-1:1);st.step.t0=now;v.onStep?.()}
    const p=clamp((now-st.step.t0)/.28,0,1),ease=1+2.2*Math.pow(p-1,3)+1.2*Math.pow(p-1,2);
    const A=p<1?lerp(st.step.from,st.step.to,ease):st.step.to;
    const glowK=asleep?.35:1;
    x.lineCap="butt";x.shadowColor=rgba(RED,.8*glowK);x.shadowBlur=R*.07;
    x.strokeStyle=rgba(RED,(.92*glowK)*(1+.08*(v.amp||0)));x.lineWidth=Math.max(1.5,R*.022); // 20 Dec: a third of the old weight, the user's wish
    for(let i=0;i<3;i++){const s0=A+i*Math.PI*2/3;x.beginPath();x.arc(0,0,R,s0+.12,s0+Math.PI*2/3-.12);x.stroke()}
    x.shadowBlur=0;
    x.strokeStyle="rgba(8,2,3,.9)";x.lineWidth=Math.max(1,R*.006);
    for(let i=0;i<12;i++){const s0=A+i*Math.PI/6;x.beginPath();x.moveTo(Math.cos(s0)*R*.985,Math.sin(s0)*R*.985);x.lineTo(Math.cos(s0)*R*1.015,Math.sin(s0)*R*1.015);x.stroke()}

    /* sixty ticks: the bright patch turns to face the pointer, or sweeps round by itself */
    const pAng=Math.atan2(-st.mouse.y,st.mouse.x);
    st.spin=lerp(st.spin,busy?5:0,1-Math.exp(-dt*2));
    if(watching&&!busy){const d=Math.atan2(Math.sin(pAng-st.scan),Math.cos(pAng-st.scan));st.scan+=d*(1-Math.exp(-dt*6))}
    else if(!RM)st.scan+=dt*(asleep?.1:.6+st.spin);
    for(let i=0;i<60;i++){const an=i/60*Math.PI*2,d=Math.abs(Math.atan2(Math.sin(an-st.scan),Math.cos(an-st.scan))),hi=Math.max(0,1-d/.5)*glowK;
      const r0=R*1.09,r1=R*(1.09+(i%5===0?.05:.028)+hi*.03);x.strokeStyle=rgba(hi>.05?RED:DIM,.25+.6*hi);x.lineWidth=Math.max(.75,R*(i%5===0?.006:.0035));
      x.beginPath();x.moveTo(Math.cos(an)*r0,Math.sin(an)*r0);x.lineTo(Math.cos(an)*r1,Math.sin(an)*r1);x.stroke()}

    /* the inner dashed ring, turning the other way */
    x.save();x.rotate(RM?0:-t*(.22+(busy?.9:0))-A*.25);x.setLineDash([R*.05,R*.04]);x.strokeStyle=rgba(RED,.4*glowK);x.lineWidth=Math.max(.75,R*.007);
    x.beginPath();x.arc(0,0,R*.74,0,Math.PI*2);x.stroke();x.restore();x.setLineDash([]);
    x.strokeStyle=rgba(RED,.28*glowK);x.lineWidth=1;x.beginPath();x.arc(0,0,R*.5,0,Math.PI*2);x.stroke();

    /* the moons: erratic, now and then stopping dead or turning back; gathered at the top while it listens */
    st.moons.forEach((m,i)=>{
      if(!RM&&Math.random()<dt*.5)m.tv=(Math.random()<.25?-1:1)*(Math.random()<.3?0:.3+Math.random()*1.4);
      const tv=asleep?0:S==="listening"?0:busy?2.2:m.tv;m.v=lerp(m.v,tv,1-Math.exp(-dt*3));if(!RM)m.a+=m.v*dt;
      if(S==="listening"){let d=-1.75+i*.18-m.a;d=Math.atan2(Math.sin(d),Math.cos(d));m.a+=d*Math.min(1,dt*2.4)}
      x.fillStyle=rgba(RED,.85*glowK);x.shadowColor=rgba(RED,1);x.shadowBlur=R*.03;
      x.beginPath();x.arc(Math.cos(m.a)*R*.86,Math.sin(m.a)*R*.86,Math.max(1.5,R*.016),0,Math.PI*2);x.fill();x.shadowBlur=0});

    eye(x,R,now,v,S,watching,busy,asleep,RM);
    x.restore();
  }

  /* the eye (20 Dec, the user's wish: realistic, not pixelated): a dark glass lens in a thin housing, a faint iris ring
     and one laser point at the centre of its gaze, white-hot at the core with a red bloom and a fine lens streak.
     Same behaviour as before: it follows you in jumps, looks about, never blinks (the user's wish, 20 Dec),
     opens wide while listening, narrows and darts while thinking, stares for an OK, dims asleep. */
  function eye(x,R,now,v,S,watching,busy,asleep,RM){
    const N=11,rc=R*.36,sp=rc*2/N,dot=sp*.62,g=st.gaze;
    // where it looks: at you (in quick jumps), straight ahead while it thinks or waits, about the room otherwise
    if(now-g.at>(watching?.11:1.4+Math.random()*2.6)){g.at=now;
      if(busy||S==="confirm"||S==="speaking"&&!watching){g.tx=0;g.ty=.05}
      else if(watching){const m=Math.hypot(st.mouse.x,st.mouse.y),s=clamp(m*1.3,0,1)/(m||1),nx=st.mouse.x*s,ny=-st.mouse.y*s;if(Math.hypot(nx-g.tx,ny-g.ty)>.06){g.tx=nx;g.ty=ny}}
      else if(!RM){const a=Math.random()*Math.PI*2,m=Math.random()<.3?0:.3+Math.random()*.6;g.tx=Math.cos(a)*m;g.ty=Math.sin(a)*m*.7}}
    if(busy&&!RM&&Math.random()<.04){g.tx=(Math.random()-.5)*.5;g.ty=(Math.random()-.5)*.3} // darting while it thinks
    const gk=RM?1:.42;g.x=lerp(g.x,g.tx,gk);g.y=lerp(g.y,g.ty,gk);
    // 20 Dec, the user's wish: it never blinks (asleep it only dims)
    st.lid=1;
    const pT=S==="listening"?1.45:busy?.7:S==="confirm"?.85:1;st.pupil=lerp(st.pupil,pT,.08);
    const amp=v.amp||0,px=g.x*rc*.42,py=g.y*rc*.42,dim=asleep?.35:1,lid=Math.max(.04,st.lid),P=st.pupil;
    // the housing: a deep lens with a thin red rim and a faint reflection of the room on the glass
    const hg=x.createRadialGradient(0,0,rc*.2,0,0,rc*1.12);hg.addColorStop(0,"rgba(14,3,4,.96)");hg.addColorStop(.82,"rgba(6,1,2,.97)");hg.addColorStop(1,"rgba(30,4,4,.9)");
    x.fillStyle=hg;x.beginPath();x.arc(0,0,rc*1.12,0,Math.PI*2);x.fill();
    x.strokeStyle=rgba(RED,.35*dim);x.lineWidth=Math.max(.75,R*.004);x.stroke();
    x.strokeStyle=rgba(RED,.12*dim);x.beginPath();x.arc(0,0,rc*.92,0,Math.PI*2);x.stroke();
    x.strokeStyle="rgba(255,235,230,.07)";x.lineWidth=Math.max(1,rc*.05);x.lineCap="round";x.beginPath();x.arc(0,0,rc*.8,Math.PI*1.08,Math.PI*1.42);x.stroke();x.lineCap="butt";
    // the aperture (open: it never blinks)
    x.save();x.beginPath();x.ellipse(0,py*.3,rc*1.05,rc*1.05*lid,0,0,Math.PI*2);x.clip();
    // the iris: a fine glowing ring round the point, wider while it listens, tighter while it thinks
    const ir=rc*(.34*P+amp*.04);
    x.strokeStyle=rgba(RED,.42*dim);x.lineWidth=Math.max(.75,rc*.012);x.shadowColor=rgba(RED,.9);x.shadowBlur=rc*.12;
    x.beginPath();x.arc(px*.6,py*.6,ir,0,Math.PI*2);x.stroke();x.shadowBlur=0;
    x.strokeStyle=rgba(RED,.14*dim);x.beginPath();x.arc(px*.6,py*.6,ir*1.45,0,Math.PI*2);x.stroke();
    // the laser point: red bloom, a white-hot core, a fine horizontal streak as from a lens
    const bl=rc*(.55+.25*P+.3*amp),bg=x.createRadialGradient(px,py,0,px,py,bl);
    bg.addColorStop(0,rgba(RED,.75*dim));bg.addColorStop(.18,rgba(RED,.38*dim));bg.addColorStop(1,rgba(RED,0));
    x.fillStyle=bg;x.beginPath();x.arc(px,py,bl,0,Math.PI*2);x.fill();
    const cr=rc*(.045+.02*P+.03*amp),cg=x.createRadialGradient(px,py,0,px,py,cr*2.2);
    cg.addColorStop(0,`rgba(255,246,240,${dim})`);cg.addColorStop(.45,`rgba(255,120,95,${.9*dim})`);cg.addColorStop(1,rgba(RED,0));
    x.fillStyle=cg;x.beginPath();x.arc(px,py,cr*2.2,0,Math.PI*2);x.fill();
    const sw=rc*(.9+.4*amp),sg=x.createLinearGradient(px-sw,0,px+sw,0);
    sg.addColorStop(0,rgba(RED,0));sg.addColorStop(.5,`rgba(255,170,150,${.5*dim})`);sg.addColorStop(1,rgba(RED,0));
    x.fillStyle=sg;x.fillRect(px-sw,py-Math.max(.5,rc*.006),sw*2,Math.max(1,rc*.012));
    x.restore();
  }
  return {draw};
}
