/* Temporary: the rest of the original app script. Later restructure steps move each part
 * into its own module, then delete this file. Done so far: shaders, state machine. */
import SHADER_COMMON from "./ui/backdrop/shaders/common.js";
import SHADER_SOFT from "./ui/backdrop/shaders/soft.js";
import SHADER_SHARP from "./ui/backdrop/shaders/sharp.js";
import { STATES, statusText } from "./state/states.js";
import { createStateMachine } from "./state/machine.js";

export function startLegacyApp(config){
const $=id=>document.getElementById(id);
const DEF={brain:"hybrid",depth:"delve",tone:"calm",callme:"",wake:"Orion",listen:true,speak:true,theme:"nebular",letter:"match",bgs:1,drift:true,wave:"bars",sound:"chimes",vol:.6,voice:"",rate:1,pitch:1,
  wsize:48,wop:.85,corner:"br",hist:true,glow:1,halo:420,spin:1,size:1,hud:1,
  abil:{calendar:true,files:true,browser:true,home:false,code:true,mail:false,screen:false}};
let P=structuredClone(DEF),msgs=[];
try{const s=JSON.parse(localStorage.getItem(config.storage.settingsKey)||"null");if(s)P={...P,...s,abil:{...DEF.abil,...(s.abil||{})}}}catch(e){}
const save=()=>{try{localStorage.setItem(config.storage.settingsKey,JSON.stringify(P));if(P.hist)localStorage.setItem(config.storage.historyKey,JSON.stringify(msgs));else localStorage.removeItem(config.storage.historyKey)}catch(e){}};
const rgba=(c,a)=>`rgba(${c[0]|0},${c[1]|0},${c[2]|0},${a})`;
const rnd=(a,b)=>a+Math.random()*(b-a),lerp=(a,b,k)=>a+(b-a)*k;
const esc=s=>String(s).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
let offline=false;

/* ---------- sounds (synthesised, no files) ---------- */
let AC=null,OUT=null,REV=null,NOISE=null;
function ac(){if(!AC){try{AC=new (window.AudioContext||window.webkitAudioContext)();
  const comp=AC.createDynamicsCompressor();comp.threshold.value=-18;comp.ratio.value=4;comp.connect(AC.destination);OUT=AC.createGain();OUT.connect(comp);
  const len=Math.floor(AC.sampleRate*2.6),ir=AC.createBuffer(2,len,AC.sampleRate);for(let ch=0;ch<2;ch++){const d=ir.getChannelData(ch);for(let i=0;i<len;i++)d[i]=(Math.random()*2-1)*Math.pow(1-i/len,3.2)}
  const cv=AC.createConvolver();cv.buffer=ir;const pre=AC.createBiquadFilter();pre.type="highpass";pre.frequency.value=300;pre.connect(cv);cv.connect(OUT);REV=pre;
  NOISE=AC.createBuffer(1,AC.sampleRate,AC.sampleRate);const nd=NOISE.getChannelData(0);for(let i=0;i<nd.length;i++)nd[i]=Math.random()*2-1}catch(e){AC=null}}
  if(AC&&AC.state==="suspended")AC.resume().catch(()=>{});return AC}
function bus(t0,dur,v,att,pan,rev){const a=AC,g=a.createGain();g.gain.setValueAtTime(0,t0);g.gain.linearRampToValueAtTime(Math.max(.0002,v*P.vol),t0+att);g.gain.exponentialRampToValueAtTime(.0001,t0+dur);
  let n=g;if(a.createStereoPanner){const p=a.createStereoPanner();p.pan.value=pan||0;g.connect(p);n=p}n.connect(OUT);if(rev){const s=a.createGain();s.gain.value=rev;n.connect(s);s.connect(REV)}return g}
function osc(type,f,t0,dur,dest,det){const o=AC.createOscillator();o.type=type;o.frequency.value=f;if(det)o.detune.value=det;o.connect(dest);o.start(t0);o.stop(t0+dur+.1);return o}
const VO={
  bell(f,t,o){[[1,1,1],[2,.45,.7],[2.76,.32,.5],[4.07,.14,.35],[5.4,.08,.25]].forEach(([m,a,d])=>osc("sine",f*m,t,o.dur*d,bus(t,o.dur*d,o.v*a,.004,o.pan,o.rev)))},
  pluck(f,t,o){osc(o.wave||"triangle",f,t,o.dur,bus(t,o.dur,o.v,.003,o.pan,o.rev));osc("sine",f*2,t,o.dur*.3,bus(t,o.dur*.3,o.v*.25,.003,-(o.pan||0),o.rev))},
  fm(f,t,o){const g=bus(t,o.dur,o.v,.003,o.pan,o.rev),c=osc("sine",f,t,o.dur,g),m=AC.createOscillator(),mg=AC.createGain();m.frequency.value=f*3.5;mg.gain.setValueAtTime(f*2.4,t);mg.gain.exponentialRampToValueAtTime(1,t+o.dur);m.connect(mg);mg.connect(c.frequency);m.start(t);m.stop(t+o.dur)},
  pad(f,t,o){const g=bus(t,o.dur,o.v,.35,o.pan,o.rev),l=AC.createBiquadFilter();l.type="lowpass";l.frequency.setValueAtTime(500,t);l.frequency.linearRampToValueAtTime(1600,t+o.dur*.5);l.Q.value=.7;l.connect(g);[-9,0,8].forEach(d=>osc("sawtooth",f,t,o.dur,l,d))},
  kalimba(f,t,o){osc("sine",f,t,o.dur,bus(t,o.dur,o.v,.002,o.pan,o.rev));osc("sine",f*5.4,t,.12,bus(t,.12,o.v*.2,.001,o.pan,o.rev));const n=AC.createBufferSource(),bp=AC.createBiquadFilter();n.buffer=NOISE;bp.type="bandpass";bp.frequency.value=f*2;bp.Q.value=4;n.connect(bp);bp.connect(bus(t,.05,o.v*.5,.001,o.pan,0));n.start(t);n.stop(t+.06)},
  marimba(f,t,o){osc("sine",f,t,o.dur,bus(t,o.dur,o.v,.002,o.pan,o.rev));osc("sine",f*4,t,o.dur*.18,bus(t,o.dur*.18,o.v*.35,.001,o.pan,o.rev));osc("sine",f*10,t,.03,bus(t,.03,o.v*.1,.001,o.pan,0))},
  air(f,t,o){const n=AC.createBufferSource(),bp=AC.createBiquadFilter();n.buffer=NOISE;n.loop=true;bp.type="bandpass";bp.frequency.value=f;bp.Q.value=18;n.connect(bp);bp.connect(bus(t,o.dur,o.v*3,o.dur*.35,o.pan,o.rev));n.start(t);n.stop(t+o.dur+.1);osc("sine",f,t,o.dur,bus(t,o.dur,o.v*.35,o.dur*.3,-(o.pan||0),o.rev))},
  analog(f,t,o){const g=bus(t,o.dur,o.v,.004,o.pan,o.rev),l=AC.createBiquadFilter();l.type="lowpass";l.Q.value=6;l.frequency.setValueAtTime(5000,t);l.frequency.exponentialRampToValueAtTime(400,t+o.dur*.6);l.connect(g);osc("sawtooth",f,t,o.dur,l,-6);osc("sawtooth",f,t,o.dur,l,7)},
  blip(f,t,o){const g=bus(t,o.dur,o.v,.002,o.pan,o.rev),s=osc("sine",f,t,o.dur,g);s.frequency.setValueAtTime(f*1.02,t);s.frequency.exponentialRampToValueAtTime(f,t+.04)}
};
const EV={wake:[0,4,7,11,14],listen:[12,19],done:[7,12,16],confirm:[0,5,9],error:[6,1],sleep:[14,11,7,4,0]};
const SOUNDS={
  chimes:{n:"Soft chimes",d:"Bell tones with a long soft tail",v:"bell",base:784,gap:.12,dur:1.8,vol:.11,rev:.35},
  spangly:{n:"Spangly chords",d:"Fast sparkling arpeggio, wide and bright",v:"pluck",base:659,gap:.045,dur:1.1,vol:.08,rev:.5,spread:.7,sparkle:1},
  glass:{n:"Glass",d:"Crystal bell, clear and high",v:"fm",base:1046,gap:.1,dur:1.1,vol:.07,rev:.45},
  starlight:{n:"Starlight",d:"Airy shimmer that rises like a breath",v:"air",base:1318,gap:.09,dur:1.6,vol:.06,rev:.7,spread:.5},
  musicbox:{n:"Music box",d:"Tiny high plucks, delicate and sweet",v:"pluck",wave:"sine",base:1568,gap:.09,dur:.9,vol:.08,rev:.3},
  kalimba:{n:"Kalimba",d:"Warm thumb-piano plucks",v:"kalimba",base:523,gap:.1,dur:.9,vol:.12,rev:.25},
  marimba:{n:"Marimba",d:"Soft wooden mallets",v:"marimba",base:392,gap:.08,dur:.7,vol:.14,rev:.2},
  pad:{n:"Warm pad",d:"A slow swelling chord, the calmest",v:"pad",base:262,gap:0,dur:2.2,vol:.035,rev:.5},
  retro:{n:"Retro synth",d:"80s analogue pluck with a filter sweep",v:"analog",base:330,gap:.07,dur:.6,vol:.05,rev:.3,spread:.4},
  minimal:{n:"Minimal",d:"Tiny soft blips, barely there",v:"blip",base:1318,gap:.07,dur:.09,vol:.06,rev:.1,max:2},
  off:{n:"Off",d:"No sounds"}
};
function sfx(ev,set){const k=set||P.sound,Z=SOUNDS[k];if(!Z||k==="off"||!EV[ev])return;const a=ac();if(!a||a.state!=="running")return;
  const t=a.currentTime+.03,notes=EV[ev].slice(0,Z.max||9),soft=ev==="error"||ev==="sleep";
  notes.forEach((s,i)=>{const f=Z.base*2**(s/12),pan=Z.spread?(i/Math.max(1,notes.length-1)-.5)*2*Z.spread:0,o={dur:Z.dur,v:Z.vol*(soft?.8:1),rev:Z.rev,pan,wave:Z.wave};
    VO[Z.v](f,t+i*Z.gap,o);if(Z.sparkle&&!soft)VO.pluck(f*4,t+i*Z.gap+.02,{dur:.3,v:Z.vol*.3,rev:Z.rev,pan:-pan,wave:"sine"})})}

/* ---------- voice (built-in device voices) ---------- */
const SY=window.speechSynthesis||null;let voices=[],vAmp=0;
function loadVoices(){if(!SY)return;const all=SY.getVoices();voices=all.filter(v=>/^en/i.test(v.lang));if(!voices.length)voices=all;
  voices.sort((a,b)=>(b.localService-a.localService)||a.name.localeCompare(b.name));const sel=$("voice");
  sel.innerHTML=voices.length?voices.map(v=>`<option value="${esc(v.name)}">${esc(v.name)} (${esc(v.lang)})</option>`).join(""):`<option value="">No voices found</option>`;
  if(P.voice&&voices.some(v=>v.name===P.voice))sel.value=P.voice;else{const pref=voices.find(v=>/premium|enhanced|natural|neural|siri|samantha|daniel|google uk|aria|jenny|sonia/i.test(v.name));if(pref)sel.value=pref.name}}
if(SY){loadVoices();SY.onvoiceschanged=loadVoices}
addEventListener("pointerdown",()=>{ac();try{if(SY)SY.speak(new SpeechSynthesisUtterance(""))}catch(e){}},{once:true});
const TV={calm:[.95,1],bright:[1.06,1.12],precise:[1.05,.96]};
function say(text,onWord,onEnd,force){if(!SY||(!P.speak&&!force))return false;SY.cancel();const parts=text.match(/[^.!?]+[.!?]*\s*/g)||[text];let off=0,left=parts.length;
  const v=voices.find(x=>x.name===$("voice").value),tv=TV[P.tone]||TV.calm;
  parts.forEach(pt=>{const u=new SpeechSynthesisUtterance(pt.trim()),base=off;let fin=false;if(v)u.voice=v;u.rate=tv[0]*P.rate;u.pitch=tv[1]*P.pitch;u.volume=Math.min(1,.4+P.vol);
    u.onboundary=e=>{vAmp=1;onWord(base+(e.charIndex||0))};u.onstart=()=>{vAmp=1;onWord(base)};u.onend=u.onerror=()=>{if(fin)return;fin=true;if(--left===0)onEnd()};SY.speak(u);off+=pt.length});return true}

/* ---------- states ---------- */
let micT=0;
const ST=STATES;
const M=createStateMachine({config});
let S=M.state,ext=null,statusOverride=null,busy=false,run=0;
const cur={c:[...ST.idle.colour],spin:.15,amp:0,think:0,listen:0,work:0,conf:0,err:0,gm:1};
const lab=s=>statusText(s,{wake:P.wake,reason:M.reason});
/* Draw the current state everywhere it shows. Safe to call any time. */
function renderState(){const s=S,k=ST[s].colour;$("status").textContent=statusOverride||lab(s);$("status").style.color=s==="idle"?"":`rgb(${k})`;
  const r=document.documentElement.style;r.setProperty("--glow",`rgba(${k},${s==="sleeping"?.25:.55})`);r.setProperty("--st",k.join(","));
  document.body.classList.toggle("asleep",s==="sleeping");
  document.querySelectorAll("#dst button[data-s]").forEach(b=>b.classList.toggle("on",b.dataset.s===s));
  const ch=$("chip");ch.textContent=lab(s);ch.classList.toggle("show",s!=="idle");
  $("sleep").classList.toggle("on",s==="sleeping");$("mic").disabled=s==="sleeping";
  const g=$("go"),stopping=busy||s==="speaking";g.classList.toggle("stop",stopping);g.innerHTML=stopping?'<svg class="i" viewBox="0 0 24 24"><rect x="7" y="7" width="10" height="10" rx="2" fill="currentColor"/></svg>':'<svg class="i" viewBox="0 0 24 24"><path d="M5 12h14M13 6l6 6-6 6"/></svg>';
  g.setAttribute("aria-label",stopping?"Stop":"Send")}
/* Ask for a state; the machine decides. Always redraws, so it also refreshes the current state. */
function setState(s){if(!M.go(s))renderState()}
M.on(({from,to,reason})=>{S=to;
  if(from==="listening"){clearTimeout(micT);$("mic").classList.remove("live");$("hint").textContent=""}
  // a time limit or a failure ends whatever was running, so nothing carries on in the background
  if(reason==="timeout"||reason==="default"||reason==="speaking-timeout")abortRun();
  if(reason==="confirm-timeout"){const a=[...msgs].reverse().find(m=>m.w==="ask"&&!m.res);if(a){a.res="Not now";render()}}
  renderState();
  if(to==="listening")sfx("listen");if(to==="confirm")sfx("confirm");if(to==="error")sfx("error")});
// anything that throws while Orion is busy ends in error, then idle
addEventListener("error",()=>{if(S!=="idle"&&S!=="sleeping")M.fail()});
addEventListener("unhandledrejection",()=>{if(S!=="idle"&&S!=="sleeping")M.fail()});
window.orion={setState:s=>{if(!M.force(s))renderState()},get state(){return M.state},setLevel:v=>{ext=v==null?null:Math.max(0,Math.min(1,v))}};

/* ---------- wordmark styles ---------- */
const WM={A:{L:"A",n:"Gold chrome",d:"Gold chrome with sunset stripes",f:"Audiowide",g:"G",m:"S",sk:-10,streak:0},
  D:{L:"B",n:"Ice blade",d:"Icy blade with one diagonal cut",f:"Russo One",g:"I",m:"L",sk:-14,streak:1},
  F:{L:"C",n:"Gold and ice",d:"Gold on top, ice below, with the light streak",f:"Audiowide",g:"F",m:"S",sk:-10,streak:1},
  L:{L:"E",n:"Dark gold",d:"Deep gold for light backdrops",f:"Audiowide",g:"D",m:"S",sk:-10,streak:0},
  G:{L:"D",n:"Ice sunset",d:"Icy blade with sunset stripes",f:"Russo One",g:"I",m:"S",sk:-14,streak:1}};
const wmInner=(k,pv)=>{const w=WM[k],x=210+82*Math.tan(-w.sk*Math.PI/180);return (pv&&w.streak?`<rect x="0" y="48" width="420" height="2.5" fill="url(#stk)"/>`:"")+`<g mask="url(#m${w.m})"><text x="${x.toFixed(1)}" y="82" text-anchor="middle" textLength="384" lengthAdjust="spacingAndGlyphs" font-family="${w.f},Inter,sans-serif" font-size="84" fill="url(#wg${w.g})" transform="skewX(${w.sk})">ORION</text></g>`};
function applyWM(){$("wms").innerHTML=$("wmb").innerHTML=wmInner(wmKey())}

/* ---------- canvases ---------- */
function mk(cv){const o={cv,ctx:cv.getContext("2d"),W:0,H:0};const fit=()=>{const d=Math.min(devicePixelRatio||1,2);o.W=cv.clientWidth;o.H=cv.clientHeight;cv.width=Math.max(1,o.W*d);cv.height=Math.max(1,o.H*d);o.ctx.setTransform(d,0,0,d,0,0)};o.ro=new ResizeObserver(fit);o.ro.observe(cv);fit();return o}
const big=mk($("cv")),mini=mk($("mini")),wave=mk($("wave"));
const pool=Array.from({length:900},()=>({a:rnd(0,6.283),o:Math.random()+Math.random()-1,sz:rnd(.5,1.4),v:rnd(.5,1.5),p:rnd(0,6.28)}));
const ORI=[[.49,.06],[.30,.18],[.68,.22],[.42,.52],[.50,.50],[.58,.48],[.36,.86],[.72,.82]],ORL=[[0,1],[0,2],[1,3],[2,5],[3,4],[4,5],[3,6],[5,7]];
const bg=Array.from({length:90},()=>({x:Math.random(),y:Math.random(),r:rnd(.3,1.1),p:rnd(0,6.28)}));
let boot=1,bootT=0,panelsOpen=false;

function orb(o,R,t,small,cf){
  const LT=isLight()&&!small,LC=LT?"source-over":"lighter",x=o.ctx,cx=o.W/2,cy=o.H*(cf||.5),c=LT?cur.c.map(v=>v*.6):cur.c,a=cur.amp,g=P.glow*cur.gm,B=boot,wk=cur.work;
  x.clearRect(0,0,o.W,o.H);
  if(!small){
    if(P.theme==="constellation"){const s=Math.min(o.W*.5,o.H*1.05),ox=cx-s*.6,oy=cy-s*.5;x.strokeStyle=rgba(c,.07*B);x.lineWidth=1;x.beginPath();
    ORL.forEach(([i,j])=>{x.moveTo(ox+ORI[i][0]*s*1.2,oy+ORI[i][1]*s);x.lineTo(ox+ORI[j][0]*s*1.2,oy+ORI[j][1]*s)});x.stroke();
    ORI.forEach(([u,v],i)=>{x.fillStyle=rgba([235,238,255],(.25+.2*Math.sin(t*1.3+i))*B);x.beginPath();x.arc(ox+u*s*1.2,oy+v*s,i>2&&i<6?1.8:1.4,0,6.283);x.fill()})}
    if(WM[wmKey()].streak&&!LT&&S!=="sleeping"){const lg=x.createLinearGradient(0,0,o.W,0);lg.addColorStop(0,rgba(c,0));lg.addColorStop(.5,`rgba(255,255,255,${.7*B*cur.gm})`);lg.addColorStop(1,rgba(c,0));x.fillStyle=lg;x.fillRect(o.W*.08,cy-1,o.W*.84,2);x.globalAlpha=.35*B;x.fillRect(0,cy-5,o.W,10);x.globalAlpha=1}
  }
  const br=1+.012*Math.sin(t*1.3)+a*.03;
  x.save();x.translate(cx,cy);x.scale(br,br);
  const glow=x.createRadialGradient(0,0,R*.5,0,0,R*1.9);glow.addColorStop(0,rgba(c,.16*g*B));glow.addColorStop(1,rgba(c,0));
  x.fillStyle=glow;x.fillRect(-R*2,-R*2,R*4,R*4);
  x.globalCompositeOperation=LC;
  if(!small&&P.hud){const ha=.32*B*cur.gm,tr=R*1.42,rot=t*.03;x.strokeStyle=rgba(c,ha);x.lineWidth=1;x.beginPath();
    for(let i=0;i<120;i++){const an=rot+i/120*6.283,l=i%30===0?R*.09:i%10===0?R*.05:R*.025;x.moveTo(Math.cos(an)*tr,Math.sin(an)*tr);x.lineTo(Math.cos(an)*(tr+l),Math.sin(an)*(tr+l))}x.stroke();
    const ar=R*1.62,a0=-t*.06+1;x.strokeStyle=rgba(c,ha*.8);x.beginPath();x.arc(0,0,ar,a0,a0+1.9);x.stroke();x.beginPath();x.arc(0,0,ar,a0+3.3,a0+4.1);x.stroke();
    [0,.075,.15].forEach((d,i)=>{const an=a0+.8+d,px=Math.cos(an)*ar,py=Math.sin(an)*ar;x.fillStyle=`rgba(255,255,255,${(.75+.25*Math.sin(t*2+i))*B*cur.gm})`;x.beginPath();x.arc(px,py,Math.max(1.6,R*.018),0,6.283);x.fill()})}
  const n=Math.floor((small?70:P.halo)*B*cur.gm),rot=t*.25*cur.spin*P.spin;
  for(let i=0;i<n;i++){const p=pool[i],an=p.a+rot*p.v,r=R*(1.3+p.o*(.07+a*.08+wk*.05)),tw=.4+.6*Math.sin(t*2.4+p.p)**2;
    x.fillStyle=rgba(c,.55*tw);x.beginPath();x.arc(Math.cos(an)*r,Math.sin(an)*r,p.sz*Math.max(R/140,.45),0,6.283);x.fill()}
  if(cur.listen>.02){const ph=(t*.7)%1;x.strokeStyle=rgba([255,255,255],.35*(1-ph)*cur.listen);x.lineWidth=Math.max(1,R*.015);x.beginPath();x.arc(0,0,R*(1+ph*.55),0,6.283);x.stroke()}
  if(cur.conf>.02){const ph=(t*.45)%1;x.strokeStyle=rgba(c,.5*(1-ph)*cur.conf);x.lineWidth=Math.max(1.5,R*.03);x.beginPath();x.arc(0,0,R*(1.05+ph*.35),0,6.283);x.stroke()}
  const cg=x.createConicGradient?x.createConicGradient(t*.4*cur.spin*P.spin,0,0):null;
  if(cg){cg.addColorStop(0,rgba(c,1));cg.addColorStop(.3,LT?"#f0d48f":"rgba(255,255,255,1)");cg.addColorStop(.55,rgba(c,.75));cg.addColorStop(.8,LT?"#7d561a":"rgba(255,255,255,.9)");cg.addColorStop(1,rgba(c,1))}
  x.globalCompositeOperation="source-over";
  const fl=cur.err>.05?(Math.sin(t*31)>.2?1:.45):1;
  x.globalAlpha=(.35+.65*cur.gm)*fl;
  x.shadowColor=LT?"rgba(110,78,25,.35)":rgba(c,.9);x.shadowBlur=(LT?8:small?10:34)*g*(1+a*.6);
  x.strokeStyle=cg||rgba(c,1);x.lineWidth=R*(.065+cur.conf*.012*Math.sin(t*5));
  if(cur.err>.05)x.setLineDash([R*.9,R*.22]);
  const seg=Math.max(2,Math.round(160*B));x.beginPath();
  for(let i=0;i<=seg;i++){const th=-1.5708+i/160*6.283,w=a*R*.045*(Math.sin(th*6+t*9)*.6+Math.sin(th*11-t*13)*.4),r=R+w;i?x.lineTo(Math.cos(th)*r,Math.sin(th)*r):x.moveTo(Math.cos(th)*r,Math.sin(th)*r)}
  if(B>=1)x.closePath();x.stroke();x.shadowBlur=0;x.setLineDash([]);x.globalAlpha=1;
  x.globalCompositeOperation=LC;
  x.lineWidth=Math.max(1,R*.014);x.strokeStyle=rgba(c,(.45+.3*cur.think)*B*cur.gm);
  if(cur.think>.02){x.setLineDash([R*.22,R*.12]);x.lineDashOffset=-t*R*1.2}
  x.beginPath();x.arc(0,0,R*.8,0,6.283);x.stroke();x.setLineDash([]);
  if(cur.think>.02){x.strokeStyle=rgba(c,.35*cur.think);x.setLineDash([R*.06,R*.1]);x.lineDashOffset=t*R*.8;x.beginPath();x.arc(0,0,R*.68,0,6.283);x.stroke();x.setLineDash([])}
  if(wk>.02){const k=wk>1.5?3:2,tr=R*1.13;x.strokeStyle=rgba(c,.18*Math.min(wk,1));x.lineWidth=Math.max(1,R*.01);x.beginPath();x.arc(0,0,tr,0,6.283);x.stroke();
    x.strokeStyle=rgba([255,255,255],.8*Math.min(wk,1));x.lineWidth=Math.max(1.2,R*(.025+.01*wk));x.lineCap="round";
    for(let i=0;i<k;i++){const a0=t*(1.4+wk*1.3)+i*6.283/k,len=.5+.25*Math.sin(t*2+i);x.beginPath();x.arc(0,0,tr,a0,a0+len);x.stroke()}x.lineCap="butt"}
  if(B>=1&&cur.gm>.5){const ha=t*.9*Math.max(cur.spin,.3);x.strokeStyle="rgba(255,255,255,.7)";x.lineWidth=R*.03;x.lineCap="round";x.beginPath();x.arc(0,0,R,ha,ha+.4);x.stroke();x.lineCap="butt"}
  x.restore();
  if(!small&&panelsOpen&&innerWidth>=1240){const cr=o.cv.getBoundingClientRect();x.lineWidth=1;
    document.querySelectorAll(".pn").forEach((el,i)=>{const r=el.getBoundingClientRect(),left=r.left+r.width/2<cr.left+cx,px=(left?r.right:r.left)-cr.left,py=r.top+r.height/2-cr.top;if(py<0||py>o.H)return;
      const an=Math.atan2(py-cy,px-cx),qx=cx+Math.cos(an)*R*1.48,qy=cy+Math.sin(an)*R*1.48,lg=x.createLinearGradient(px,py,qx,qy);lg.addColorStop(0,rgba(c,.5));lg.addColorStop(1,rgba(c,.05));
      x.strokeStyle=lg;x.beginPath();x.moveTo(px,py);x.lineTo(qx,qy);x.stroke();
      x.fillStyle=rgba([255,255,255],.85);x.beginPath();x.arc(px,py,2.2,0,6.283);x.fill();x.fillStyle=rgba(c,.8);x.beginPath();x.arc(qx,qy,1.8+Math.sin(t*2+i)*.5,0,6.283);x.fill()})}
}

/* ---------- waveform ---------- */
const WV={bars:{n:"Mirrored bars",d:"Clean bars that open from the centre line"},silk:{n:"Silk lines",d:"Three soft lines weaving together"},stars:{n:"Star dots",d:"A row of stars that brighten with the voice"},spark:{n:"Spark burst",d:"A flat line that bursts in the middle"},spec:{n:"Spectrum",d:"Equaliser bars rising from a baseline"},off:{n:"Off",d:"No waveform"}};
function drawWave(o,style,t,amp,c){const x=o.ctx,W=o.W,H=o.H,m=H/2;x.clearRect(0,0,W,H);if(style==="off"||!W)return;
  const lv=.07+amp*.93,env=u=>Math.sin(Math.PI*u)**1.3,nz=(i,k)=>Math.abs(Math.sin(i*.7+t*9)*.5+Math.sin(i*1.3-t*6.3)*.3+Math.sin(i*.23+t*3.1+k)*.2);
  if(style==="bars"){const N=Math.max(16,Math.floor(W/9)),w=W/N;x.lineCap="round";x.lineWidth=Math.max(2,w*.45);
    for(let i=0;i<N;i++){const u=(i+.5)/N,h=Math.max(1,env(u)*nz(i,0)*lv*m*.95);x.strokeStyle=rgba(c,.35+.65*env(u));x.beginPath();x.moveTo(u*W,m-h);x.lineTo(u*W,m+h);x.stroke()}}
  else if(style==="silk"){x.shadowColor=rgba(c,.8);x.shadowBlur=8;for(let k=0;k<3;k++){x.strokeStyle=k?rgba(c,.55-k*.15):"rgba(255,255,255,.9)";x.lineWidth=k?1.2:1.6;x.beginPath();
    for(let i=0;i<=80;i++){const u=i/80,y=m+Math.sin(u*(6+k*2)*Math.PI+t*(3+k*1.7)+k)*env(u)*lv*m*(.9-k*.2);i?x.lineTo(u*W,y):x.moveTo(u*W,y)}x.stroke()}x.shadowBlur=0}
  else if(style==="stars"){const N=Math.max(14,Math.floor(W/14));for(let i=0;i<N;i++){const u=(i+.5)/N,b=env(u)*nz(i,1)*lv,y=m+Math.sin(i*.8+t*4)*b*m*.5;
    x.fillStyle=rgba(c,.25+.75*b);x.beginPath();x.arc(u*W,y,1+b*3.2,0,6.283);x.fill();if(b>.35){x.fillStyle="rgba(255,255,255,.9)";x.beginPath();x.arc(u*W,y,1,0,6.283);x.fill()}}}
  else if(style==="spark"){x.shadowColor=rgba(c,.9);x.shadowBlur=6;x.strokeStyle="rgba(255,255,255,.9)";x.lineWidth=1.3;x.beginPath();
    for(let i=0;i<=160;i++){const u=i/160,bu=Math.exp(-(((u-.5)/.14)**2))+.45*Math.exp(-(((u-.24)/.06)**2))+.45*Math.exp(-(((u-.76)/.06)**2)),y=m+Math.sin(i*1.9+t*17)*Math.sin(i*.37-t*5)*bu*lv*m*.95;i?x.lineTo(u*W,y):x.moveTo(u*W,y)}x.stroke();x.shadowBlur=0;
    x.strokeStyle=rgba(c,.35);x.beginPath();x.moveTo(0,m);x.lineTo(W,m);x.stroke()}
  else if(style==="spec"){const N=Math.max(16,Math.floor(W/10)),w=W/N;for(let i=0;i<N;i++){const h=Math.max(2,(.2+.8*nz(i,2))*lv*H*.95),lg=x.createLinearGradient(0,H-h,0,H);lg.addColorStop(0,"rgba(255,255,255,.95)");lg.addColorStop(1,rgba(c,.25));x.fillStyle=lg;x.fillRect(i*w+w*.2,H-h,w*.6,h)}}
}

/* ---------- themes: live WebGL backdrops ---------- */
/* id: shader theme number; ss: soft-layer scale (0 = none); ks: soft-layer brightness range */
const TH={
  nebular:{id:0,n:"Nebular",d:"The flagship: a living nebula with glowing dust and newborn stars",wm:"G",ss:.6,ks:4},
  aurora:{id:1,n:"Aurora",d:"Folding curtains of violet, blue and green over a mountain lake",wm:"G",ss:1,ks:4},
  ivory:{id:3,n:"Ivory Gold",d:"Ivory and champagne satin with a sweep of polished gold",wm:"L",ss:.6,ks:1,light:1},
  midnight:{id:4,n:"Midnight Glass",d:"Muted slate, teal and champagne light behind fluted glass",wm:"F",ss:0,ks:1},
  graphite:{id:5,n:"Graphite",d:"Brushed graphite and a single line of gold",wm:"A",ss:0,ks:1}};
if(!TH[P.theme])P.theme="nebular";
const wmKey=()=>P.letter&&P.letter!=="match"&&WM[P.letter]?P.letter:TH[P.theme].wm;
const isLight=()=>!!TH[P.theme].light;
const GU=["R","OFF","M","T","E","TK","SL","KS","DP","TH","ORB","SC","G","FR","FS"];
function makeGL(cv){
  const gl=cv.getContext("webgl",{antialias:false,alpha:false,powerPreference:"high-performance"});if(!gl)return null;
  let ok=true;
  const prog=src=>{const sh=(t,s)=>{const o=gl.createShader(t);gl.shaderSource(o,s);gl.compileShader(o);if(!gl.getShaderParameter(o,gl.COMPILE_STATUS)){console.error(gl.getShaderInfoLog(o));ok=false}return o};
    const p=gl.createProgram();gl.attachShader(p,sh(gl.VERTEX_SHADER,"attribute vec2 p;void main(){gl_Position=vec4(p,0.,1.);}"));
    gl.attachShader(p,sh(gl.FRAGMENT_SHADER,SHADER_COMMON+src));gl.linkProgram(p);if(!gl.getProgramParameter(p,gl.LINK_STATUS))ok=false;
    const u={};GU.forEach(k=>u[k]=gl.getUniformLocation(p,k));return{p,u,a:gl.getAttribLocation(p,"p")}};
  const P1=prog(SHADER_SOFT),P2=prog(SHADER_SHARP);if(!ok)return null;
  const buf=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,buf);gl.bufferData(gl.ARRAY_BUFFER,new Float32Array([-1,-1,3,-1,-1,3]),gl.STATIC_DRAW);
  const tex=gl.createTexture(),fbo=gl.createFramebuffer();let fw=0,fh=0;
  const size=(w,h)=>{if(w===fw&&h===fh)return;fw=w;fh=h;gl.bindTexture(gl.TEXTURE_2D,tex);gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,w,h,0,gl.RGBA,gl.UNSIGNED_BYTE,null);
    [gl.TEXTURE_MIN_FILTER,gl.TEXTURE_MAG_FILTER].forEach(k=>gl.texParameteri(gl.TEXTURE_2D,k,gl.LINEAR));[gl.TEXTURE_WRAP_S,gl.TEXTURE_WRAP_T].forEach(k=>gl.texParameteri(gl.TEXTURE_2D,k,gl.CLAMP_TO_EDGE));
    gl.bindFramebuffer(gl.FRAMEBUFFER,fbo);gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,tex,0)};
  const use=(Q,o)=>{gl.useProgram(Q.p);gl.enableVertexAttribArray(Q.a);gl.vertexAttribPointer(Q.a,2,gl.FLOAT,false,0,0);const u=Q.u;
    gl.uniform1f(u.T,o.t);gl.uniform1f(u.E,o.e);gl.uniform1f(u.TK,o.tk);gl.uniform1f(u.SL,o.sl);gl.uniform3f(u.SC,o.c[0]/255,o.c[1]/255,o.c[2]/255);gl.uniform2f(u.M,o.mx,o.my);return u};
  /* o: {W,H (css px), dq (screen scale), sq (soft scale), th, cx, cy, R, t, e, tk, sl, c, mx, my} */
  function draw(o){
    const T=TH[o.th],bw=Math.round(o.W*o.dq),bh=Math.round(o.H*o.dq);if(cv.width!==bw||cv.height!==bh){cv.width=bw;cv.height=bh}
    size(Math.max(1,Math.ceil(o.W)),Math.max(1,Math.ceil(o.H)));
    const sc=(T.ss||.5)*o.sq,fr=[0,0,Math.max(1,Math.round(o.W*sc)),Math.max(1,Math.round(o.H*sc))];
    gl.bindFramebuffer(gl.FRAMEBUFFER,fbo);gl.viewport(0,0,fw,fh);gl.clearColor(0,0,0,1);gl.clear(gl.COLOR_BUFFER_BIT);
    if(T.ss){const u=use(P1,o);gl.viewport(0,0,fr[2],fr[3]);gl.uniform2f(u.R,fr[2],fr[3]);gl.uniform2f(u.OFF,0,0);gl.uniform3f(u.ORB,o.cx*sc,(o.H-o.cy)*sc,o.R*sc);
      gl.uniform1i(u.TH,T.id);gl.uniform1f(u.KS,T.ks);gl.uniform1f(u.DP,sc);gl.drawArrays(gl.TRIANGLES,0,3)}
    gl.bindFramebuffer(gl.FRAMEBUFFER,null);gl.viewport(0,0,bw,bh);
    const u=use(P2,o);gl.activeTexture(gl.TEXTURE0);gl.bindTexture(gl.TEXTURE_2D,tex);gl.uniform1i(u.G,0);gl.uniform2f(u.FS,fw,fh);gl.uniform1f(u.DP,o.dq);
    gl.uniform2f(u.R,bw,bh);gl.uniform2f(u.OFF,0,0);gl.uniform3f(u.ORB,o.cx*o.dq,(o.H-o.cy)*o.dq,o.R*o.dq);gl.uniform1i(u.TH,T.id);gl.uniform1f(u.KS,T.ks);
    gl.uniform4f(u.FR,fr[0],fr[1],fr[2],fr[3]);gl.drawArrays(gl.TRIANGLES,0,3)}
  return{draw}}
