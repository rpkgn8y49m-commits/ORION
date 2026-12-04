/* Temporary: the rest of the original app script. Later restructure steps move each part
 * into its own module, then delete this file. Done so far: shaders, state machine, themes, backdrop renderer,
 * and the conversation logic (now src/core/assistant.js; this file only draws it). */
import { THEMES, LIGHT_TONES, DEFAULT_AUTO, activeTheme, migrateThemeSettings } from "./ui/backdrop/themes.js";
import { createBackdropRenderer, INSIDE } from "./ui/backdrop/renderer.js";
import { STATES, statusText } from "./state/states.js";
import { createStateMachine } from "./state/machine.js";
import { DEPTHS, TONES } from "./ai/prompts.js";
import { createAIClient } from "./ai/client.js";
import { createPreviewBackend } from "./ai/backends/preview.js";
import { createCloudBackend } from "./ai/backends/cloud.js";
import { findRecognition, createListener, LISTEN_MESSAGES } from "./voice/listen.js";
import { conditionOf, isNight, weatherIcon, WEATHER_ICONS } from "./ui/weather-icons.js";
import { stage, parallax, clockMarks, sparkFlow } from "./ui/motion.js";
import { checkFiles, ATTACH_MESSAGES } from "./core/attachments.js";
import { readFile } from "./platform/files.js";
import { createBargeIn } from "./voice/barge-in.js";
import { createCloudVoice, VOICE_MESSAGES } from "./voice/speak.js";
import { mentionCards } from "./ui/mention-cards.js";
import { captionAt } from "./ui/caption.js";
import { ringSegments } from "./ui/progress-ring.js";
import { createDefaultTools } from "./tools/index.js";
import { createAssistant } from "./core/assistant.js";
import { WORDMARKS, wordmarkMarkup, createWordmark } from "./ui/wordmark.js";
import { LAUNCH_SOUNDS, LAUNCH_WHEN, DEFAULT_LAUNCH_SOUND, DEFAULT_LAUNCH_WHEN, scheduleLaunch, shouldPlayLaunch, dayKey, letterTimes } from "./audio/launch.js";