const bgGL=makeGL($("bg"));
if(!bgGL)$("bg").style.background="radial-gradient(120% 80% at 50% 30%,#1b1530,#05060b)";
const mouse={x:0,y:0,tx:0,ty:0};
addEventListener("pointermove",e=>{mouse.tx=e.clientX/innerWidth*2-1;mouse.ty=-(e.clientY/innerHeight*2-1)});
const bgS={e:0,sl:0,a1:1,a2:1,acc:0,n:0,lastT:0,tf:0};
let bgDirty=true;
function drawBg(now,dt){
  if(!bgGL)return;
  const k=1-Math.exp(-dt*3);bgS.e+=((ST[S].energy||0)-bgS.e)*k;bgS.sl+=((S==="sleeping"?1:0)-bgS.sl)*k;mouse.x+=(mouse.tx-mouse.x)*k*.5;mouse.y+=(mouse.ty-mouse.y)*k*.5;
  const still=!P.drift||reduce.matches;
  if(still){if(!bgDirty&&now-bgS.lastT<.25)return}else bgS.tf+=dt;
  bgDirty=false;bgS.lastT=now;
  const v=$("v-chat"),W=v.clientWidth,H=v.clientHeight;if(!W||!H)return;
  const sr=$("stage").getBoundingClientRect(),vr=v.getBoundingClientRect(),dpr=Math.min(devicePixelRatio||1,2),q=+(new URLSearchParams(location.search).get("q")||0);
  bgGL.draw({W,H,dq:q||dpr*bgS.a2,sq:q?1:bgS.a1,th:P.theme,cx:sr.left-vr.left+sr.width/2,cy:sr.top-vr.top+sr.height*.38,R:Math.min(sr.width*.26,sr.height*.22)*P.size,
    t:20+bgS.tf,e:bgS.e,tk:S==="speaking"?cur.amp:0,sl:bgS.sl,c:cur.c,mx:still?0:mouse.x,my:still?0:mouse.y});
  if(q||still)return;
  bgS.acc+=dt;bgS.n++;if(bgS.n>=40){const avg=bgS.acc/bgS.n;
    if(avg>.026){if(bgS.a1>.6)bgS.a1*=.85;else if(bgS.a2>.5)bgS.a2*=.85}else if(avg<.013){if(bgS.a2<1)bgS.a2=Math.min(1,bgS.a2*1.08);else if(bgS.a1<1)bgS.a1=Math.min(1,bgS.a1*1.08)}bgS.acc=0;bgS.n=0}}
let thGL=null;const thCv=document.createElement("canvas");
function paintThumbs(){
  if(!thGL)thGL=makeGL(thCv);
  document.querySelectorAll("#thopts .thumb canvas").forEach(cv=>{const W=cv.clientWidth,H=cv.clientHeight;if(!W)return;cv.width=W*2;cv.height=H*2;const x=cv.getContext("2d"),k=cv.dataset.th,lt=!!TH[k].light,R=H*.2;
    if(thGL){thGL.draw({W,H,dq:2,sq:1,th:k,cx:W/2,cy:H*.42,R,t:26,e:0,tk:0,sl:0,c:[232,207,150],mx:0,my:0});x.drawImage(thCv,0,0)}
    x.setTransform(2,0,0,2,0,0);x.strokeStyle=lt?"#a87a2c":"rgba(240,215,160,.95)";x.lineWidth=2;x.shadowColor=lt?"rgba(120,85,30,.3)":"rgba(240,215,160,.8)";x.shadowBlur=8;
    x.beginPath();x.arc(W/2,H*.42,R,0,6.283);x.stroke()})}

/* ---------- views ---------- */
const VIEWS={assistant:"v-chat",desktop:"v-desk",controls:"v-ctrl"};let V="assistant";
function sizeStage(){document.documentElement.style.setProperty("--sh",$("stage").offsetHeight+"px")}
function show(v){if(!VIEWS[v])v="assistant";V=v;for(const k in VIEWS)$(VIEWS[k]).classList.toggle("on",k===v);
  document.querySelectorAll("#tabs button").forEach(b=>b.classList.toggle("on",b.dataset.v===v));
  if(location.hash.slice(1)!==v)history.replaceState(null,"","#"+v);sizeStage();bgDirty=true;if(v==="controls")requestAnimationFrame(paintThumbs)}