export function startLegacyApp(config){
const $=id=>document.getElementById(id);
const DEF={brain:"hybrid",depth:"delve",tone:"calm",callme:"",wake:"Orion",listen:true,speak:true,theme:"nebular",auto:{...DEFAULT_AUTO},launch:{sound:DEFAULT_LAUNCH_SOUND,when:DEFAULT_LAUNCH_WHEN,last:""},letter:"match",bgs:1,drift:true,wave:"bars",sound:"chimes",vol:.6,voice:"",rate:1,pitch:1,voiceOK:false,bargeIn:true,keepListening:true,inside:"shadow",clockTicks:true,uiSounds:true,ownVoice:true,layout:"minimal",speakRing:"blend",
  wsize:48,wop:.85,corner:"br",hist:true,glow:1,halo:420,spin:1,size:1,hud:1,
  abil:{calendar:true,files:true,browser:true,home:false,code:true,mail:false,screen:false}};
let P=structuredClone(DEF),msgs=[];
/* Layout trial (?layout=orb|split|minimal): the three simpler assistant pages, until one is chosen. */
/* Assistant page layout (styles/layouts.css): Minimal by default, or the conversation in a pane on
 * the right (Split, wide screens only). ?layout= overrides it for development. */
const LAYOUTS={minimal:{r:[.41,.35],y:.5,name:"Minimal",desc:"The O and a mic. The answer shows while Orion replies, then fades. Start typing at any time to type instead."},
  split:{r:[.36,.32],y:.47,name:"Conversation pane",desc:"The O on the left and the whole conversation in a pane on the right. Wide screens only; phones stay Minimal."}};
const LAY_URL=LAYOUTS[new URLSearchParams(location.search).get("layout")]?new URLSearchParams(location.search).get("layout"):"";
const WIDE=matchMedia("(min-width:900px)");let LAY="minimal";
function applyLayout(){const want=LAY_URL||P.layout;LAY=want==="split"&&WIDE.matches?"split":"minimal";const b=document.body.classList;
  b.add("lay");b.toggle("lay-minimal",LAY==="minimal");b.toggle("lay-split",LAY==="split");if(LAY==="split")b.remove("show-all","typing");
  document.documentElement.style.setProperty("--orb-y",LAYOUTS[LAY].y*100+"%")}
try{const s=JSON.parse(localStorage.getItem(config.storage.settingsKey)||"null");if(s)P={...P,...s,abil:{...DEF.abil,...(s.abil||{})}}}catch(e){}
P=migrateThemeSettings(P);
if(!LAYOUTS[P.layout])P.layout=DEF.layout;
/* How the ring moves while Orion speaks: sharp (smooth waves, crisp line), particles (a band of light that
 * spreads with the voice) or ripples (a steady circle sending out soft rings). ?ring= overrides it. */
const SPEAK_RINGS=["natural","blend","sharp","particles","ripples"],RING_URL=new URLSearchParams(location.search).get("ring");
if(!SPEAK_RINGS.includes(P.speakRing))P.speakRing=DEF.speakRing;
const speakRing=()=>SPEAK_RINGS.includes(RING_URL)?RING_URL:P.speakRing;
P.launch={...DEF.launch,...(P.launch||{})};if(!LAUNCH_SOUNDS[P.launch.sound])P.launch.sound=DEFAULT_LAUNCH_SOUND;if(!LAUNCH_WHEN[P.launch.when])P.launch.when=DEFAULT_LAUNCH_WHEN;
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
/* Interface sounds: a soft settle as the ring locks into a new state, a faint rising air while Orion starts
 * thinking, a tiny tick as a briefing card comes forward. Quiet under the chimes; Settings → Sounds turns them off. */
function uiSound(kind){if(!P.uiSounds||P.sound==="off"||reduce.matches)return;const a=AC;if(!a||a.state!=="running")return;const t0=a.currentTime+.02;
  const thock=(at,f,v)=>{const g=bus(at,.32,v,.004,0,.12),o=osc("sine",f,at,.32,g);o.frequency.setValueAtTime(f*1.6,at);o.frequency.exponentialRampToValueAtTime(f,at+.07)};
  const air=(at,f0,f1,dur,v)=>{const n=a.createBufferSource(),bp=a.createBiquadFilter();n.buffer=NOISE;n.loop=true;bp.type="bandpass";bp.Q.value=4;bp.frequency.setValueAtTime(f0,at);bp.frequency.exponentialRampToValueAtTime(f1,at+dur);
    n.connect(bp);bp.connect(bus(at,dur,v,dur*.45,0,.3));n.start(at);n.stop(at+dur+.05)};
  if(kind==="thinking"){air(t0,500,2400,.55,.05);thock(t0+.18,92,.16)}
  else if(kind==="speaking"||kind==="confirm"){thock(t0+.16,110,.14)}
  else if(kind==="listening"){thock(t0+.1,130,.08)}
  else if(kind==="card"){const g=bus(t0,.06,.035,.001,0,.1);osc("sine",2600,t0,.06,g)}}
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
/* Your own voice (ElevenLabs, through the Orion server) when it is set up and the brain isn't Local;
 * otherwise, or if it fails part-way, the device voice says the rest. */
const cloudVoice=createCloudVoice({config});
const ownVoice=()=>config.voice.backend==="cloud"&&P.ownVoice&&P.brain!=="local";
function say(text,onWord,onEnd,force){if(!P.speak&&!force)return false;
  if(ownVoice()){if(SY)SY.cancel();cloudVoice.speak(text,{rate:+P.rate,volume:Math.min(1,.4+P.vol),onWord:i=>{vAmp=1;onWord(i)},onEnd,
    onFail:(r,from)=>{notice(VOICE_MESSAGES[r]||VOICE_MESSAGES.default);if(!sayDevice(text.slice(from),i=>onWord(from+i),onEnd))onEnd()}});return true}
  return sayDevice(text,onWord,onEnd)}
function sayDevice(text,onWord,onEnd){if(!SY)return false;SY.cancel();const parts=text.match(/[^.!?]+[.!?]*\s*/g)||[text];let off=0,left=parts.length;
  const v=voices.find(x=>x.name===$("voice").value),tv=TV[P.tone]||TV.calm;
  parts.forEach(pt=>{const u=new SpeechSynthesisUtterance(pt.trim()),base=off;let fin=false;if(v)u.voice=v;u.rate=tv[0]*P.rate;u.pitch=tv[1]*P.pitch;u.volume=Math.min(1,.4+P.vol);
    u.onboundary=e=>{vAmp=1;onWord(base+(e.charIndex||0))};u.onstart=()=>{vAmp=1;onWord(base)};u.onend=u.onerror=()=>{if(fin)return;fin=true;if(--left===0)onEnd()};SY.speak(u);off+=pt.length});return true}

/* ---------- states ---------- */
let listener=null,noticeT=0,prog=null,convo=false,autoHeard=false;
const ST=STATES;
const M=createStateMachine({config});
let S=M.state,ext=null,statusOverride=null,busy=false;
let breath=0;/* how much Orion is speaking, followed slowly: the backdrop and the travelling light use it */
const cur={c:[...ST.idle.colour],spin:.15,amp:0,think:0,listen:0,work:0,conf:0,err:0,gm:1};
const lab=s=>statusText(s,{wake:P.wake,reason:M.reason});
/* Draw the current state everywhere it shows. Safe to call any time. */
function renderState(){const s=S,k=stateColour(s);$("status").textContent=statusOverride||lab(s);$("status").style.color=s==="idle"?"":`rgb(${k})`;
  const r=document.documentElement.style;r.setProperty("--glow",`rgba(${k},${s==="sleeping"?.25:.55})`);r.setProperty("--st",k.join(","));
  document.body.classList.toggle("asleep",s==="sleeping");document.body.dataset.st=s;
  document.querySelectorAll("#dst button[data-s]").forEach(b=>b.classList.toggle("on",b.dataset.s===s));
  const ch=$("chip");ch.textContent=lab(s);
  $("sleep").classList.toggle("on",s==="sleeping");$("mic").disabled=s==="sleeping";
  const g=$("go"),stopping=busy||s==="speaking";g.classList.toggle("stop",stopping);g.innerHTML=stopping?'<svg class="i" viewBox="0 0 24 24"><rect x="7" y="7" width="10" height="10" rx="2" fill="currentColor"/></svg>':'<svg class="i" viewBox="0 0 24 24"><path d="M5 12h14M13 6l6 6-6 6"/></svg>';
  g.setAttribute("aria-label",stopping?"Stop":"Send")}
/* Ask for a state; the machine decides. Always redraws, so it also refreshes the current state. */
function setState(s){if(!M.go(s))renderState()}
let stg={at:-9,to:"idle"};
M.on(({from,to,reason})=>{S=to;stg={at:performance.now()/1000,to};if(from!==to)uiSound(to);
  if(from==="listening"){if(listener&&listener.active)listener.cancel();$("mic").classList.remove("live");$("q").placeholder="Ask Orion anything";notice("")}
  renderState();
  if(to==="listening")sfx("listen");if(to==="confirm")sfx("confirm");if(to==="error")sfx("error");
  if(from==="speaking")barge.stop();if(to==="speaking"&&P.bargeIn&&P.voiceOK)barge.start();
  if(from==="speaking"&&to==="idle"&&convo)setTimeout(listenAgain,config.voice.keepListeningDelayMs)});
/* Keep listening: once you have spoken to Orion, the mic opens again after each answer, until you go quiet, type, or stop. */
function listenAgain(){if(!convo||S!=="idle"||busy||!P.keepListening||P.brain==="local"||!REC||!P.voiceOK||document.hidden){convo=false;return}
  autoHeard=true;listenStart();if(S==="listening")$("hint").textContent="Listening… just talk. Tap the O to finish.";else autoHeard=false}
/* Interrupt by talking: Orion stops, then listens (voice typing; on Local it only stops). */
const barge=createBargeIn({config,onSpeech:()=>{if(S!=="speaking")return;stop();
  if(P.brain!=="local"&&REC&&P.voiceOK)listenStart();else notice("Stopped. Go ahead and type.")}});

// anything that throws while Orion is busy ends in error, then idle
addEventListener("error",()=>{if(S!=="idle"&&S!=="sleeping")M.fail()});
addEventListener("unhandledrejection",()=>{if(S!=="idle"&&S!=="sleeping")M.fail()});
window.orion={setState:s=>{if(!M.force(s))renderState()},get state(){return M.state},setLevel:v=>{ext=v==null?null:Math.max(0,Math.min(1,v))}};

/* ---------- wordmark styles ---------- */
const WM=WORDMARKS;
const wmInner=(k,pv)=>wordmarkMarkup(k,{streak:pv});
const mark=createWordmark([{el:$("wmb"),id:"wshB",hover:true,launch:true},{el:$("wms"),id:"wshS",hover:true}],{reduceMotion:()=>matchMedia("(prefers-reduced-motion: reduce)").matches});
function applyWM(){mark.set(wmKey())}

/* ---------- launch sound ---------- */
const launchTiming=()=>LAUNCH_SOUNDS[P.launch.sound].timing;
/* Play the launch chord now, with the letters. Browsers hold sound back until the first click or key
 * press; if that comes soon after launch, play it then, and replay the letters so the two stay together. */
function playLaunch({force=false,key=P.launch.sound}={}){
  if(!force&&!shouldPlayLaunch({when:P.launch.when,last:P.launch.last,today:dayKey()}))return;
  const go=()=>{scheduleLaunch(AC,OUT,key,{volume:P.vol});if(!force){P.launch.last=dayKey();save()}};
  const a=ac();if(a&&a.state==="running"){go();return}
  const t0=performance.now(),once=()=>{removeEventListener("pointerdown",once,true);removeEventListener("keydown",once,true);
    if(performance.now()-t0>config.timeouts.launchSoundGraceMs)return;const c=ac();if(!c)return;
    c.resume().then(()=>{if(c.state==="running"){mark.launch(LAUNCH_SOUNDS[key].timing);go()}}).catch(()=>{})};
  addEventListener("pointerdown",once,true);addEventListener("keydown",once,true)}

/* ---------- canvases ---------- */
function mk(cv){const o={cv,ctx:cv.getContext("2d"),W:0,H:0};const fit=()=>{const d=Math.min(devicePixelRatio||1,2);o.W=cv.clientWidth;o.H=cv.clientHeight;cv.width=Math.max(1,o.W*d);cv.height=Math.max(1,o.H*d);o.ctx.setTransform(d,0,0,d,0,0)};o.ro=new ResizeObserver(fit);o.ro.observe(cv);fit();return o}
const big=mk($("cv")),mini=mk($("mini")),wave=mk($("wave"));
const pool=Array.from({length:900},()=>({a:rnd(0,6.283),o:Math.random()+Math.random()-1,sz:rnd(.5,1.4),v:rnd(.5,1.5),p:rnd(0,6.28)}));
const ORI=[[.49,.06],[.30,.18],[.68,.22],[.42,.52],[.50,.50],[.58,.48],[.36,.86],[.72,.82]],ORL=[[0,1],[0,2],[1,3],[2,5],[3,4],[4,5],[3,6],[5,7]];
const bg=Array.from({length:90},()=>({x:Math.random(),y:Math.random(),r:rnd(.3,1.1),p:rnd(0,6.28)}));
let boot=1,bootT=0,panelsOpen=false;

/* Steps drawn on the O (ui/progress-ring.js): finished arcs bright, the current one breathing. */
function ring(o,R,cf,now){const x=o.ctx,cx=o.W/2,cy=o.H*cf,c=isLight()?cur.c.map(v=>v*.6):cur.c,r=R*1.17;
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
function speakingRing(x,R,ringR,SR,a,c,t,LT,LC){
  if(SR==="natural"||SR==="blend"){
    if(SR==="blend"){mist(x,R,ringR,a,c,t,LC);
      if(a<.14)rip.low=true;else if(rip.low&&a>.32&&!reduce.matches){rip.low=false;rip.list.push(t)}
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
  const n=reduce.matches?0:900;
  for(let i=0;i<n;i++){const h=Math.sin(i*12.9898)*43758.5453,f=h-Math.floor(h),h2=Math.sin(i*78.233)*12345.678,f2=h2-Math.floor(h2);
    const life=(t*(.18+.22*f)+f2)%1,th=i/n*6.283+f*.05+t*.02*(f2-.5),dir=f2<.5?-1:1,off=dir*life*R*(.04+.3*a*(.5+f)),r=ringR(th)+off;
    const al=Math.sin(Math.PI*life)*(.34+.6*f)*a;if(al<.01)continue;
    x.fillStyle=rgba(c,al);x.beginPath();x.arc(Math.cos(th)*r,Math.sin(th)*r,Math.max(.7,R*(.004+.006*f)),0,6.283);x.fill()}}
/* how far the O reaches, as a multiple of its radius: the outer arcs, plus room for breathing, the
 * spring of a state change and the depth shift. The O is sized so this always fits on screen. */
const O_OUTER=1.6;
function orb(o,R,t,small,cf){
  const LT=isLight()&&!small,LC=LT?"source-over":"lighter",x=o.ctx,cx=o.W/2,cy=o.H*(cf||.5),c=LT?cur.c.map(v=>v*.6):cur.c,a=cur.amp,g=P.glow*cur.gm,B=boot,wk=cur.work;
  x.clearRect(0,0,o.W,o.H);
  if(!small){
    if(P.theme==="constellation"){const s=Math.min(o.W*.5,o.H*1.05),ox=cx-s*.6,oy=cy-s*.5;x.strokeStyle=rgba(c,.07*B);x.lineWidth=1;x.beginPath();
    ORL.forEach(([i,j])=>{x.moveTo(ox+ORI[i][0]*s*1.2,oy+ORI[i][1]*s);x.lineTo(ox+ORI[j][0]*s*1.2,oy+ORI[j][1]*s)});x.stroke();
    ORI.forEach(([u,v],i)=>{x.fillStyle=rgba([235,238,255],(.25+.2*Math.sin(t*1.3+i))*B);x.beginPath();x.arc(ox+u*s*1.2,oy+v*s,i>2&&i<6?1.8:1.4,0,6.283);x.fill()})}
    if(WM[wmKey()].streak&&!LT&&S!=="sleeping"){const lg=x.createLinearGradient(0,0,o.W,0);lg.addColorStop(0,rgba(c,0));lg.addColorStop(.5,`rgba(255,255,255,${.7*B*cur.gm})`);lg.addColorStop(1,rgba(c,0));x.fillStyle=lg;x.fillRect(o.W*.08,cy-1,o.W*.84,2);x.globalAlpha=.35*B;x.fillRect(0,cy-5,o.W,10);x.globalAlpha=1}
  }
  const sg=small||reduce.matches?stage(99):stage(performance.now()/1000-stg.at),pl=small||reduce.matches?parallax(0,0,R):parallax(mouse.x,-mouse.y,R);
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
    [0,.075,.15].forEach((d,i)=>{const an=a0+.8+d,px=Math.cos(an)*ar,py=Math.sin(an)*ar;x.fillStyle=`rgba(255,255,255,${(.75+.25*Math.sin(t*2+i))*B*cur.gm})`;x.beginPath();x.arc(px,py,Math.max(1.6,R*.018),0,6.283);x.fill()});x.restore()}
  const n=Math.floor((small?70:P.halo)*B*cur.gm),rot=t*.25*cur.spin*P.spin;
  /* sparkles: drawn in towards the ring while Orion listens, streaming out while it speaks */
  const inF=small?0:cur.listen,outF=small||S!=="speaking"?0:Math.min(1,a*1.6);
  x.save();x.translate(pl.sparks[0],pl.sparks[1]);
  for(let i=0;i<n;i++){const p=pool[i],an=p.a+rot*p.v,fl=sparkFlow(t,p,inF,outF),r=R*(1.3+p.o*(.07+a*.08+wk*.05)+fl.dr+sg.burst*(.4+p.o*.3)),tw=.4+.6*Math.sin(t*2.4+p.p)**2;
    x.fillStyle=rgba(c,.55*tw*fl.al);x.beginPath();x.arc(Math.cos(an)*r,Math.sin(an)*r,p.sz*Math.max(R/140,.45),0,6.283);x.fill()}
  x.restore();
  if(cur.listen>.02){const ph=(t*.7)%1;x.strokeStyle=rgba([255,255,255],.35*(1-ph)*cur.listen);x.lineWidth=Math.max(1,R*.015);x.beginPath();x.arc(0,0,R*(1+ph*.55),0,6.283);x.stroke();
    /* listening: a small mic in the middle of the O, so you can always see it is hearing you */
    const s=R*.13;x.save();x.globalCompositeOperation="source-over";x.globalAlpha=Math.min(1,cur.listen)*(.75+.15*Math.sin(t*2.6));x.strokeStyle=LT?rgba(c,1):"#fff";
    x.shadowColor=LT?"rgba(0,0,0,0)":rgba(c,.9);x.shadowBlur=s*.6;x.lineWidth=Math.max(1.5,s*.15);x.lineCap="round";
    x.beginPath();x.roundRect(-s*.3,-s*.95,s*.6,s*1.15,s*.3);x.stroke();x.beginPath();x.arc(0,-s*.12,s*.58,.12,Math.PI-.12);x.stroke();
    x.beginPath();x.moveTo(0,s*.46);x.lineTo(0,s*.82);x.stroke();x.restore()}
  if(cur.conf>.02){const ph=(t*.45)%1;x.strokeStyle=rgba(c,.5*(1-ph)*cur.conf);x.lineWidth=Math.max(1.5,R*.03);x.beginPath();x.arc(0,0,R*(1.05+ph*.35),0,6.283);x.stroke()}
  const cg=x.createConicGradient?x.createConicGradient(t*.4*cur.spin*P.spin,0,0):null;
  if(cg){cg.addColorStop(0,rgba(c,1));cg.addColorStop(.3,LT?tone().hi:"rgba(255,255,255,1)");cg.addColorStop(.55,rgba(c,.75));cg.addColorStop(.8,LT?tone().lo:"rgba(255,255,255,.9)");cg.addColorStop(1,rgba(c,1))}
  x.globalCompositeOperation="source-over";
  const fl=cur.err>.05?(Math.sin(t*31)>.2?1:.45):1;
  x.globalAlpha=(.35+.65*cur.gm)*fl;
  x.shadowColor=LT?tone().shadow:rgba(c,.9);x.shadowBlur=(LT?8:small?10:34)*g*(1+a*.6);
  x.strokeStyle=cg||rgba(c,1);/* the ring's shape: one function, so the line and its highlight always agree */
  const SR=small?"sharp":speakRing(),NAT=SR==="natural"||SR==="blend",sw=reduce.matches?0:SR==="natural"?a*R*.075:SR==="blend"?a*R*.06:SR==="sharp"?a*R*.032:SR==="particles"?a*R*.01:0;
  const ringR=NAT?th=>R+sw*naturalWave(th,t)
    :SR==="sharp"?th=>R+sw*(Math.sin(th*3+t*2.4)*.6+Math.sin(th*5-t*3.3)*.4)
    :SR==="particles"?th=>R+sw*(Math.sin(th*4+t*3)*.6+Math.sin(th*7-t*4)*.4):()=>R*(1+.018*a);
  if(SR==="particles")x.globalAlpha*=1-.6*a;
  x.lineWidth=R*(.065-(SR==="sharp"||NAT?.018:SR==="particles"?.02:0)*a+cur.conf*.012*Math.sin(t*5));
  if(cur.err>.05)x.setLineDash([R*.9,R*.22]);
  const seg=Math.max(2,Math.round(160*B));x.beginPath();
  if(NAT&&!small&&a>.01&&B>=1&&cur.err<=.05&&!reduce.matches){const hw=x.lineWidth/2,N=200,pt=(i,sg)=>{const th=-1.5708+i/N*6.283,r=ringR(th)+sg*hw*naturalWidth(th,t,a);return[Math.cos(th)*r,Math.sin(th)*r]};
    x.fillStyle=x.strokeStyle;x.beginPath();for(let i=0;i<=N;i++){const[u,v]=pt(i,1);i?x.lineTo(u,v):x.moveTo(u,v)}x.closePath();
    for(let i=N;i>=0;i--){const[u,v]=pt(i,-1);i===N?x.moveTo(u,v):x.lineTo(u,v)}x.closePath();x.fill("evenodd")}
  else{for(let i=0;i<=seg;i++){const th=-1.5708+i/160*6.283,r=ringR(th);i?x.lineTo(Math.cos(th)*r,Math.sin(th)*r):x.moveTo(Math.cos(th)*r,Math.sin(th)*r)}
  if(B>=1)x.closePath();x.stroke()}x.shadowBlur=0;x.setLineDash([]);x.globalAlpha=1;
  if(!small&&a>.02&&B>=1)speakingRing(x,R,ringR,SR,a,c,t,LT,LC);
  x.globalCompositeOperation=LC;
  x.save();x.translate(pl.inner[0],pl.inner[1]);
  x.lineWidth=Math.max(1,R*.014);x.strokeStyle=rgba(c,(.45+.3*cur.think)*B*cur.gm*sg.innerAlpha);
  if(cur.think>.02){x.setLineDash([R*.22,R*.12]);x.lineDashOffset=-t*R*1.2}
  x.beginPath();x.arc(0,0,R*.8*sg.inner,0,6.283);x.stroke();x.setLineDash([]);
  if(cur.think>.02){x.strokeStyle=rgba(c,.35*cur.think*sg.innerAlpha);x.setLineDash([R*.06,R*.1]);x.lineDashOffset=t*R*.8;x.beginPath();x.arc(0,0,R*.68*sg.inner,0,6.283);x.stroke();x.setLineDash([])}
  x.restore();
  if(wk>.02){const k=wk>1.5?3:2,tr=R*1.13;x.strokeStyle=rgba(c,.18*Math.min(wk,1));x.lineWidth=Math.max(1,R*.01);x.beginPath();x.arc(0,0,tr,0,6.283);x.stroke();
    x.strokeStyle=rgba([255,255,255],.8*Math.min(wk,1));x.lineWidth=Math.max(1.2,R*(.025+.01*wk));x.lineCap="round";
    for(let i=0;i<k;i++){const a0=t*(1.4+wk*1.3)+i*6.283/k,len=.5+.25*Math.sin(t*2+i);x.beginPath();x.arc(0,0,tr,a0,a0+len);x.stroke()}x.lineCap="butt"}
  /* a soft white light that travels round the ring with a short fading tail; it steps back while Orion speaks */
  if(B>=1&&cur.gm>.5){const ha=t*.7*Math.max(cur.spin,.3),hl=small?1:1-.8*Math.min(1,breath*1.8);if(hl>.03){x.globalCompositeOperation=LT?"source-over":"lighter";
    for(let j=6;j>=0;j--){const th=ha-j*.045,r=ringR(th),px=Math.cos(th)*r,py=Math.sin(th)*r,s=Math.max(2.5,R*(.085-j*.008)),al=(j?.32*(1-j/7):.9)*hl;
      const g=x.createRadialGradient(px,py,0,px,py,s);g.addColorStop(0,`rgba(255,255,255,${al})`);g.addColorStop(.35,`rgba(255,255,255,${al*.45})`);g.addColorStop(1,"rgba(255,255,255,0)");
      x.fillStyle=g;x.fillRect(px-s,py-s,s*2,s*2)}x.globalCompositeOperation="source-over"}}
  x.restore();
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
/* the theme showing now: the chosen one, or the scheduled one when Automatic is on */
let curTheme=activeTheme(P);
const THM=()=>THEMES[curTheme];
const wmKey=()=>P.letter&&P.letter!=="match"&&WM[P.letter]?P.letter:THM().wordmark;
const isLight=()=>!!THM().light;
const tone=()=>LIGHT_TONES[THM().light]||LIGHT_TONES.warm;
/* state colour, with the theme's own idle colour where it has one */
const stateColour=s=>s==="idle"&&THM().idle?THM().idle:ST[s].colour;
const bgGL=createBackdropRenderer($("bg"));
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
  bgGL.draw({W,H,dq:q||dpr*bgS.a2,sq:q?1:bgS.a1,th:curTheme,cx:sr.left-vr.left+sr.width/2,cy:sr.top-vr.top+(orbSm.y||sr.height*.5),R:orbSm.r||Math.min(sr.width*.26,sr.height*.22)*P.size,inside:P.inside,
    t:20+bgS.tf,e:bgS.e,tk:S==="speaking"?cur.amp:0,br:breath,sl:bgS.sl,c:cur.c,mx:still?0:mouse.x,my:still?0:mouse.y});
  if(q||still)return;
  bgS.acc+=dt;bgS.n++;if(bgS.n>=40){const avg=bgS.acc/bgS.n;
    if(avg>.026){if(bgS.a1>.6)bgS.a1*=.85;else if(bgS.a2>.5)bgS.a2*=.85}else if(avg<.013){if(bgS.a2<1)bgS.a2=Math.min(1,bgS.a2*1.08);else if(bgS.a1<1)bgS.a1=Math.min(1,bgS.a1*1.08)}bgS.acc=0;bgS.n=0}}
let thGL=null;const thCv=document.createElement("canvas");
function paintThumbs(){
  if(!thGL)thGL=createBackdropRenderer(thCv);
  document.querySelectorAll("#thopts .thumb canvas").forEach(cv=>{const W=cv.clientWidth,H=cv.clientHeight;if(!W)return;cv.width=W*2;cv.height=H*2;const x=cv.getContext("2d"),k=cv.dataset.th,lt=THEMES[k].light,tn=LIGHT_TONES[lt],R=H*.2;
    if(thGL){thGL.draw({W,H,dq:2,sq:1,th:k,cx:W/2,cy:H*.42,R,inside:P.inside,t:26,e:0,tk:0,sl:0,c:[232,207,150],mx:0,my:0});x.drawImage(thCv,0,0)}
    x.setTransform(2,0,0,2,0,0);x.strokeStyle=lt?tn.thumb:"rgba(240,215,160,.95)";x.lineWidth=2;x.shadowColor=lt?tn.thumbGlow:"rgba(240,215,160,.8)";x.shadowBlur=8;
    x.beginPath();x.arc(W/2,H*.42,R,0,6.283);x.stroke()})}

/* ---------- settings menu: five groups (side menu; ?menu=tabs or tiles shows the other styles) ---------- */
const SGROUPS=[["general","General","Brain, answers and tone",'<path d="M4 6h10M18 6h2M4 12h4M12 12h8M4 18h12M20 18h0"/><circle cx="16" cy="6" r="2"/><circle cx="10" cy="12" r="2"/><circle cx="18" cy="18" r="2"/>'],
  ["voice","Voice","Your voice, listening and speaking",'<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3"/>'],
  ["look","Look","Theme, inside the O, layout",'<circle cx="12" cy="12" r="8.5"/><circle cx="12" cy="12" r="4"/>'],
  ["sounds","Sounds","Launch sound and chimes",'<path d="M4 10v4h4l5 4V6L8 10H4z"/><path d="M16.5 9a4 4 0 0 1 0 6M19 6.5a7.5 7.5 0 0 1 0 11"/>'],
  ["privacy","Privacy","What Orion can do and keep",'<path d="M12 3l7 3v5c0 4.5-3 8.3-7 10-4-1.7-7-5.5-7-10V6l7-3z"/><path d="M9 12l2 2 4-4"/>']];
const MENU=["side","tabs","tiles"].includes(new URLSearchParams(location.search).get("menu"))?new URLSearchParams(location.search).get("menu"):"side";
const narrowSet=matchMedia("(max-width:760px)");
let sg="general",sgInside=false;
$("snav").innerHTML=SGROUPS.map(([k,n,d,ic])=>`<button type="button" data-sg="${k}"><svg class="i" viewBox="0 0 24 24">${ic}</svg><span>${n}<small>${d}</small></span></button>`).join("");
function setGroup(k,inside=true){sg=k;sgInside=inside;const set=$("v-ctrl").querySelector(".set");set.className="set menu-"+MENU+(inside?" inside":"");
  document.querySelectorAll("#snav button").forEach(b=>{const on=b.dataset.sg===k&&(inside||(MENU!=="tiles"&&!narrowSet.matches));b.classList.toggle("on",on);b.setAttribute("aria-current",on?"true":"false")});
  document.querySelectorAll(".spane").forEach(p=>p.classList.toggle("on",p.dataset.g===k));
  if(k==="look")requestAnimationFrame(paintThumbs)}
document.querySelectorAll("#snav button").forEach(b=>b.onclick=()=>{setGroup(b.dataset.sg,true);$("v-ctrl").scrollTop=0});
$("sback").onclick=()=>{setGroup(sg,false);$("v-ctrl").scrollTop=0};
const homeFirst=()=>MENU==="tiles"||(MENU==="side"&&narrowSet.matches);
narrowSet.addEventListener("change",()=>setGroup(sg,!homeFirst()||sgInside));
setGroup("general",!homeFirst());
/* live preview in Look: the backdrop and the O as they are now, drawn small */
let pvGL=null,pvO=null;
function drawPreview(t){const bg=$("lpbg"),W=bg.clientWidth,H=bg.clientHeight;if(!W)return;
  if(!pvGL)pvGL=createBackdropRenderer(bg);if(!pvO)pvO=mk($("lpo"));
  const R=H*.3;
  if(pvGL)pvGL.draw({W,H,dq:1,sq:1,th:curTheme,cx:W/2,cy:H/2,R,inside:P.inside,t:20+bgS.tf,e:bgS.e,tk:0,br:0,sl:0,c:cur.c,mx:0,my:0});
  pvO.ctx.clearRect(0,0,pvO.W,pvO.H);orb(pvO,R,t,false,.5)}
const INSIDE_DESC={glow:"A soft light in the O, in the colour of what Orion is doing",clear:"The backdrop shows straight through the O",lens:"The O is a glass lens: the backdrop a little magnified behind it",shadow:"The backdrop is shaded inside the O",react:"Faint shading that deepens while Orion thinks and works"};

/* ---------- views ---------- */
const VIEWS={assistant:"v-chat",desktop:"v-desk",controls:"v-ctrl"};let V="assistant";
function sizeStage(){document.documentElement.style.setProperty("--sh",$("stage").offsetHeight+"px")}
function show(v){if(!VIEWS[v])v="assistant";V=v;for(const k in VIEWS)$(VIEWS[k]).classList.toggle("on",k===v);
  if(location.hash.slice(1)!==v)history.replaceState(null,"","#"+v);sizeStage();bgDirty=true;if(v==="controls")requestAnimationFrame(paintThumbs)}
/* no top bar: the gear opens Settings and Done (or Escape) comes back. The desktop app view shows by itself
 * in the desktop app; in a browser it is a preview, from the foot of Settings. */
$("setb").onclick=()=>show("controls");$("setx").onclick=()=>show("assistant");$("deskprev").onclick=()=>show("desktop");
addEventListener("hashchange",()=>show(location.hash.slice(1)));
const sro=new ResizeObserver(sizeStage);sro.observe($("stage"));

/* ---------- briefing ---------- */
function panels(o){panelsOpen=o;$("panels").classList.toggle("open",o);$("brief").classList.toggle("on",o);$("brief").setAttribute("aria-pressed",o)}
$("brief").onclick=()=>panels(!panelsOpen);
document.querySelectorAll(".pn").forEach(el=>el.addEventListener("pointerenter",()=>{if(innerWidth>=1240)uiSound("card")}));

/* ---------- conversation ---------- */
const SAMPLE=[{w:"me",t:"What's on my plate this afternoon?"},{w:"or",t:"Three things: the design review at 2:00, a call with Sam at 3:30, and the Q1 notes are due by 5. Want me to block an hour to finish the notes?"}];
/* The old sample chat is no longer shown; drop it from saved history too. */
const isSample=m=>SAMPLE.some(x=>x.w===m.w&&x.t===m.t);
msgs=[];
try{const m=JSON.parse(localStorage.getItem(config.storage.historyKey)||"null");if(P.hist&&Array.isArray(m)&&m.length)msgs=m.filter(x=>x.w!=="steps"&&!isSample(x))}catch(e){}
document.body.classList.toggle("preview",config.ai.backend==="preview");
const NOTE=config.ai.backend==="preview"?"Preview. Orion isn't connected to a model yet, so replies, briefing cards and actions are samples."
  :`Answers come from Claude (${config.ai.models.cloud}). Briefing cards and actions are still samples.`;
function render(){const cut=msgs.map(m=>m.w).lastIndexOf("me"),lastOr=msgs.map(m=>m.w).lastIndexOf("or");document.body.classList.toggle("has-convo",msgs.length>0);
  $("convo").innerHTML=`<p class="note">${esc(NOTE)}</p>`+msgs.map((m,i)=>{const o=i<cut?" old":"";
  if(m.w==="me")return (m.f&&m.f.length?`<div class="mfs${o}">${m.f.map(fileChip).join("")}</div>`:"")+(m.t?`<div class="msg me${o}">${esc(m.t)}</div>`:"");
  if(m.w==="steps")return `<div class="steps${o}">${m.items.map((s,j)=>`<div class="${j<m.at?"done":j===m.at?"now":""}"><i></i>${esc(s)}</div>`).join("")}</div>`;
  if(m.w==="ask")return `<div class="ask${o}"><b>Needs your OK</b><p>${esc(m.t)}</p>${m.res?`<div class="res">${esc(m.res)}</div>`:`<div class="row2"><button class="btn pri" data-act="yes">Approve</button><button class="btn" data-act="no">Not now</button></div>`}</div>`;
  const ctl=i===lastOr&&m.done!==false&&m.t?`<div class="racts"><button type="button" data-ra="again" aria-label="Play this answer again"><svg class="i" viewBox="0 0 24 24"><path d="M3 12a9 9 0 1 0 3-6.7M3 4v4h4"/></svg>Again</button><button type="button" data-ra="speed" aria-label="Speaking speed, ${speedLabel()}">${speedLabel()}</button></div>`:"";
  return `<div class="msg or${o}"><b>Orion</b><p>${esc(m.t)}${m.stopped?"<em>Stopped</em>":""}</p><span class="cap" aria-hidden="true"></span>${ctl}</div>`}).join("");
  $("convo").scrollTop=1e6;
  const lo=[...msgs].reverse().find(m=>m.w==="or"||m.w==="ask");if(lo)$("bubtx").textContent=lo.t;$("bask").hidden=!(lo&&lo.w==="ask"&&!lo.res)}
/* Speaking speed: the quick button steps through these (Settings → Speed has the fine control). */
const SPEEDS=[.8,1,1.2,1.4],speedLabel=()=>`${+(+P.rate).toFixed(2)}×`;
document.addEventListener("click",e=>{const b=e.target.closest("[data-ra]");if(!b)return;
  if(b.dataset.ra==="again"){const m=[...msgs].reverse().find(x=>x.w==="or"&&x.t);if(m)core.replay(m.t)}
  else{P.rate=SPEEDS.find(v=>v>+P.rate+.001)??SPEEDS[0];sync();save();render()}});
/* Picture cards beside the O for the weather, times and places Orion mentions (ui/mention-cards.js). */
const CARD_ICONS={...WEATHER_ICONS,clock:'<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',pin:'<path d="M12 21s-7-6.2-7-11.5a7 7 0 0 1 14 0C19 14.8 12 21 12 21z"/><circle cx="12" cy="9.5" r="2.5"/>'};let cardsKey="";
function setCards(list){const k=JSON.stringify(list);if(k===cardsKey)return;cardsKey=k;
  $("pcards").innerHTML=list.map(c=>`<div class="pcard ${c.kind}"><svg class="i" viewBox="0 0 24 24">${CARD_ICONS[c.icon]||""}</svg><div><b>${esc(c.label)}</b>${c.detail?`<small>${esc(c.detail)}</small>`:""}</div></div>`).join("")}
/* The caption with the word being spoken glowing. */
const capHTML=c=>{const i=c.lastIndexOf(" ");return i<0?`<b class="w">${esc(c)}</b>`:esc(c.slice(0,i+1))+`<b class="w">${esc(c.slice(i+1))}</b>`};
/* A photo or file as a small chip: its thumbnail (or its kind) and its name. */
const FILE_LABEL={pdf:"PDF",text:"TXT",image:"IMG"};
function fileChip(f,i){const pic=f.th&&/^data:image\/jpeg;base64,/.test(f.th)?`<img src="${f.th}" alt="">`:`<i class="fi">${FILE_LABEL[f.k]||"FILE"}</i>`;
  return `<span class="fchip">${pic}<span>${esc(f.n||"")}</span>${i!=null&&typeof i==="number"&&f.rm?`<button type="button" data-rm="${i}" aria-label="Remove ${esc(f.n||"file")}">×</button>`:""}</span>`}
/* What the assistant core asks the screen to do. Drawing only: no decisions here. */
const ui={
  addUser(t,f=[]){msgs=[...msgs,f.length?{w:"me",t,f}:{w:"me",t}];render();save()},
  addOrion(t){msgs=[...msgs,{w:"or",t}];render();save()},
  showSteps(items,at){let m=msgs.find(x=>x.w==="steps");if(!m){m={w:"steps",items,at};msgs=[...msgs,m]}m.items=items;m.at=at;prog={n:items.length,at};
    if(LAY==="minimal"){statusOverride=items[at]||null;renderState()}render()},
  clearSteps(){prog=null;if(statusOverride&&LAY==="minimal"){statusOverride=null;renderState()}if(msgs.some(m=>m.w==="steps")){msgs=msgs.filter(m=>m.w!=="steps");render()}},
  askApproval(t){msgs=[...msgs,{w:"ask",t}];render()},
  settleApproval(res){const a=[...msgs].reverse().find(m=>m.w==="ask"&&!m.res);if(a){a.res=res;render();save()}},
  speak(text,{mode,signal,again}={}){return new Promise(resolve=>{if(again){const i=msgs.map(m=>m.w).lastIndexOf("or");if(i>=0&&msgs[i].t===text)msgs.splice(i,1)}
    msgs=[...msgs,{w:"or",t:"",done:false}];render();setCards([]);
    const words=text.split(" "),idx=[];let c=0;words.forEach(w=>{idx.push(c);c+=w.length+1});let shown=0,ended=false;
    const off=()=>signal&&signal.aborted;
    const showTo=n=>{n=Math.min(words.length,n);if(n<=shown)return;shown=n;const m={w:"or",t:words.slice(0,n).join(" "),done:false};msgs[msgs.length-1]=m;
      const el=$("convo").querySelector(".msg.or:last-child p");if(el)el.textContent=m.t;$("bubtx").textContent=m.t;$("convo").scrollTop=1e6;
      const cap=$("convo").querySelector(".msg.or:last-child .cap");const said=captionAt(text,m.t.length);if(cap)cap.innerHTML=capHTML(said);setCards(mentionCards(said))};
    const end=()=>{if(ended)return;ended=true;if(!off()){showTo(words.length);msgs[msgs.length-1].done=true;render();sfx("done");save()}resolve()};
    if(signal)signal.addEventListener("abort",end,{once:true});
    const voiced=say(text,ch=>{if(off())return;let n=0;while(n<idx.length&&idx[n]<=ch)n++;showTo(n)},end);
    if(!voiced){const tick=()=>{if(off()||ended)return;showTo(shown+1);if(shown<words.length)setTimeout(tick,mode==="quick"?60:80);else end()};tick();return}
    let last=0,stall=0;const guard=()=>{if(off()||ended)return;if(cloudVoice.waiting)stall=0;else if(shown===last){if(++stall>2)showTo(shown+1)}else stall=0;last=shown;setTimeout(guard,380)};setTimeout(guard,800);
    setTimeout(end,words.length*700+4000)})},
  stopSpeaking(){if(SY)SY.cancel();cloudVoice.cancel()},
  markStopped(){const last=msgs[msgs.length-1];if(last&&last.w==="or"&&last.done===false){last.stopped=1;render();save()}},
  showBriefing(){panels(true)},
  setBusy(b){busy=b;renderState()},
  wake(){wakeUp(true)},
};
const ai=createAIClient({config,backends:{preview:createPreviewBackend(),cloud:createCloudBackend()},isOnline:()=>navigator.onLine&&!offline});
const core=createAssistant({config,machine:M,ai,tools:createDefaultTools({config}),ui,getSettings:()=>P});
/* ---------- photos and files: the paperclip, drag and drop, paste ---------- */
let pending=[],reading=0;
function renderTray(){const a=$("atts");a.hidden=!pending.length&&!reading;
  a.innerHTML=pending.map((f,i)=>fileChip({n:f.name,k:f.kind,th:f.thumb,rm:1},i)).join("")+(reading?`<span class="fchip"><i class="fi">…</i><span>Opening</span></span>`:"");
  $("q").placeholder=pending.length?"Ask about this, or tap the mic":"Ask Orion anything"}
$("atts").onclick=e=>{const b=e.target.closest("[data-rm]");if(!b)return;pending.splice(+b.dataset.rm,1);renderTray();if(!pending.length&&LAY==="minimal"&&!$("q").value)setTyping(false)};
async function addFiles(list){const files=[...(list||[])];if(!files.length)return;
  const{accept,problems}=checkFiles(files,pending.length+reading,config);reading+=accept.length;renderTray();
  if(accept.length&&LAY==="minimal")setTyping(true);
  for(const{file,kind}of accept){try{pending.push(await readFile(file,kind,config))}catch(e){problems.push(ATTACH_MESSAGES.unreadable(file.name||"That file"))}reading--;renderTray()}
  if(problems.length)notice(problems.join(" "));if(LAY==="minimal"&&pending.length)$("q").focus()}
$("att").onclick=()=>$("file").click();
$("file").onchange=()=>{addFiles($("file").files);$("file").value=""};
let dragN=0;const hasFiles=e=>[...(e.dataTransfer?.types||[])].includes("Files");
addEventListener("dragenter",e=>{if(!hasFiles(e))return;e.preventDefault();dragN++;document.body.classList.add("dropping")});
addEventListener("dragover",e=>{if(hasFiles(e))e.preventDefault()});
addEventListener("dragleave",e=>{if(!hasFiles(e))return;if(--dragN<=0){dragN=0;document.body.classList.remove("dropping")}});
addEventListener("drop",e=>{if(!hasFiles(e))return;e.preventDefault();dragN=0;document.body.classList.remove("dropping");if(V!=="assistant")show("assistant");addFiles(e.dataTransfer.files)});
addEventListener("paste",e=>{const f=[...(e.clipboardData?.files||[])];if(!f.length||V!=="assistant")return;e.preventDefault();addFiles(f)});
const send=t=>{convo=false;const files=pending;pending=[];renderTray();core.send(t,{files})},stop=()=>{convo=false;return core.stop()},answerAsk=yes=>core.answerApproval(yes);
$("form").onsubmit=e=>{e.preventDefault();if((busy||S==="speaking")&&!$("q").value.trim()&&!pending.length){stop();return}send($("q").value);$("q").value="";if(LAY==="minimal"){$("q").blur();setTyping(false)}};
$("bform").onsubmit=e=>{e.preventDefault();send($("bq").value);$("bq").value=""};
document.querySelectorAll("#sugg button").forEach(b=>b.onclick=()=>send(b.textContent));
document.addEventListener("click",e=>{const b=e.target.closest("[data-act]");if(b)answerAsk(b.dataset.act==="yes")});
$("cv").onclick=()=>{if(S==="sleeping")wakeUp();else if(busy||S==="speaking")stop();else if(S==="listening"){convo=autoHeard=false;setState("idle")}};
/* ---------- voice typing (voice/listen.js; asks first, never on Local) ---------- */
const REC=findRecognition(window);
/* A short line under the message box; with actions it stays until answered. */
function notice(text,actions=""){clearTimeout(noticeT);$("hint").innerHTML=esc(text)+actions;
  if(text&&!actions)noticeT=setTimeout(()=>{$("hint").textContent=""},config.timeouts.noticeMs)}
const heardNothing=r=>{$("q").value="";const quiet=autoHeard&&r==="nothing";autoHeard=false;convo=false;if(S==="listening")setState("idle");
  notice(quiet?LISTEN_MESSAGES.closed:LISTEN_MESSAGES[r]||LISTEN_MESSAGES.failed)};
function listenStart(){
  if(busy||S==="speaking")stop();
  listener=listener||createListener({Recognition:REC,lang:navigator.language||"en-GB",
    onInterim:t=>{$("q").value=t;M.extend()},
    onFinal:t=>{$("q").value="";autoHeard=false;send(t);convo=true},
    onEnd:heardNothing,onError:heardNothing});
  setState("listening");if(S!=="listening")return;
  $("mic").classList.add("live");$("q").value="";$("q").placeholder="Listening…";clearTimeout(noticeT);$("hint").textContent="Listening. Tap the mic when you've finished.";
  listener.start()}
const drawer=o=>{if(LAY!=="minimal")o=false;document.body.classList.toggle("show-all",o);$("hist").setAttribute("aria-pressed",o);if(o)$("convo").scrollTop=1e6};
$("hist").onclick=()=>drawer(!document.body.classList.contains("show-all"));
const setTyping=o=>{document.body.classList.toggle("typing",o);if(o)$("q").focus()};
$("kbd").onclick=()=>setTyping(true);
$("q").addEventListener("blur",()=>{if(!$("q").value.trim()&&!pending.length&&S!=="listening")setTimeout(()=>{if(document.activeElement!==$("q"))setTyping(false)},150)});
/* Tap the mic to start, tap again to send. Or hold it (or the space bar) while you talk and let go to send. */
function micPress(){
  if(S==="listening"){if(listener&&listener.active)listener.finish();else setState("idle");return "finish"}
  if(!REC){notice(LISTEN_MESSAGES.unsupported);return "no"}
  if(P.brain==="local"){notice(LISTEN_MESSAGES.local);return "no"}
  if(!P.voiceOK){notice("Voice typing uses your browser's speech service (Apple in Safari, Google in Chrome): what you say is sent there to be turned into text. ",
    '<span class="hact"><button type="button" class="btn pri" id="vok">Use voice typing</button><button type="button" class="btn" id="vno">Not now</button></span>');return "no"}
  listenStart();return S==="listening"?"start":"no"}
let press=null;
const pressDown=()=>{const r=micPress();press=r==="start"?performance.now():null};
const pressUp=()=>{if(press!==null&&performance.now()-press>=config.timeouts.holdToTalkMs&&listener&&listener.active)listener.finish();press=null};
$("mic").addEventListener("pointerdown",e=>{if(e.button!==0)return;e.preventDefault();pressDown()});
$("mic").addEventListener("pointerup",pressUp);$("mic").addEventListener("pointercancel",pressUp);
$("mic").addEventListener("contextmenu",e=>e.preventDefault());
$("mic").onclick=e=>{if(e.detail===0)micPress()}; // keyboard: Enter on the focused button
const typingIn=t=>/^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName)||t.isContentEditable;
addEventListener("keydown",e=>{
  if(V!=="assistant"||!$("start").hidden||e.metaKey||e.ctrlKey||e.altKey||typingIn(e.target))return;
  if(e.key===" "&&!/^(BUTTON|A)$/.test(e.target.tagName)){e.preventDefault();if(!e.repeat)pressDown();return}
  if(e.key==="\\"){e.preventDefault();P.layout=P.layout==="split"?"minimal":"split";applyLayout();sync();save();return}
  if(LAY==="minimal"&&e.key.length===1&&!document.body.classList.contains("typing"))setTyping(true); // the key goes into the box
});
addEventListener("keyup",e=>{if(e.key===" ")pressUp()});
/* Phones: swipe up for the whole conversation, down to close it. */
let swipe=null;
$("v-chat").addEventListener("touchstart",e=>{const t=e.touches[0];swipe=e.touches.length===1&&!typingIn(e.target)?{x:t.clientX,y:t.clientY,top:$("convo").scrollTop}:null},{passive:true});
$("v-chat").addEventListener("touchend",e=>{if(!swipe)return;const t=e.changedTouches[0],dx=t.clientX-swipe.x,dy=t.clientY-swipe.y,open=document.body.classList.contains("show-all");
  if(Math.abs(dy)>config.ui.swipePx&&Math.abs(dx)<Math.abs(dy)*.6){if(dy<0&&!open&&document.body.classList.contains("has-convo"))drawer(true);else if(dy>0&&open&&swipe.top<=0)drawer(false)}swipe=null},{passive:true});
document.addEventListener("click",e=>{if(e.target.id==="vok"){P.voiceOK=true;save();sync();listenStart()}else if(e.target.id==="vno")notice("")});
const syncMode=()=>{$("mode").textContent=DEPTHS[P.depth].label;$("mode").setAttribute("aria-label","Answer depth: "+DEPTHS[P.depth].full)};
$("mode").onclick=()=>{const k=Object.keys(DEPTHS);P.depth=k[(k.indexOf(P.depth)+1)%3];sync();save()};

/* ---------- boot, sleep, wake ---------- */
const greet=()=>{const h=new Date().getHours();return (h<5?"Good evening":h<12?"Good morning":h<18?"Good afternoon":"Good evening")+(P.callme?`, ${P.callme}`:"")};
let launchT=0;
function runBoot(quiet,{launch=false,force=false}={}){bootT=performance.now();boot=0;mark.launch(launchTiming());
  document.body.classList.add("launching");clearTimeout(launchT);launchT=setTimeout(()=>document.body.classList.remove("launching"),(letterTimes(P.launch.sound)[4]+config.timeouts.wordmarkHoldMs/1000)*1000);
  statusOverride=quiet?null:greet();setState("idle");if(launch)playLaunch({force});else sfx("wake");setTimeout(()=>{statusOverride=null;if(S==="idle")setState("idle")},2600)}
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
/* the weather symbol beside the temperature: from the description, with the moon at night */
const paintWeather=d=>{const el=$("wxi");if(el)el.innerHTML=weatherIcon(conditionOf($("wxd").textContent),isNight(d,{from:config.ui.nightFromHour,to:config.ui.nightToHour}))};
const clock=()=>{const d=new Date();paintWeather(d);if(activeTheme(P,d)!==curTheme)sync();$("clock").textContent=d.toLocaleTimeString([],{hour:"numeric",minute:"2-digit"});$("rTime").textContent=d.toLocaleTimeString([],{hour:"2-digit",minute:"2-digit"});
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
$("thopts").innerHTML=Object.entries(THEMES).map(([k,t])=>`<button class="op" data-th="${k}"><span class="thumb"><canvas data-th="${k}"></canvas><svg viewBox="0 0 420 100" aria-hidden="true">${wmInner(t.wordmark)}</svg></span><div>${t.name}${t.mockup?'<span class="tag">Mockup</span>':""}</div><small>${t.desc}</small></button>`).join("");
{const opts=Object.entries(THEMES).map(([k,t])=>`<option value="${k}">${esc(t.name)}</option>`).join("");$("autoday").innerHTML=$("autonight").innerHTML=opts}
$("letter").innerHTML=`<option value="match">Match the theme</option>`+Object.entries(WM).map(([k,w])=>`<option value="${k}">${w.name}</option>`).join("");
$("wvopts").innerHTML=Object.entries(WV).map(([k,w])=>`<button class="op" data-wv="${k}"><canvas class="pv"></canvas><div>${w.n}</div><small>${w.d}</small></button>`).join("");
const wvPrev=[...document.querySelectorAll("#wvopts .op")].map(b=>({k:b.dataset.wv,o:mk(b.querySelector("canvas"))}));
$("sdopts").innerHTML=Object.entries(SOUNDS).map(([k,s])=>`<div class="op" data-sd="${k}" role="button" tabindex="0"><div>${s.n}</div><small>${s.d}</small>${k==="off"?"":`<button class="play" data-try="${k}" aria-label="Play ${s.n}"><svg viewBox="0 0 24 24"><path d="M8 5l11 7-11 7z"/></svg></button>`}</div>`).join("");
$("lsopts").innerHTML=Object.entries(LAUNCH_SOUNDS).map(([k,s])=>`<div class="op" data-ls="${k}" role="button" tabindex="0"><div>${s.name}</div><small>${s.desc}</small><button class="play" data-lstry="${k}" aria-label="Play ${s.name}"><svg viewBox="0 0 24 24"><path d="M8 5l11 7-11 7z"/></svg></button></div>`).join("");
$("lwhen").innerHTML=Object.entries(LAUNCH_WHEN).map(([k,l])=>`<option value="${k}">${l}</option>`).join("");
$("evs").innerHTML=[["wake","Wake"],["listen","Listening"],["done","Done"],["confirm","Needs OK"],["error","Error"],["sleep","Sleep"]].map(([e,n])=>`<button class="btn" data-ev="${e}">${n}</button>`).join("");
function sync(){
  document.querySelectorAll("#brain button").forEach(b=>b.classList.toggle("on",b.dataset.b===P.brain));$("bdesc").textContent=BD[P.brain];
  document.querySelectorAll("#depth button").forEach(b=>b.classList.toggle("on",b.dataset.d===P.depth));$("ddesc").textContent=DEPTHS[P.depth].desc;
  document.querySelectorAll("#inside button").forEach(b=>b.classList.toggle("on",b.dataset.in===P.inside));$("indesc").textContent=INSIDE_DESC[P.inside]||"";
  document.querySelectorAll("#layout button").forEach(b=>b.classList.toggle("on",b.dataset.lay===P.layout));$("laydesc").textContent=LAYOUTS[P.layout].desc+(matchMedia("(pointer:fine)").matches?" Press \\ to switch.":"");
  $("tone").value=P.tone;$("tdesc").textContent=TONES[P.tone].desc;$("callme").value=P.callme;
  document.querySelectorAll(".sw[data-p]").forEach(b=>b.setAttribute("aria-checked",!!P[b.dataset.p]));
  document.querySelectorAll(".sw[data-a]").forEach(b=>b.setAttribute("aria-checked",!!P.abil[b.dataset.a]));
  curTheme=activeTheme(P);document.querySelectorAll("button[data-th]").forEach(b=>b.classList.toggle("on",b.dataset.th===curTheme));
  {const A=P.auto;$("autoon").setAttribute("aria-checked",!!A.on);document.querySelectorAll(".auto-row").forEach(r=>r.hidden=!A.on);
   $("autoday").value=A.day;$("autonight").value=A.night;$("autofrom").value=A.from;$("autoto").value=A.to;
   $("autodesc").textContent=A.on?`${THEMES[A.day].name} from ${A.from} to ${A.to}, ${THEMES[A.night].name} the rest of the time. Picking a theme above turns this off.`:"A bright theme for the working day and another for the evening"}$("letter").value=P.letter;$("bgs").value=P.bgs;$("bgsv").textContent=Math.round(P.bgs*100)+"%";
  $("bg").style.opacity=.25+.75*P.bgs;document.body.classList.toggle("light",isLight());document.body.classList.toggle("cool",THM().light==="cool");applyWM();bgDirty=true;
  document.querySelectorAll("[data-wv]").forEach(b=>b.classList.toggle("on",b.dataset.wv===P.wave));
  document.querySelectorAll("[data-sd]").forEach(b=>b.classList.toggle("on",b.dataset.sd===P.sound));
  document.querySelectorAll("[data-ls]").forEach(b=>b.classList.toggle("on",b.dataset.ls===P.launch.sound));$("lwhen").value=P.launch.when;
  $("wave").style.display=P.wave==="off"?"none":"";
  $("wake").value=P.wake;$("wsize").value=P.wsize;$("wsizev").textContent=P.wsize;$("wop").value=P.wop;$("wopv").textContent=(+P.wop).toFixed(2);$("corner").value=P.corner;
  $("ownrow").hidden=config.voice.backend!=="cloud";
  $("rate").value=P.rate;$("ratev").textContent=(+P.rate).toFixed(2);$("pitch").value=P.pitch;$("pitchv").textContent=(+P.pitch).toFixed(2);
  $("vol").value=P.vol;$("volv").textContent=Math.round(P.vol*100)+"%";
  document.querySelectorAll("#dsl input").forEach(i=>{i.value=P[i.dataset.k];i.nextElementSibling.textContent=P[i.dataset.k]});
  applyWM();place();syncMode();clock();renderState()}
document.querySelectorAll("#brain button").forEach(b=>b.onclick=()=>{P.brain=b.dataset.b;sync();save()});
document.querySelectorAll("#depth button").forEach(b=>b.onclick=()=>{P.depth=b.dataset.d;sync();save()});
document.querySelectorAll("#layout button").forEach(b=>b.onclick=()=>{P.layout=b.dataset.lay;applyLayout();sync();save()});
document.querySelectorAll("#inside button").forEach(b=>b.onclick=()=>{P.inside=b.dataset.in;bgDirty=true;sync();save();paintThumbs()});
document.querySelectorAll(".sw[data-p],.sw[data-a]").forEach(b=>b.onclick=()=>{if(b.dataset.p)P[b.dataset.p]=!P[b.dataset.p];else P.abil[b.dataset.a]=!P.abil[b.dataset.a];sync();save()});
document.querySelectorAll("button[data-th]").forEach(b=>b.onclick=()=>{P.theme=b.dataset.th;P.auto.on=false;bgDirty=true;sync();save()});
$("autoon").onclick=()=>{P.auto.on=!P.auto.on;sync();save()};
[["autoday","day"],["autonight","night"],["autofrom","from"],["autoto","to"]].forEach(([id,k])=>$(id).onchange=e=>{if(e.target.value){P.auto[k]=e.target.value;sync();save()}});
$("letter").onchange=e=>{P.letter=e.target.value;sync();save()};
$("bgs").oninput=e=>{P.bgs=+e.target.value;sync();save()};
document.querySelectorAll("[data-wv]").forEach(b=>b.onclick=()=>{P.wave=b.dataset.wv;sync();save()});
document.querySelectorAll("[data-sd]").forEach(b=>{const pick=()=>{P.sound=b.dataset.sd;sync();save();sfx("done")};b.onclick=e=>{if(!e.target.closest(".play"))pick()};b.onkeydown=e=>{if(e.target===b&&(e.key==="Enter"||e.key===" ")){e.preventDefault();pick()}}});
document.querySelectorAll("[data-ls]").forEach(b=>{const pick=()=>{P.launch.sound=b.dataset.ls;sync();save()};b.onclick=e=>{if(!e.target.closest(".play"))pick()};b.onkeydown=e=>{if(e.target===b&&(e.key==="Enter"||e.key===" ")){e.preventDefault();pick()}}});
document.querySelectorAll("[data-lstry]").forEach(b=>b.onclick=()=>{const k=b.dataset.lstry;mark.launch(LAUNCH_SOUNDS[k].timing);playLaunch({force:true,key:k})});
$("lwhen").onchange=e=>{P.launch.when=e.target.value;save()};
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
$("clear").onclick=()=>{core.reset();msgs=[];render();save()};

/* ---------- developer drawer ---------- */
$("dst").innerHTML=Object.keys(ST).map(s=>`<button class="btn" data-s="${s}">${ST[s].label}</button>`).join("");
document.querySelectorAll("#dst button").forEach(b=>b.onclick=()=>window.orion.setState(b.dataset.s));
const DS=[["glow","Glow",0,2,.05],["halo","Particles",0,900,10],["spin","Spin speed",0,3,.05],["size","Orb size",.6,1.3,.01],["hud","Chart rings",0,1,1]];
$("dsl").innerHTML=DS.map(([k,l,a,b,s])=>`<label class="sl">${l}<input type="range" data-k="${k}" min="${a}" max="${b}" step="${s}"><span class="val"></span></label>`).join("");
document.querySelectorAll("#dsl input").forEach(i=>i.oninput=()=>{bgDirty=true;P[i.dataset.k]=+i.value;i.nextElementSibling.textContent=i.value;save()});
const dev=o=>$("dev").classList.toggle("open",o);
$("devopen").onclick=()=>dev(true);$("devclose").onclick=()=>dev(false);
$("boot").onclick=()=>{dev(false);show("assistant");runBoot(false,{launch:true,force:true})};
$("offl").onclick=()=>{offline=!offline;$("offl").textContent=offline?"Back online":"Simulate offline";clock()};
addEventListener("keydown",e=>{const typing=e.target.tagName==="INPUT";if(e.key==="`"&&!typing)dev(!$("dev").classList.contains("open"));
  if(e.key==="Escape"&&V!=="assistant"&&!$("dev").classList.contains("open")&&!e.target.closest?.("input,textarea,select,dialog")){show("assistant");return}
  if(e.key==="Escape"){if(busy||S==="speaking")stop();else if(S==="listening"){convo=autoHeard=false;setState("idle")}else if(document.body.classList.contains("show-all"))drawer(false);
    else if(document.body.classList.contains("typing")&&!$("q").value){$("q").blur();setTyping(false)}else{dev(false);$("bub").classList.remove("open")}}});
$("copy").onclick=async()=>{try{await navigator.clipboard.writeText(JSON.stringify(P,null,2));$("copy").textContent="Copied"}catch(e){$("copy").textContent="Copy blocked"}setTimeout(()=>$("copy").textContent="Copy settings",1500)};
$("reset").onclick=()=>{["glow","halo","spin","size","hud"].forEach(k=>P[k]=DEF[k]);sync();save()};

/* ---------- loop ---------- */
const reduce=matchMedia("(prefers-reduced-motion: reduce)");
/* without a voice, a level that rises and falls like speech: uneven syllables, in phrases with pauses */
const speechLike=u=>{const ph=Math.min(1,Math.max(0,(Math.sin(u*1.6)+.5*Math.sin(u*.61+1)+.75)*3));
  const sy=.5+.5*(.5*Math.sin(u*9.1)+.3*Math.sin(u*14.3+1)+.2*Math.sin(u*5.3+2));return ph*(.25+.75*sy)};
let last=performance.now();const orbSm={r:0,y:0},orbCss={r:0,y:0}; // the O's drawn size and centre, easing to where the layout puts them
function frame(now){const dt=Math.min((now-last)/1000,.05);last=now;const t=reduce.matches?0:now/1000,k=1-Math.exp(-dt*3);
  const bp=reduce.matches?1:Math.min(1,(now-bootT)/1800);boot=1-(1-bp)**3;
  const tg=ST[S],tc=stateColour(S);for(let i=0;i<3;i++)cur.c[i]=lerp(cur.c[i],tc[i],k);
  cur.spin=lerp(cur.spin,tg.spin,k);cur.think=lerp(cur.think,S==="thinking"?1:0,k);cur.listen=lerp(cur.listen,S==="listening"?1:0,k);
  cur.work=lerp(cur.work,S==="working"?1:S==="working_harder"?2:0,k);cur.conf=lerp(cur.conf,S==="confirm"?1:0,k);cur.err=lerp(cur.err,S==="error"?1:0,k);cur.gm=lerp(cur.gm,S==="sleeping"?.25:1,k*.7);
  vAmp*=Math.exp(-dt*4.5);let aT=0;if(S==="speaking")aT=ext!=null?ext:SY&&SY.speaking?Math.min(1,.08+.92*vAmp*(.55+.45*Math.abs(Math.sin(now/1000*13)))):speechLike(now/1000);
  else if(S==="listening")aT=.25+.2*Math.sin(now/260);else if(S==="working_harder")aT=.15+.1*Math.sin(now/90);else if(S==="working"||S==="thinking")aT=.08;
  cur.amp=lerp(cur.amp,aT,1-Math.exp(-dt*12));breath=lerp(breath,S==="speaking"&&!reduce.matches?cur.amp:0,1-Math.exp(-dt*1.6));
  if(V==="controls"&&sg==="look"&&sgInside)drawPreview(t);
  if(V==="assistant"){drawBg(now/1000,dt);{const L=LAYOUTS[LAY],tR=Math.min(big.W*L.r[0],big.H*L.r[1],Math.min(big.H*L.y,big.H*(1-L.y),big.W/2)/O_OUTER)*P.size,tY=big.H*L.y;
    if(!orbSm.r||reduce.matches){orbSm.r=tR;orbSm.y=tY}else{const e=1-Math.exp(-dt*3000/config.timeouts.orbEaseMs);orbSm.r+=(tR-orbSm.r)*e;orbSm.y+=(tY-orbSm.y)*e}
    const cf=orbSm.y/big.H;orb(big,orbSm.r,t,false,cf);if(Math.abs(orbSm.r-orbCss.r)>.5||Math.abs(orbSm.y-orbCss.y)>.5){orbCss.r=orbSm.r;orbCss.y=orbSm.y;const st=$("stage").style;st.setProperty("--orb-r",orbSm.r.toFixed(1)+"px");st.setProperty("--orb-cy",orbSm.y.toFixed(1)+"px")}if(prog)ring(big,orbSm.r,cf,now)}drawWave(wave,P.wave,t,S==="sleeping"?0:cur.amp,isLight()?cur.c.map(v=>v*.6):cur.c)}
  if(V==="desktop"){$("mini").style.opacity=S==="idle"&&!$("bub").classList.contains("open")?P.wop:S==="sleeping"?.5:1;orb(mini,P.wsize*.5,t,true)}
  if(V==="controls"){const pa=Math.min(1,.3+.7*Math.abs(Math.sin(now/1000*6.3)*Math.sin(now/1000*2.1+1)));wvPrev.forEach(p=>drawWave(p.o,p.k,t,p.k==="off"?0:pa,[232,207,150]))}
  requestAnimationFrame(frame)}
applyLayout();WIDE.addEventListener("change",applyLayout);
render();sync();show(location.hash.slice(1)||"assistant");requestAnimationFrame(frame);
/* Start screen: when the launch will play, one click (or key) lets the browser play its sound,
 * so the letters and the chord always arrive together. */
if(shouldPlayLaunch({when:P.launch.when,last:P.launch.last,today:dayKey()})){
  const st=$("start");st.hidden=false;
  if(matchMedia("(pointer:coarse)").matches){st.querySelector(".stx").textContent="Tap anywhere to begin";st.querySelector(".ssub").hidden=true}
  const begin=e=>{if(e.type==="keydown"){if(e.metaKey||e.ctrlKey||e.altKey)return;e.preventDefault();e.stopImmediatePropagation()}
    removeEventListener("keydown",begin,true);st.removeEventListener("pointerdown",begin);
    st.classList.add("out");setTimeout(()=>{st.hidden=true},config.timeouts.startFadeMs);
    const a=ac();Promise.resolve(a&&a.state!=="running"?a.resume():0).catch(()=>{}).finally(()=>runBoot(false,{launch:true}))};
  st.addEventListener("pointerdown",begin);addEventListener("keydown",begin,true)}
else runBoot(false,{launch:true});
}