document.querySelectorAll("#tabs button").forEach(b=>b.onclick=()=>show(b.dataset.v));
addEventListener("hashchange",()=>show(location.hash.slice(1)));
const sro=new ResizeObserver(sizeStage);sro.observe($("stage"));

/* ---------- briefing ---------- */
function panels(o){panelsOpen=o;$("panels").classList.toggle("open",o);$("brief").classList.toggle("on",o);$("brief").setAttribute("aria-pressed",o)}
$("brief").onclick=()=>panels(!panelsOpen);

/* ---------- conversation ---------- */
const SAMPLE=[{w:"me",t:"What's on my plate this afternoon?"},{w:"or",t:"Three things: the design review at 2:00, a call with Sam at 3:30, and the Q1 notes are due by 5. Want me to block an hour to finish the notes?"}];
msgs=SAMPLE;
try{const m=JSON.parse(localStorage.getItem(config.storage.historyKey)||"null");if(P.hist&&Array.isArray(m)&&m.length)msgs=m.filter(x=>x.w!=="steps")}catch(e){}
function render(){$("convo").innerHTML=`<p class="note">Preview. Orion isn't connected to a model yet, so replies, briefing cards and actions are samples.</p>`+msgs.map(m=>{
  if(m.w==="me")return `<div class="msg me">${esc(m.t)}</div>`;
  if(m.w==="steps")return `<div class="steps">${m.items.map((s,j)=>`<div class="${j<m.at?"done":j===m.at?"now":""}"><i></i>${esc(s)}</div>`).join("")}</div>`;
  if(m.w==="ask")return `<div class="ask"><b>Needs your OK</b><p>${esc(m.t)}</p>${m.res?`<div class="res">${esc(m.res)}</div>`:`<div class="row2"><button class="btn pri" data-act="yes">Approve</button><button class="btn" data-act="no">Not now</button></div>`}</div>`;
  return `<div class="msg or"><b>Orion</b><p>${esc(m.t)}${m.stopped?"<em>Stopped</em>":""}</p></div>`}).join("");
  $("convo").scrollTop=1e6;
  const lo=[...msgs].reverse().find(m=>m.w==="or"||m.w==="ask");if(lo)$("bubtx").textContent=lo.t;$("bask").hidden=!(lo&&lo.w==="ask"&&!lo.res)}
const DEPTH={quick:{n:"Quick",full:"Quick response",d:"Short, direct answers straight away. Best for facts, timers and quick questions."},
  delve:{n:"Delve",full:"Delve deeper",d:"Checks a few sources and explains the reasoning. A good everyday default."},
  deep:{n:"Deep",full:"Deep exploration",d:"Breaks the question down, researches widely, compares options and returns a structured answer. Takes longer."}};
const TONE={calm:"Warm and unhurried, with plain words",bright:"Upbeat and encouraging, a little more personality",precise:"Crisp and factual, no small talk"};
const REPLIES=[
  [/day|plate|today|schedule|briefing|weather/i,{quick:"Design review at 2:00, Sam at 3:30, Q1 notes due by 5. Clear and 12° outside.",delve:"Your afternoon has three fixed points: the design review at 2:00, a call with Sam at 3:30 and the Q1 notes due by 5. It's clear and 12°, so a walk between the two meetings would fit. I've put the details on the briefing cards.",deep:"Here's the full picture. Fixed: design review 2:00, Sam 3:30, Q1 notes due 5:00. Open: 2:45 to 3:30 and after 4:15. The notes are the risk, so I'd use the 2:45 gap for them. Weather is clear, 12°, dropping to 6° tonight. Three unread emails, one from Sam marked important. Details are on the briefing cards."},1],
  [/research|laptop|compare|best/i,{quick:"For most people: a 14-inch with 16 GB of memory and a recent chip. Want me to compare models?",delve:"Start with how you'll use it. For travel and writing, a light 13 to 14-inch with 16 GB of memory is the sweet spot. For video or games, go 16-inch with a stronger graphics chip. I can shortlist three in your budget.",deep:"I'd weigh four things: weight, battery, screen and performance. For mostly travel and writing, light 14-inch models win on weight and battery. For creative work, 16-inch models win on screen and power but cost more and weigh about a kilo more. Tell me your budget and I'll build a side-by-side shortlist with the trade-offs."}],
  [/can you|what do you|help/i,{quick:"Answer questions, take notes, set reminders, look things up and handle tasks with your OK.",delve:"Once connected I'll answer questions, take notes, set reminders, look things up, work with your files and calendar, and ask before doing anything that sends, buys or deletes.",deep:"Once connected I'll work in three modes. Quick for fast answers, Delve deeper for reasoned answers, and Deep exploration for research. I can use your calendar, files and the web, and I'll always ask your OK before I send, buy or delete anything."}]];
const DEFAULT={quick:"I'm not connected to a model yet, so this is a sample quick answer.",delve:"I'm not connected to a model yet. In Delve deeper mode I'd check a couple of sources and explain my reasoning.",deep:"I'm not connected to a model yet. In Deep exploration mode I'd break your question down, research it from several angles and come back with a structured answer and the trade-offs."};
const STEPS={quick:[],delve:["Understanding the question","Checking your notes and calendar","Writing the answer"],deep:["Breaking the question into parts","Searching the web","Reading 4 sources","Comparing what they say","Writing it up"]};
const later=(id,ms,f)=>setTimeout(()=>{if(id===run)f()},ms);
function finishIdle(id){busy=false;renderState();later(id,600,()=>{if(S==="speaking")setState("idle")})}
function speak(id,text,mode,after){setState("speaking");msgs=[...msgs,{w:"or",t:"",done:false}];render();
  const words=text.split(" "),idx=[];let c=0;words.forEach(w=>{idx.push(c);c+=w.length+1});let shown=0,ended=false;
  const showTo=n=>{n=Math.min(words.length,n);if(n<=shown)return;shown=n;const m={w:"or",t:words.slice(0,n).join(" "),done:false};msgs[msgs.length-1]=m;
    const el=$("convo").querySelector(".msg.or:last-child p");if(el)el.textContent=m.t;$("bubtx").textContent=m.t;$("convo").scrollTop=1e6};
  const end=()=>{if(ended||id!==run)return;ended=true;showTo(words.length);msgs[msgs.length-1].done=true;sfx("done");save();if(after)after();finishIdle(id)};
  const voiced=say(text,ch=>{if(id!==run)return;let n=0;while(n<idx.length&&idx[n]<=ch)n++;showTo(n)},end);
  if(!voiced){const tick=()=>{if(id!==run)return;showTo(shown+1);if(shown<words.length)setTimeout(tick,mode==="quick"?60:80);else end()};tick();return}
  let last=0,stall=0;const guard=()=>{if(id!==run||ended)return;if(shown===last){if(++stall>2)showTo(shown+1)}else stall=0;last=shown;setTimeout(guard,380)};setTimeout(guard,800);
  later(id,words.length*700+4000,end)}
function runSteps(id,list,done){if(!list.length)return done();const m={w:"steps",items:list,at:0};msgs=[...msgs,m];render();setState("working");
  const step=()=>{m.at++;if(m.at>=Math.ceil(list.length/2)&&list.length>3&&S!=="working_harder")setState("working_harder");render();if(m.at<list.length)later(id,850,step);else later(id,300,()=>{msgs=msgs.filter(x=>x!==m);done()})};later(id,850,step)}
function send(text){text=text.trim();if(!text)return;if(busy||S==="speaking")stop();if(S==="sleeping")wakeUp(true);
  const id=++run;busy=true;msgs=[...msgs,{w:"me",t:text}];render();save();setState("thinking");
  if((offline||!navigator.onLine)&&P.brain!=="local"){later(id,700,()=>{busy=false;setState("error");msgs=[...msgs,{w:"or",t:"I can't reach the model right now. Check your connection, or switch the brain to Local in Settings."}];render();save()});return}
  if(/send|email|delete|book|buy|post|message/i.test(text)&&!/what|can you/i.test(text)){later(id,800,()=>{busy=false;setState("confirm");msgs=[...msgs,{w:"ask",t:`Go ahead with this: “${text}”?`}];render()});return}
  const mode=P.depth,hit=REPLIES.find(([re])=>re.test(text)),r=(hit?hit[1]:DEFAULT)[mode];
  later(id,mode==="quick"?600:900,()=>runSteps(id,STEPS[mode],()=>speak(id,r,mode,()=>{if(hit&&hit[2])panels(true)})))}
function answerAsk(yes){const a=[...msgs].reverse().find(m=>m.w==="ask"&&!m.res);if(!a)return;a.res=yes?"Approved":"Declined";const id=++run;busy=true;render();
  if(yes)runSteps(id,["Doing it"],()=>speak(id,"Done. This is a preview, so nothing was actually sent.","quick"));else later(id,300,()=>speak(id,"Okay, I won't.","quick"))}
/* End the current answer without changing state. */
function abortRun(){run++;busy=false;if(SY)SY.cancel();const last=msgs[msgs.length-1];msgs=msgs.filter(m=>m.w!=="steps");if(last&&last.w==="or"&&last.done===false)last.stopped=1;render();save()}
function stop(){if(!busy&&S!=="speaking")return;abortRun();setState("idle")}
$("form").onsubmit=e=>{e.preventDefault();if((busy||S==="speaking")&&!$("q").value.trim()){stop();return}send($("q").value);$("q").value=""};
$("bform").onsubmit=e=>{e.preventDefault();send($("bq").value);$("bq").value=""};
document.querySelectorAll("#sugg button").forEach(b=>b.onclick=()=>send(b.textContent));
document.addEventListener("click",e=>{const b=e.target.closest("[data-act]");if(b)answerAsk(b.dataset.act==="yes")});
$("cv").onclick=()=>{if(S==="sleeping")wakeUp();else if(busy||S==="speaking")stop()};
$("mic").onclick=()=>{clearTimeout(micT);if(S==="listening"){setState("idle");$("mic").classList.remove("live");$("hint").textContent="";return}
  if(busy||S==="speaking")stop();setState("listening");$("mic").classList.add("live");$("hint").textContent="This shows the listening state. Real voice input comes in the next step.";
  micT=setTimeout(()=>{if(S==="listening")setState("idle");$("mic").classList.remove("live");$("hint").textContent=""},5000)};
const syncMode=()=>{$("mode").textContent=DEPTH[P.depth].n;$("mode").setAttribute("aria-label","Answer depth: "+DEPTH[P.depth].full)};
$("mode").onclick=()=>{const k=Object.keys(DEPTH);P.depth=k[(k.indexOf(P.depth)+1)%3];sync();save()};

/* ---------- boot, sleep, wake ---------- */
const greet=()=>{const h=new Date().getHours();return (h<5?"Good evening":h<12?"Good morning":h<18?"Good afternoon":"Good evening")+(P.callme?`, ${P.callme}`:"")};
function runBoot(quiet){bootT=performance.now();boot=0;const w=$("wmb");w.classList.remove("boot");void w.offsetWidth;w.classList.add("boot");
  statusOverride=quiet?null:greet();setState("idle");sfx("wake");setTimeout(()=>{statusOverride=null;if(S==="idle")setState("idle")},2600)}
function goSleep(){stop();sfx("sleep");setState("sleeping");$("hint").textContent=""}
function wakeUp(quiet){runBoot(quiet)}
$("sleep").onclick=()=>S==="sleeping"?wakeUp():goSleep();
$("fs").onclick=()=>{const d=document;
  if(d.fullscreenElement||d.webkitFullscreenElement){(d.exitFullscreen||d.webkitExitFullscreen).call(d);return}
  const el=d.documentElement,rq=el.requestFullscreen||el.webkitRequestFullscreen;
  const no=()=>{$("hint").textContent=/Mac/.test(navigator.platform)?"Full screen isn't allowed in this preview. Press Control-Command-F, or open Orion in its own tab.":"Full screen isn't allowed in this preview. Press F11, or open Orion in its own tab."};
  if(!rq)return no();try{const r=rq.call(el);if(r&&r.catch)r.catch(no)}catch(e){no()}};
document.addEventListener("fullscreenchange",()=>{$("fs").classList.toggle("on",!!document.fullscreenElement);bgDirty=true});

/* ---------- floating O ---------- */
function place(){const fl=$("fl"),c=P.corner,s=P.wsize*2.2,m=Math.max(8,22-P.wsize*.2);
  fl.style.cssText="";fl.style[c[0]==="b"?"bottom":"top"]=m+"px";fl.style[c[1]==="r"?"right":"left"]=m+"px";
  $("orbbtn").style.width=$("orbbtn").style.height=s+"px";
  const ch=$("chip");ch.style.left=ch.style.right="";ch.style[c[1]==="r"?"right":"left"]=(s-4)+"px";
  const b=$("bub");b.style.cssText="";b.style[c[0]==="b"?"bottom":"top"]=(s-6)+"px";b.style[c[1]==="r"?"right":"left"]=(s*.2)+"px"}
$("orbbtn").onclick=()=>{if(S==="sleeping"){wakeUp();return}if(busy||S==="speaking"){stop();return}const o=$("bub").classList.toggle("open");if(o)setTimeout(()=>$("bq").focus(),50)};
const clock=()=>{const d=new Date();$("clock").textContent=d.toLocaleTimeString([],{hour:"numeric",minute:"2-digit"});$("rTime").textContent=d.toLocaleTimeString([],{hour:"2-digit",minute:"2-digit"});
  $("rDate").textContent=d.toLocaleDateString([],{weekday:"long",day:"numeric",month:"long"});const on=navigator.onLine&&!offline;
  $("rNet").innerHTML=`<span class="dot${on?"":" off"}"></span>${on?"Online":"Offline"}`;$("rBrain").textContent={local:"Local brain",hybrid:"Hybrid brain",cloud:"Cloud brain"}[P.brain]};
clock();setInterval(clock,15000);addEventListener("online",clock);addEventListener("offline",clock);

/* ---------- settings ---------- */
const BD={local:"Everything runs on this machine through LM Studio or Ollama. Private and works offline.",hybrid:"Quick and private tasks stay on this machine. Heavy reasoning, long documents and live data go to the cloud.",cloud:"Every request goes to a cloud model. Strongest answers, needs an internet connection."};
const IC={calendar:'<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/>',files:'<path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/>',
  browser:'<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c3.5 3.5 3.5 14.5 0 18M12 3c-3.5 3.5-3.5 14.5 0 18"/>',home:'<path d="M3 11l9-7 9 7v9a1 1 0 0 1-1 1h-5v-6h-6v6H4a1 1 0 0 1-1-1z"/>',
  code:'<path d="M8 7l-5 5 5 5M16 7l5 5-5 5"/>',mail:'<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M3 7l9 6 9-6"/>',screen:'<rect x="3" y="4" width="18" height="13" rx="2"/><path d="M8 21h8M12 17v4"/>'};
const AB=[["calendar","Calendar","Read and add events"],["files","Files","Find and open documents on this machine"],["browser","Browser","Look things up on the web"],["home","Smart home","Lights, heating and plugs"],["code","Code","Explain, write and run code"],["mail","Email","Draft and summarise messages"],["screen","Screen reading","See what's on screen when you ask"]];
$("abil").innerHTML=AB.map(([k,n,d])=>`<div class="row"><span class="ic"><svg viewBox="0 0 24 24">${IC[k]}</svg></span><div class="tx"><div>${n}</div><small>${d}</small></div><button class="sw" role="switch" data-a="${k}" aria-label="${n}"></button></div>`).join("");
$("thopts").innerHTML=Object.entries(TH).map(([k,t])=>`<button class="op" data-th="${k}"><span class="thumb"><canvas data-th="${k}"></canvas><svg viewBox="0 0 420 100" aria-hidden="true">${wmInner(t.wm)}</svg></span><div>${t.n}</div><small>${t.d}</small></button>`).join("");
$("letter").innerHTML=`<option value="match">Match the theme</option>`+Object.entries(WM).map(([k,w])=>`<option value="${k}">${w.n}</option>`).join("");
$("wvopts").innerHTML=Object.entries(WV).map(([k,w])=>`<button class="op" data-wv="${k}"><canvas class="pv"></canvas><div>${w.n}</div><small>${w.d}</small></button>`).join("");
const wvPrev=[...document.querySelectorAll("#wvopts .op")].map(b=>({k:b.dataset.wv,o:mk(b.querySelector("canvas"))}));
$("sdopts").innerHTML=Object.entries(SOUNDS).map(([k,s])=>`<div class="op" data-sd="${k}" role="button" tabindex="0"><div>${s.n}</div><small>${s.d}</small>${k==="off"?"":`<button class="play" data-try="${k}" aria-label="Play ${s.n}"><svg viewBox="0 0 24 24"><path d="M8 5l11 7-11 7z"/></svg></button>`}</div>`).join("");
$("evs").innerHTML=[["wake","Wake"],["listen","Listening"],["done","Done"],["confirm","Needs OK"],["error","Error"],["sleep","Sleep"]].map(([e,n])=>`<button class="btn" data-ev="${e}">${n}</button>`).join("");
function sync(){
  document.querySelectorAll("#brain button").forEach(b=>b.classList.toggle("on",b.dataset.b===P.brain));$("bdesc").textContent=BD[P.brain];
  document.querySelectorAll("#depth button").forEach(b=>b.classList.toggle("on",b.dataset.d===P.depth));$("ddesc").textContent=DEPTH[P.depth].d;
  $("tone").value=P.tone;$("tdesc").textContent=TONE[P.tone];$("callme").value=P.callme;
  document.querySelectorAll(".sw[data-p]").forEach(b=>b.setAttribute("aria-checked",!!P[b.dataset.p]));
  document.querySelectorAll(".sw[data-a]").forEach(b=>b.setAttribute("aria-checked",!!P.abil[b.dataset.a]));
  document.querySelectorAll("button[data-th]").forEach(b=>b.classList.toggle("on",b.dataset.th===P.theme));$("letter").value=P.letter;$("bgs").value=P.bgs;$("bgsv").textContent=Math.round(P.bgs*100)+"%";
  $("bg").style.opacity=.25+.75*P.bgs;document.body.classList.toggle("light",isLight());document.body.classList.toggle("shade-wm",!!TH[P.theme].shade);bgDirty=true;
  document.querySelectorAll("[data-wv]").forEach(b=>b.classList.toggle("on",b.dataset.wv===P.wave));
  document.querySelectorAll("[data-sd]").forEach(b=>b.classList.toggle("on",b.dataset.sd===P.sound));
  $("wave").style.display=P.wave==="off"?"none":"";
  $("wake").value=P.wake;$("wsize").value=P.wsize;$("wsizev").textContent=P.wsize;$("wop").value=P.wop;$("wopv").textContent=(+P.wop).toFixed(2);$("corner").value=P.corner;
  $("rate").value=P.rate;$("ratev").textContent=(+P.rate).toFixed(2);$("pitch").value=P.pitch;$("pitchv").textContent=(+P.pitch).toFixed(2);
  $("vol").value=P.vol;$("volv").textContent=Math.round(P.vol*100)+"%";
  document.querySelectorAll("#dsl input").forEach(i=>{i.value=P[i.dataset.k];i.nextElementSibling.textContent=P[i.dataset.k]});
  applyWM();place();syncMode();clock();renderState()}
document.querySelectorAll("#brain button").forEach(b=>b.onclick=()=>{P.brain=b.dataset.b;sync();save()});
document.querySelectorAll("#depth button").forEach(b=>b.onclick=()=>{P.depth=b.dataset.d;sync();save()});
document.querySelectorAll(".sw").forEach(b=>b.onclick=()=>{if(b.dataset.p)P[b.dataset.p]=!P[b.dataset.p];else P.abil[b.dataset.a]=!P.abil[b.dataset.a];sync();save()});
document.querySelectorAll("button[data-th]").forEach(b=>b.onclick=()=>{P.theme=b.dataset.th;bgDirty=true;sync();save()});
$("letter").onchange=e=>{P.letter=e.target.value;sync();save()};
$("bgs").oninput=e=>{P.bgs=+e.target.value;sync();save()};
document.querySelectorAll("[data-wv]").forEach(b=>b.onclick=()=>{P.wave=b.dataset.wv;sync();save()});
document.querySelectorAll("[data-sd]").forEach(b=>{const pick=()=>{P.sound=b.dataset.sd;sync();save();sfx("done")};b.onclick=e=>{if(!e.target.closest(".play"))pick()};b.onkeydown=e=>{if(e.target===b&&(e.key==="Enter"||e.key===" ")){e.preventDefault();pick()}}});
document.querySelectorAll("[data-try]").forEach(b=>b.onclick=()=>{const k=b.dataset.try;ac();setTimeout(()=>{sfx("wake",k);setTimeout(()=>sfx("done",k),900)},60)});
document.querySelectorAll("[data-ev]").forEach(b=>b.onclick=()=>{ac();setTimeout(()=>sfx(b.dataset.ev),60)});
$("tone").onchange=e=>{P.tone=e.target.value;sync();save()};
$("callme").oninput=e=>{P.callme=e.target.value.slice(0,40);save()};
$("wake").oninput=e=>{P.wake=e.target.value;save();renderState()};
$("wsize").oninput=e=>{P.wsize=+e.target.value;sync();save()};
$("wop").oninput=e=>{P.wop=+e.target.value;sync();save()};
$("vol").oninput=e=>{P.vol=+e.target.value;sync();save()};
$("voice").onchange=e=>{P.voice=e.target.value;save()};
$("rate").oninput=e=>{P.rate=+e.target.value;sync();save()};
$("pitch").oninput=e=>{P.pitch=+e.target.value;sync();save()};
if(!SY){$("vtest").disabled=true;$("vnote").textContent="This browser has no built-in voices"}
$("vtest").onclick=()=>{ac();if(S==="sleeping")wakeUp(true);say(greet()+". I'm Orion. How can I help?",()=>{},()=>{if(S==="speaking")setState("idle")},true);setState("speaking")};
$("corner").onchange=e=>{P.corner=e.target.value;sync();save()};
$("clear").onclick=()=>{msgs=[];render();save()};

/* ---------- developer drawer ---------- */
$("dst").innerHTML=Object.keys(ST).map(s=>`<button class="btn" data-s="${s}">${ST[s].label}</button>`).join("");
document.querySelectorAll("#dst button").forEach(b=>b.onclick=()=>window.orion.setState(b.dataset.s));
const DS=[["glow","Glow",0,2,.05],["halo","Particles",0,900,10],["spin","Spin speed",0,3,.05],["size","Orb size",.6,1.3,.01],["hud","Chart rings",0,1,1]];
$("dsl").innerHTML=DS.map(([k,l,a,b,s])=>`<label class="sl">${l}<input type="range" data-k="${k}" min="${a}" max="${b}" step="${s}"><span class="val"></span></label>`).join("");
document.querySelectorAll("#dsl input").forEach(i=>i.oninput=()=>{bgDirty=true;P[i.dataset.k]=+i.value;i.nextElementSibling.textContent=i.value;save()});
const dev=o=>$("dev").classList.toggle("open",o);
$("devopen").onclick=()=>dev(true);$("devclose").onclick=()=>dev(false);
$("boot").onclick=()=>{dev(false);show("assistant");runBoot()};
$("offl").onclick=()=>{offline=!offline;$("offl").textContent=offline?"Back online":"Simulate offline";clock()};
addEventListener("keydown",e=>{const typing=e.target.tagName==="INPUT";if(e.key==="`"&&!typing)dev(!$("dev").classList.contains("open"));
  if(e.key==="Escape"){if(busy||S==="speaking")stop();else{dev(false);$("bub").classList.remove("open")}}});
$("copy").onclick=async()=>{try{await navigator.clipboard.writeText(JSON.stringify(P,null,2));$("copy").textContent="Copied"}catch(e){$("copy").textContent="Copy blocked"}setTimeout(()=>$("copy").textContent="Copy settings",1500)};
$("reset").onclick=()=>{["glow","halo","spin","size","hud"].forEach(k=>P[k]=DEF[k]);sync();save()};

/* ---------- loop ---------- */
const reduce=matchMedia("(prefers-reduced-motion: reduce)");
let last=performance.now();
function frame(now){const dt=Math.min((now-last)/1000,.05);last=now;const t=reduce.matches?0:now/1000,k=1-Math.exp(-dt*3);
  const bp=reduce.matches?1:Math.min(1,(now-bootT)/1800);boot=1-(1-bp)**3;
  const tg=ST[S];for(let i=0;i<3;i++)cur.c[i]=lerp(cur.c[i],tg.colour[i],k);
  cur.spin=lerp(cur.spin,tg.spin,k);cur.think=lerp(cur.think,S==="thinking"?1:0,k);cur.listen=lerp(cur.listen,S==="listening"?1:0,k);
  cur.work=lerp(cur.work,S==="working"?1:S==="working_harder"?2:0,k);cur.conf=lerp(cur.conf,S==="confirm"?1:0,k);cur.err=lerp(cur.err,S==="error"?1:0,k);cur.gm=lerp(cur.gm,S==="sleeping"?.25:1,k*.7);
  vAmp*=Math.exp(-dt*4.5);let aT=0;if(S==="speaking")aT=ext!=null?ext:SY&&SY.speaking?Math.min(1,.2+.8*vAmp*(.55+.45*Math.abs(Math.sin(now/1000*13)))):Math.min(1,.3+.7*Math.abs(Math.sin(now/1000*6.3)*Math.sin(now/1000*2.1+1)));
  else if(S==="listening")aT=.25+.2*Math.sin(now/260);else if(S==="working_harder")aT=.15+.1*Math.sin(now/90);else if(S==="working"||S==="thinking")aT=.08;
  cur.amp=lerp(cur.amp,aT,1-Math.exp(-dt*12));
  if(V==="assistant"){drawBg(now/1000,dt);orb(big,Math.min(big.W*.26,big.H*.22)*P.size,t,false,.38);drawWave(wave,P.wave,t,S==="sleeping"?0:cur.amp,isLight()?cur.c.map(v=>v*.6):cur.c)}
  if(V==="desktop"){$("mini").style.opacity=S==="idle"&&!$("bub").classList.contains("open")?P.wop:S==="sleeping"?.5:1;orb(mini,P.wsize*.5,t,true)}
  if(V==="controls"){const pa=Math.min(1,.3+.7*Math.abs(Math.sin(now/1000*6.3)*Math.sin(now/1000*2.1+1)));wvPrev.forEach(p=>drawWave(p.o,p.k,t,p.k==="off"?0:pa,[232,207,150]))}
  requestAnimationFrame(frame)}
render();sync();show(location.hash.slice(1)||"assistant");runBoot();requestAnimationFrame(frame);
}
