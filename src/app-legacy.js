/* Temporary: the rest of the original app script, now mostly wiring. Later restructure steps move each part
 * into its own module, then delete this file. Moved out so far: shaders, state machine, themes, backdrop
 * renderer, the conversation logic (core/assistant.js), settings (settings.js), sounds (audio/sounds.js),
 * the device voice (voice/device-voice.js), drawing the O (ui/orb.js), the waveform (ui/waveform.js)
 * and the Settings menu (ui/settings-menu.js). */
import { THEMES, LIGHT_TONES, activeTheme } from "./ui/backdrop/themes.js";
import { createBackdropRenderer, INSIDE } from "./ui/backdrop/renderer.js";
import { STATES, statusText } from "./state/states.js";
import { createStateMachine } from "./state/machine.js";
import { DEPTHS, TONES } from "./ai/prompts.js";
import { createAIClient } from "./ai/client.js";
import { createPreviewBackend, sleepIntent, closeIntent, endIntent, endReply, farewellReply, approvalIntent, ringIntent } from "./ai/backends/preview.js";
import { createCloudBackend } from "./ai/backends/cloud.js";
import { createLocalBackend, createHybridBackend } from "./ai/backends/local.js";
import { findRecognition, createListener, LISTEN_MESSAGES } from "./voice/listen.js";
import { conditionOf, isNight, weatherIcon, WEATHER_ICONS } from "./ui/weather-icons.js";
import { checkFiles, ATTACH_MESSAGES } from "./core/attachments.js";
import { readFile } from "./platform/files.js";
import { createBargeIn } from "./voice/barge-in.js";
import { createCloudVoice, VOICE_MESSAGES } from "./voice/speak.js";
import { createDeviceVoice } from "./voice/device-voice.js";
import { mentionCards } from "./ui/mention-cards.js";
import { captionAt } from "./ui/caption.js";
import { spoken } from "./voice/spoken.js";
import { createSleepPulse, clockDrift } from "./ui/sleep.js";
import { applyControl, findTheme, pickVoice, voiceGain } from "./tools/control.js";
import { curateVoices, shortName } from "./voice/device-voice.js";
import { createReminders, resolveWhen, alarmWhen, whenText } from "./core/reminders.js";
import { createCalculator, calcIntent, spokenSum, format as calcFormat } from "./core/calculator.js";
import { ALARM_SOUNDS, ALARM_VOLUMES, playAlarm, alarmSwell } from "./audio/alarm-sounds.js";
import { createNotes } from "./core/notes.js";
import { createTasks } from "./core/tasks.js";
import { createDefaultTools } from "./tools/index.js";
import { createAssistant } from "./core/assistant.js";
import { WORDMARKS, wordmarkMarkup, createWordmark, FIRST_O } from "./ui/wordmark.js";
import { METALS, metal, applyMetal } from "./ui/metal.js";
import { LAUNCH_SOUNDS, LAUNCH_WHEN, scheduleLaunch, shouldPlayLaunch, dayKey, letterTimes } from "./audio/launch.js";
import { scheduleBootMusic } from "./audio/boot-music.js";
import { scheduleGlassTap, glassNote } from "./audio/glass-tap.js";
import { createCineLaunch, cineTimeline } from "./ui/cine-launch.js";
import { createSounds, SOUNDS } from "./audio/sounds.js";
import { DEFAULT_SETTINGS, loadSettings, SPEAK_RINGS } from "./settings.js";
import { $, esc } from "./ui/dom.js";
import { createWeather, hereNow, roundPlace, hasPlace } from "./platform/weather.js";
import { createSampleSource, brief, findItem } from "./connectors/mail.js";
import { createOutlook } from "./connectors/outlook.js";
import { rgba, lerp, fitCanvas } from "./ui/draw.js";
import { createOrbPainter, O_OUTER } from "./ui/orb.js";
import { createRingWeather } from "./ui/ring-weather.js";
import { createPerfTest } from "./ui/perf-test.js";
import { datedMoment, momentUniform, ringWeather, MOMENT_NAMES } from "./ui/moments.js";
import { WAVES, drawWave } from "./ui/waveform.js";
import { createSettingsMenu } from "./ui/settings-menu.js";
import { specialDay, countdown, afterMidnight, nextAt, quietHour, ageOn, DAY_TOUCHES, DAY_NAMES } from "./ui/special-days.js";
import { createDateFx } from "./ui/date-fx.js";
import { playDateSound } from "./audio/date-sounds.js";
import { parseSettings, readOptions, groupName } from "./ui/settings-voice.js";
import { timeParts, dateParts, segments } from "./ui/clock-face.js";
import { createSpeedMeter } from "./ui/speed.js";
import { createPacer } from "./ui/pacer.js";
import { createCardOrbit } from "./ui/card-orbit.js";

export function startLegacyApp(config){
const DEF=DEFAULT_SETTINGS;
let P=loadSettings(localStorage,config.storage.settingsKey),msgs=[];
/* Layout trial (?layout=orb|split|minimal): the three simpler assistant pages, until one is chosen. */
/* Assistant page layout (styles/layouts.css): Minimal by default, or the conversation in a pane on
 * the right (Split, wide screens only). ?layout= overrides it for development. */
const LAYOUTS={minimal:{r:[.41,.35],y:.5,name:"Minimal",desc:"Orion and a mic. The answer shows while Orion replies, then fades. Start typing at any time to type instead."},
  split:{r:[.36,.32],y:.47,name:"Conversation pane",desc:"Orion on the left and the whole conversation in a pane on the right. Wide screens only; phones stay Minimal."}};
const LAY_URL=LAYOUTS[new URLSearchParams(location.search).get("layout")]?new URLSearchParams(location.search).get("layout"):"";
const WIDE=matchMedia("(min-width:900px)");let LAY="minimal";
function applyLayout(){const want=LAY_URL||P.layout;LAY=want==="split"&&WIDE.matches?"split":"minimal";const b=document.body.classList;
  b.add("lay");b.toggle("lay-minimal",LAY==="minimal");b.toggle("lay-split",LAY==="split");if(LAY==="split")b.remove("show-all","typing");
  document.documentElement.style.setProperty("--orb-y",LAYOUTS[LAY].y*100+"%");placeCards();if(typeof syncOrbit==="function")syncOrbit()}
/* In the conversation pane the cards are part of the conversation: they go at the end of it, one under another,
 * as on a phone; in Minimal they go back beside Orion. Called on a layout change and whenever a set opens. */
function toggleLayout(){P.layout=P.layout==="split"?"minimal":"split";applyLayout();sync();save()}
$("laymin").onclick=()=>{P.layout="minimal";applyLayout();sync();save()};
/* the latest message, if it is Orion's (the cards can sit after it in the conversation pane) */
function lastOr(){const ch=[...$("convo").children].filter(c=>!c.classList.contains("panels")),m=ch[ch.length-1];return m?.matches(".msg.or")?m:null}
/* where the cards sit among the messages (how many came before them), so later messages follow them */
let cardsAt=-1;
const withCards=(parts,n)=>{if(n&&cardsAt>=0)parts.splice(Math.min(cardsAt,parts.length),0,'<i data-cards hidden></i>');return parts};
function putCards(keep){const cv=$("convo"),ph=cv.querySelector(":scope>[data-cards]");keep.forEach(k=>ph?ph.before(k):cv.appendChild(k));ph?.remove()}
function placeCards(){const cv=$("convo"),split=LAY==="split";
  for(const id of ["panels","mailp"]){const el=$(id);if(split){if(el.parentNode!==cv||cv.lastElementChild!==el&&el.classList.contains("open")){cv.appendChild(el);cardsAt=msgs.length}}else if(el.parentNode===cv)cv.before(el)}
  if(split)requestAnimationFrame(()=>{cv.scrollTop=cv.scrollHeight})}
const RING_URL=new URLSearchParams(location.search).get("ring");
const speakRing=()=>SPEAK_RINGS.includes(RING_URL)?RING_URL:P.speakRing;
const save=()=>{try{localStorage.setItem(config.storage.settingsKey,JSON.stringify(P));if(P.hist)localStorage.setItem(config.storage.historyKey,JSON.stringify(msgs));else localStorage.removeItem(config.storage.historyKey)}catch(e){}};
let offline=false;

/* ---------- sounds (synthesised, no files) ---------- */
const sounds=createSounds({get:()=>P,reduceMotion:()=>reduce.matches});
const ac=()=>sounds.ac(),sfx=(e,k)=>sounds.sfx(e,k),uiSound=k=>sounds.uiSound(k);

/* ---------- voice (built-in device voices) ---------- */
const dvoice=createDeviceVoice({select:$("voice"),get:()=>P,esc,onFirstPress:()=>ac(),onVoices:()=>renderVoices()}),SY=dvoice.available?window.speechSynthesis:null;
/* Your own voice (ElevenLabs, through the Orion server) when it is set up and the brain isn't Local;
 * otherwise, or if it fails part-way, the device voice says the rest. */
/* Orion's voice follows the volume (0 to 10, tools/control.js voiceGain): up to 6 the audio's own volume, above that through a
   gain on the shared audio (with a limiter), so 7 to 10 really are louder. Until the audio has started (a click), it tops out at 6. */
let VG=null;
function voiceRoute(a){const c=sounds.ctx;if(!c||c.state!=="running")return a;try{if(!VG||VG.context!==c){VG=c.createGain();const lim=c.createDynamicsCompressor();lim.threshold.value=-4;lim.knee.value=2;lim.ratio.value=12;lim.attack.value=.003;lim.release.value=.15;VG.connect(lim).connect(c.destination)}
  c.createMediaElementSource(a).connect(VG)}catch{/* left as it is: its own volume still works */}return a}
const voiceVol=()=>voiceGain(P.vol),voiceLevel=()=>{const g=voiceVol();if(VG)VG.gain.value=Math.max(1,g);return Math.min(1,g)};
const cloudVoice=createCloudVoice({config,makeAudio:()=>voiceRoute(new Audio())});
/* "Save what Orion just said" (Settings, Voice): the last answer spoken wholly in your voice, downloaded as an MP3 on this computer */
$("saveans").onclick=()=>{const b=cloudVoice.lastRecording();if(!b){$("savedesc").textContent="Nothing to save yet: ask Orion something with \u201cYour voice\u201d chosen, let it finish speaking, then press Save.";return}
  const u=URL.createObjectURL(b),a=document.createElement("a"),d=new Date(),pad=n=>String(n).padStart(2,"0");a.href=u;a.download=`Orion - last answer ${d.getFullYear()}-${pad(d.getMonth()+1)}-${pad(d.getDate())} ${pad(d.getHours())}.${pad(d.getMinutes())}.mp3`;document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(u),4000);
  $("savedesc").textContent="Saved to your Downloads folder.";};
const ownVoice=()=>config.voice.backend==="cloud"&&P.ownVoice&&P.brain!=="local";
function say(shown,onWord0,onEnd,force){if(!P.speak&&!force)return false;
  /* the voice says "9 degrees" where the caption shows 9°C (voice/spoken.js); the glow maps back */
  const sp=spoken(shown),text=sp.text,onWord=i=>onWord0(sp.back(i));
  if(ownVoice()){if(SY)SY.cancel();cloudVoice.speak(text,{rate:+P.rate,volume:voiceLevel(),onWord:i=>{dvoice.pulse();onWord(i)},onEnd,
    onFail:(r,from)=>{notice(VOICE_MESSAGES[r]||VOICE_MESSAGES.default);if(!sayDevice(text.slice(from),i=>onWord(from+i),onEnd))onEnd()}});return true}
  return sayDevice(text,onWord,onEnd)}
const sayDevice=(text,onWord,onEnd)=>dvoice.say(text,onWord,onEnd);

/* ---------- states ---------- */
let listener=null,noticeT=0,prog=null,convo=false,autoHeard=false;
const ST=STATES;
const M=createStateMachine({config});
let S=M.state,ext=null,statusOverride=null,busy=false;
let breath=0;/* how much Orion is speaking, followed slowly: the backdrop and the travelling light use it */
const cur={c:[...ST.idle.colour],spin:.15,amp:0,think:0,listen:0,mic:0,heard:0,work:0,conf:0,err:0,gm:1,face:0};
const lab=s=>statusText(s,{wake:P.wake,reason:M.reason});
/* "rested": Orion has been idle for a moment. The clock waits for it, so a quick pass through idle (Keep
 * listening reopening the mic after an answer) does not flash the time up before the mic. */
let restT=0,restFor="";
function restWait(s){if(s===restFor)return;restFor=s;clearTimeout(restT);document.body.classList.remove("rested");
  if(s==="idle")restT=setTimeout(()=>document.body.classList.add("rested"),config.ui.clockAfterRestMs)}
/* Draw the current state everywhere it shows. Safe to call any time. */
function renderState(){const s=S,k=stateColour(s);$("status").textContent=statusOverride||lab(s);$("status").style.color=s==="idle"?"":`rgb(${k})`;
  const r=document.documentElement.style;r.setProperty("--glow",`rgba(${k},${s==="sleeping"?.25:.55})`);r.setProperty("--st",k.join(","));
  document.body.classList.toggle("asleep",s==="sleeping");document.body.dataset.st=s;restWait(s);
  document.querySelectorAll("#dst button[data-s]").forEach(b=>b.classList.toggle("on",b.dataset.s===s));
  const ch=$("chip");ch.textContent=lab(s);
  $("sleep").classList.toggle("on",s==="sleeping");
  const g=$("go"),stopping=busy||s==="speaking";g.classList.toggle("stop",stopping);g.innerHTML=stopping?'<svg class="i" viewBox="0 0 24 24"><rect x="7" y="7" width="10" height="10" rx="2" fill="currentColor"/></svg>':'<svg class="i" viewBox="0 0 24 24"><path d="M5 12h14M13 6l6 6-6 6"/></svg>';
  g.setAttribute("aria-label",stopping?"Stop":"Send")}
/* Ask for a state; the machine decides. Always redraws, so it also refreshes the current state. */
function setState(s){if(!M.go(s))renderState()}
let stg={at:-9,to:"idle"};
M.on(({from,to,reason})=>{S=to;stg={at:performance.now()/1000,to};if(from!==to)uiSound(to);
  if(from==="listening"){if(listener&&listener.active)listener.cancel();$("mic").classList.remove("live");$("q").placeholder="Ask Orion anything";notice("")}
  renderState();
  if(to==="listening"&&!autoHeard)sfx("listen");if(to==="confirm")sfx("confirm");if(to==="error")sfx("error");
  if(from==="speaking")barge.stop();if(to==="speaking"&&P.bargeIn&&P.voiceOK)barge.start();
  if(from==="speaking"&&to==="idle"&&convo)setTimeout(listenAgain,config.voice.keepListeningDelayMs);
  if(to==="confirm"&&from!=="listening"&&convo)setTimeout(listenForOK,config.voice.keepListeningDelayMs);
  if(from==="speaking"&&to==="idle"&&ringing)setTimeout(listenForRing,config.voice.keepListeningDelayMs);
  if(from==="listening"&&to==="idle"&&core.awaiting)setTimeout(()=>{if(S==="idle"&&core.awaiting)setState("confirm")},0)}); // still waiting for your OK
/* While something rings, the mic opens now and then for "stop" or "snooze" (the ring holds its sound meanwhile) */
function listenForRing(){if(!ringing||S!=="idle"||busy||P.brain==="local"||!REC||!P.voiceOK)return;
  autoHeard=true;listenStart();if(S==="listening")$("hint").textContent="Say stop, or snooze.";else autoHeard=false}
/* In a spoken conversation, the mic opens for your answer when something needs your OK ("yes", "send it", "no") */
function listenForOK(){if(!convo||S!=="confirm"||!core.awaiting||P.brain==="local"||!REC||!P.voiceOK||document.hidden)return;
  autoHeard=true;listenStart();if(S==="listening")$("hint").textContent="Say yes to approve, or no.";else autoHeard=false}
/* Keep listening: once you have spoken to Orion, the mic opens again after each answer, until you go quiet, type, or stop. */
function listenAgain(){if(!convo||S!=="idle"||busy||!P.keepListening||P.brain==="local"||!REC||!P.voiceOK||document.hidden){convo=false;return}
  autoHeard=true;listenStart();if(S==="listening")$("hint").textContent="Listening… just talk. Tap Orion to finish.";else autoHeard=false}
/* Interrupt by talking: Orion stops, then listens (voice typing; on Local it only stops). */
const barge=createBargeIn({config,onSpeech:()=>{if(S!=="speaking")return;stop();
  if(P.brain!=="local"&&REC&&P.voiceOK)listenStart();else notice("Stopped. Go ahead and type.")}});

// anything that throws while Orion is busy ends in error, then idle
addEventListener("error",()=>{if(S!=="idle"&&S!=="sleeping")M.fail()});
addEventListener("unhandledrejection",()=>{if(S!=="idle"&&S!=="sleeping")M.fail()});
window.orion={get speed(){return {fps:speed.fps,verdict:speed.verdict,lighter:lite()}},setState:s=>{if(!M.force(s))renderState()},get state(){return M.state},setLevel:v=>{ext=v==null?null:Math.max(0,Math.min(1,v))},heard:()=>{heardAt=performance.now()}};

/* ---------- wordmark styles ---------- */
const WM=WORDMARKS;
const wmInner=k=>wordmarkMarkup(k);
const mark=createWordmark([{el:$("wmb"),id:"wshB",hover:true,launch:true},{el:$("wms"),id:"wshS",hover:true,ring:true,logo:true}],{reduceMotion:()=>matchMedia("(prefers-reduced-motion: reduce)").matches});
function applyWM(){mark.set(wmKey())}

/* ---------- launch sound ---------- */
const launchTiming=()=>LAUNCH_SOUNDS[P.launch.sound].timing;
/* Play the launch chord now, with the letters. Browsers hold sound back until the first click or key
 * press; if that comes soon after launch, play it then, and replay the letters so the two stay together. */
function playLaunch({force=false,key=P.launch.sound}={}){
  if(!force&&!shouldPlayLaunch({when:P.launch.when,last:P.launch.last,today:dayKey()}))return;
  const go=()=>{scheduleLaunch(sounds.ctx,sounds.out,key,{volume:P.vol});if(!force){P.launch.last=dayKey();save()}};
  const a=ac();if(a&&a.state==="running"){go();return}
  const t0=performance.now(),once=()=>{removeEventListener("pointerdown",once,true);removeEventListener("keydown",once,true);
    if(performance.now()-t0>config.timeouts.launchSoundGraceMs)return;const c=ac();if(!c)return;
    c.resume().then(()=>{if(c.state==="running"){mark.launch(LAUNCH_SOUNDS[key].timing);go()}}).catch(()=>{})};
  addEventListener("pointerdown",once,true);addEventListener("keydown",once,true)}

/* ---------- canvases ---------- */
const mk=fitCanvas;
const big=mk($("cv")),mini=mk($("mini")),wave=mk($("wave"));
/* The ring's canvas covers only the part of the stage the ring can reach (sparkles go out to about 2× its radius),
 * not the whole stage: far fewer pixels to fill each frame, which is what slows older Macs. It is re-sized only
 * when the ring needs more room or has a good deal too much, and moved with a transform.
 * ringBox(stage W, H, ring radius, centre y, the radius and centre y it is easing to) → the canvas to draw on, centred on the ring, as orb() expects. */
const STG={W:0,H:0},stageSize=()=>{const e=$("stage");STG.W=e.clientWidth;STG.H=e.clientHeight};new ResizeObserver(stageSize).observe($("stage"));stageSize();
const RB={l:0,t:0,w:0,h:0,css:""},RING_REACH=2.05;
function ringBox(sw,sh,r,cy,r2,cy2){
  /* covers both where the ring is and where it is heading, so a layout change re-sizes it once, not every frame */
  const h=RING_REACH*Math.max(r,r2),l=Math.max(0,sw/2-h),t=Math.max(0,Math.min(cy,cy2)-h),rt=Math.min(sw,sw/2+h),bt=Math.min(sh,Math.max(cy,cy2)+h);
  const fits=l>=RB.l&&t>=RB.t&&rt<=RB.l+RB.w&&bt<=RB.t+RB.h,loose=RB.w*RB.h>1.3*(rt-l)*(bt-t)+4000;
  if(!fits||loose){const m=Math.max(16,h*.08);RB.l=Math.max(0,Math.floor(l-m));RB.t=Math.max(0,Math.floor(t-m));RB.w=Math.min(Math.ceil(sw),Math.ceil(rt+m))-RB.l;RB.h=Math.min(Math.ceil(sh),Math.ceil(bt+m))-RB.t;
    big.cv.style.width=RB.w+"px";big.cv.style.height=RB.h+"px";big.fit()}
  const css=`translate(${RB.l}px,${RB.t}px)`;if(css!==RB.css){RB.css=css;big.cv.style.transform=css}
  /* the drawing scale, set again every frame: Chrome can reset a canvas's settings (seen in a page loading inside
     another, the promo's phone), and the ring then drew at 1/devicePixelRatio size, up and left of its place */
  const d=big.cv.width/Math.max(1,big.W);big.ctx.setTransform(d,0,0,d,0,0);
  big.ctx.clearRect(0,0,big.W,big.H);
  return {cv:big.cv,ctx:big.ctx,W:2*(sw/2-RB.l),H:2*(cy-RB.t)}}
let boot=1,bootT=-1e6,panelsOpen=false;
let listenAt=-1e6,heardAt=-1e6,prevS="";const MIC_MIN_MS=1000,MIC_AFTER_MS=500;
const RING_DRAW_MS=1100; // the ring draws round in this long at launch, with a spark at each end (orb.js)

const painter=createOrbPainter(()=>({P,cur,boot,bootAge:(performance.now()-bootT)/1000,bootStart:bootAt(),bootDur:RING_DRAW_MS/1000,S,stg,mouse,breath,light:isLight(),tone:tone(),streak:WM[wmKey()].streak,speakRing:speakRing(),reduce:reduce.matches,lite:lite(),pt:PT}));
const orb=painter.draw,ring=(o,R,cf,now)=>painter.steps(o,R,cf,now,prog);

/* ---------- waveform ---------- */
const WV=WAVES;

/* ---------- themes: live WebGL backdrops ---------- */
/* the theme showing now: the chosen one, or the scheduled one when Automatic is on */
let curTheme=activeTheme(P);
const THM=()=>THEMES[curTheme];
/* the lettering always follows the theme (the user's choice: only the ring's colour is theirs to change) */
const wmKey=()=>THM().wordmark;
const isLight=()=>!!THM().light;
const tone=()=>LIGHT_TONES[THM().light]||LIGHT_TONES.warm;
/* state colour, with the theme's own idle colour where it has one */
const stateColour=s=>s==="idle"?(THM().idle||metal(P.metal).idle):ST[s].colour;
const bgGL=createBackdropRenderer($("bg"));
if(!bgGL)$("bg").style.background="radial-gradient(120% 80% at 50% 30%,#1b1530,#05060b)";
const mouse={x:0,y:0,tx:0,ty:0};
addEventListener("pointermove",e=>{mouse.tx=e.clientX/innerWidth*2-1;mouse.ty=-(e.clientY/innerHeight*2-1)});
const bgS={fast:0,amb:0,e:0,sl:0,a1:1,a2:1,acc:0,n:0,lastT:0,tf:0};
let bgDirty=true;
/* Little touches (Settings → Look): rare planes and birds, passing lights, the weather in the ring, a few dates
 * of the year. Hidden while cards are out and while asleep; off with the switch or reduced motion.
 * ?moment=geminids|christmas-eve|christmas shows a dated one any day; ?weather=rain|thunder|snow puts that in the ring. */
const QS=new URLSearchParams(location.search),MOMENT_ASKED=MOMENT_NAMES.includes(QS.get("moment"))?QS.get("moment"):null,WX_ASKED=["rain","thunder","snow"].includes(QS.get("weather"))?QS.get("weather"):null;
const touches=()=>P.touches&&!reduce.matches;
let momentNow="";const rwx=createRingWeather(),RW={a:0,kind:""};
/* ---------- special days (ui/special-days.js when, ui/date-fx.js drawn, audio/date-sounds.js heard) ----------
   ?day=valentine|easter|halloween|bonfire|nye|newyear previews one (a touch every 25 s), ?day=nye-midnight the countdown */
const DAY_ASKED=DAY_NAMES.includes(QS.get("day"))?QS.get("day"):null,DAY_T0=Date.now();
const dnow=()=>DAY_ASKED==="nye-midnight"?new Date(new Date(2026,11,31,23,59,42).getTime()+Date.now()-DAY_T0):new Date();
const dfx=createDateFx($("fx")),dayNext={};
let dayWas="",dayAwake=false,greetFrom=-1,greetTo=-1,lastCount=0,midnightAt=-1,nextBoom=0,bdayGreeted="";
function daySound(kind,d,day,pan=0){if(quietHour(d,day)||S!=="idle"&&S!=="sleeping")return;const a=sounds.ctx;if(a)playDateSound(a,sounds.out,kind,{volume:P.vol,pan})}
function dayFrame(now){const d=dnow(),day=touches()?(DAY_ASKED&&DAY_ASKED!=="nye-midnight"?DAY_ASKED:specialDay(d,P.birthday)):"",ms=Date.now();
  const ok=!!day&&V==="assistant"&&S!=="sleeping"&&!panelsOpen&&!setOpen&&!document.hidden;
  if(day!==dayWas){dayWas=day;for(const k in dayNext)delete dayNext[k];if(day==="newyear"){greetFrom=now+1;greetTo=now+26}}
  if(ok&&!dayAwake&&day==="newyear"&&now>greetTo){greetFrom=now+1;greetTo=now+26} // on New Year's Day the greeting shows as Orion opens or wakes
  /* your birthday: "Happy Birthday" each time Orion is switched on, and the first time it is awake that day, never again on
     waking from sleep; once the start-up is over;
     the music box once a year, the first time Orion opens that day */
  const started=$("start").hidden&&!["waking","booting","launching"].some(c=>document.body.classList.contains(c));
  const dk=d.toDateString(); // once per switch-on, and on the hub (always on) also the first time it is awake that day
  if(ok&&day==="birthday"&&started&&bdayGreeted!==dk){bdayGreeted=dk;greetFrom=now+1;greetTo=now+26}
  if(ok&&day==="birthday"&&now>=greetFrom&&now<greetTo&&P.bdayTune!==String(d.getFullYear())&&!quietHour(d,day)&&S==="idle"&&sounds.ctx?.state==="running"){
    if(playDateSound(sounds.ctx,sounds.out,"birthday",{volume:P.vol})){P.bdayTune=String(d.getFullYear());save()}}
  dayAwake=ok;
  const v=$("v-chat"),sr=$("stage").getBoundingClientRect(),vr=v.getBoundingClientRect();
  const geo={W:v.clientWidth,H:v.clientHeight,cx:sr.left-vr.left+sr.width/2,cy:sr.top-vr.top+(orbSm.y||sr.height*.5),R:(orbSm.r||sr.height*.22)*.92},light=!!THEMES[curTheme]?.light;
  if(ok)for(const tc of DAY_TOUCHES[day]||[]){if(!dayNext[tc.kind]){dayNext[tc.kind]=ms+(DAY_ASKED?3000:20000+Math.random()*25000);continue}
    if(ms<dayNext[tc.kind])continue;dayNext[tc.kind]=DAY_ASKED?ms+25000:nextAt(ms,tc.every);
    const pan=Math.random()<.5?-.5:.5;if(tc.kind!=="meow"&&tc.kind!=="birdsong")dfx.add(tc.kind,now,geo,light);
    if(tc.sound)daySound(tc.sound==="firework"&&light?"sparkles":tc.sound,d,day,pan)}
  /* New Year's Eve: the last ten seconds count down in the ring, then a chime, fireworks for a minute and the greeting */
  const left=ok&&day==="nye"&&countdown(d)?60-d.getSeconds()-d.getMilliseconds()/1000:0;
  document.body.classList.toggle("countdown",left>0);
  if(left>0&&Math.ceil(left)!==lastCount){lastCount=Math.ceil(left);daySound("tick",d,day)}if(!left){if(lastCount)clock();lastCount=0} // the clock reads the new year at once, not up to 5 s later
  const am=afterMidnight(d);
  if(am>=0&&am<60&&midnightAt<0&&ok){midnightAt=now-am;daySound("midnight",d,day);greetFrom=now+1.2;greetTo=now+120;nextBoom=now}
  if(am<0||am>3600)midnightAt=-1;
  if(ok&&midnightAt>=0&&now-midnightAt<60&&now>=nextBoom){nextBoom=now+1+Math.random()*1.4;dfx.add("firework",now,geo,light);daySound(light?"sparkles":"firework",d,day,Math.random()*1.4-.7)}
  const greet=ok&&now<greetTo?Math.min(1,Math.max(0,(now-greetFrom)/1.2),Math.max(0,(greetTo-now)/1.5)):0;
  document.body.classList.toggle("greeting",greet>0); // the suggestions step back while it shows
  if(!ok&&dfx.busy)dfx.clear();
  const bday=day==="birthday",age=bday?ageOn(d,P.birthday):0;
  dfx.draw(now,geo,{countdown:left,greeting:greet,title:bday?"HAPPY BIRTHDAY":"HAPPY NEW YEAR",line2:bday?(age?age+" today":""):String(d.getFullYear()),light})}
/* Performance (ui/speed.js): how smoothly the assistant page draws here. Lighter draws fewer sparkles and
 * less mist (the backdrop already adjusts its own detail); Automatic switches to it if frames stay slow. */
const speed=createSpeedMeter({slowMs:config.ui.slowFrameMs,slowForS:config.ui.slowForSeconds});
/* while drawing lighter, the assistant page is drawn on an even beat (30, or 20 if 30 is too much): smoother than uneven frames */
const pacer=createPacer();
const lite=()=>P.perf==="light"||(P.perf==="auto"&&speed.lighter);
const PERF_WORD={smooth:"smooth",ok:"a little uneven",struggling:"struggling"};
function perfText(){const now=lite()?`Drawing less, at a steady ${pacer.rate} frames a second, to keep things smooth.`:"Full detail.";
  const m=lite()?"":speed.fps?`On this computer Orion is running at ${speed.fps} frames a second: ${PERF_WORD[speed.verdict]}. `:"Open the assistant page for a few seconds to measure this computer. ";
  return m+(P.perf==="auto"?"Automatic draws less if frames stay slow. ":"")+now}
/* ?perftest: switches parts off in turn and measures (ui/perf-test.js) */
const PT={bg:true,orb:true,glass:true,sparks:true,glow:true,light:true,ringMax:2};
function drawBg(now,dt){
  if(!bgGL||!PT.bg)return;
  const k=1-Math.exp(-dt*3);bgS.e+=((ST[S].energy||0)-bgS.e)*k;bgS.sl+=((S==="sleeping"?1:0)-bgS.sl)*k;bgS.amb+=((touches()&&!panelsOpen&&!setOpen&&S!=="sleeping"?1:0)-bgS.amb)*k*.6;mouse.x+=(mouse.tx-mouse.x)*k*.5;mouse.y+=(mouse.ty-mouse.y)*k*.5;
  const still=!P.drift||reduce.matches;
  if(still){if(!bgDirty&&now-bgS.lastT<.25)return}else bgS.tf+=dt;
  /* Lighter: the soft nebula layer at lower detail (it is blurred anyway) and the backdrop redrawn at most 30 times a second */
  if(lite()){bgS.a1=Math.min(bgS.a1,.55);if(!bgDirty&&now-bgS.lastT<.032)return}
  bgDirty=false;bgS.lastT=now;
  const v=$("v-chat"),W=v.clientWidth,H=v.clientHeight;if(!W||!H)return;
  const sr=$("stage").getBoundingClientRect(),vr=v.getBoundingClientRect(),dpr=Math.min(devicePixelRatio||1,2),q=+(new URLSearchParams(location.search).get("q")||0);
  bgGL.draw({W,H,dq:q||Math.min(dpr,config.ui.backdropMaxScale)*bgS.a2,sq:q?1:bgS.a1,th:curTheme,cx:sr.left-vr.left+sr.width/2,cy:sr.top-vr.top+(orbSm.y||sr.height*.5),R:orbSm.r||Math.min(sr.width*.26,sr.height*.22)*P.size,inside:P.inside,amb:bgS.amb,mm:momentUniform(touches()?momentNow:""),
    t:20+bgS.tf,e:bgS.e,tk:S==="speaking"?cur.amp:0,br:breath,sl:bgS.sl,c:cur.c,mx:still?0:mouse.x,my:still?0:mouse.y});
  if(q||still)return;
  /* detail follows the frame time, steadily: down at once when frames are slow, back up only after several fast
   * stretches in a row, so the backdrop is not resized back and forth (each resize is a small hitch) */
  bgS.acc+=dt;bgS.n++;if(bgS.n>=40){const avg=bgS.acc/bgS.n;
    if(avg>.026){bgS.fast=0;if(bgS.a1>.6)bgS.a1*=.85;else if(bgS.a2>.6)bgS.a2*=.85}
    else if(avg<.013&&++bgS.fast>=4){bgS.fast=0;if(bgS.a2<1)bgS.a2=Math.min(1,bgS.a2*1.08);else if(bgS.a1<1)bgS.a1=Math.min(1,bgS.a1*1.08)}
    else if(avg>=.013)bgS.fast=0;bgS.acc=0;bgS.n=0}}
let thGL=null;const thCv=document.createElement("canvas");
function paintThumbs(){
  if(!thGL)thGL=createBackdropRenderer(thCv);
  document.querySelectorAll("#thopts .thumb canvas").forEach(cv=>{const W=cv.clientWidth,H=cv.clientHeight;if(!W)return;cv.width=W*2;cv.height=H*2;const x=cv.getContext("2d"),k=cv.dataset.th,lt=THEMES[k].light,tn=LIGHT_TONES[lt],R=H*.2;
    if(thGL){thGL.draw({W,H,dq:2,sq:1,th:k,cx:W/2,cy:H*.42,R,inside:P.inside,t:26,e:0,tk:0,sl:0,c:metal(P.metal).idle,mx:0,my:0});x.drawImage(thCv,0,0)}
    x.setTransform(2,0,0,2,0,0);const mc=metal(P.metal).idle.join(",");x.strokeStyle=lt?tn.thumb:`rgba(${mc},.95)`;x.lineWidth=2;x.shadowColor=lt?tn.thumbGlow:`rgba(${mc},.8)`;x.shadowBlur=8;
    x.beginPath();x.arc(W/2,H*.42,R,0,6.283);x.stroke()})}

/* ---------- settings menu: five groups (side menu; ?menu=tabs or tiles shows the other styles) ---------- */
const smenu=createSettingsMenu({$,menu:new URLSearchParams(location.search).get("menu"),onLook:()=>paintThumbs()});
/* live preview in Look: the backdrop and the O as they are now, drawn small */
let pvGL=null,pvO=null;
function drawPreview(t){const bg=$("lpbg"),W=bg.clientWidth,H=bg.clientHeight;if(!W)return;
  if(!pvGL)pvGL=createBackdropRenderer(bg);if(!pvO)pvO=mk($("lpo"));
  const R=H*.3;
  if(pvGL)pvGL.draw({W,H,dq:1,sq:1,th:curTheme,cx:W/2,cy:H/2,R,inside:P.inside,t:20+bgS.tf,e:bgS.e,tk:0,br:0,sl:0,c:cur.c,mx:0,my:0});
  pvO.ctx.clearRect(0,0,pvO.W,pvO.H);orb(pvO,R,t,false,.5)}
const INSIDE_DESC={glow:"A soft light inside Orion, in the colour of what it is doing",clear:"The backdrop shows straight through Orion",lens:"Orion is a glass lens: the backdrop a little magnified behind it",shadow:"The backdrop is shaded inside Orion",react:"Faint shading that deepens while Orion thinks and works"};

/* ---------- views ---------- */
const VIEWS={assistant:"v-chat",desktop:"v-desk",controls:"v-ctrl"};let V="assistant";
function sizeStage(){document.documentElement.style.setProperty("--sh",$("stage").offsetHeight+"px")}
function show(v){if(!VIEWS[v])v="assistant";const was=V;V=v;if(was==="controls"&&v!=="controls")applyLayout();for(const k in VIEWS)$(VIEWS[k]).classList.toggle("on",k===v);
  if(location.hash.slice(1)!==v)history.replaceState(null,"","#"+v);sizeStage();bgDirty=true;if(v==="controls"){$("perfdesc").textContent=perfText();requestAnimationFrame(paintThumbs)}}
/* no top bar: the gear opens Settings and Done (or Escape) comes back. The desktop app view shows by itself
 * in the desktop app; in a browser it is a preview, from the foot of Settings. */
$("setb").onclick=()=>show("controls");$("setx").onclick=()=>show("assistant");$("deskprev").onclick=()=>show("desktop");
addEventListener("hashchange",()=>show(location.hash.slice(1)));
const sro=new ResizeObserver(sizeStage);sro.observe($("stage"));

/* ---------- briefing ---------- */
/* Briefing cards: on wide screens in Minimal they orbit Orion (ui/card-orbit.js); otherwise a row or two columns. */
const cardOrbit=createCardOrbit({box:$("panels"),stage:$("stage"),cards:[...document.querySelectorAll("#panels .pn")],reduceMotion:()=>matchMedia("(prefers-reduced-motion: reduce)").matches});
function syncOrbit(){const wide=innerWidth>=1240&&LAY==="minimal",want=wide&&(panelsOpen||!!setOpen);document.body.classList.toggle("orbit",want);
  if(want&&panelsOpen)cardOrbit.open();else cardOrbit.close();if(setOrbit){if(want&&setOpen)setOrbit.open();else setOrbit.close()}}
const activeOrbit=()=>setOpen&&setOrbit?.on?setOrbit:cardOrbit;
addEventListener("resize",()=>{if(panelsOpen||setOpen)syncOrbit()});
addEventListener("wheel",e=>{const o=activeOrbit();if(o.on&&V==="assistant"&&!e.target.closest(".convo")&&o.wheel(e))e.preventDefault()},{passive:false});
function panels(o){if(o){closeSet();closeList();setCards([])}panelsOpen=o;$("panels").classList.toggle("open",o);if(o)placeCards();$("brief").classList.toggle("on",o);$("brief").setAttribute("aria-pressed",o);syncOrbit()}
/* ---------- email and messages as cards round Orion (connectors/mail.js; samples until connected) ---------- */
const MAIL=createSampleSource(),OL=createOutlook({config});let setOpen=null,setOrbit=null,setList=[],setSample=true;
const setCard=(kind,m)=>`<article class="pn ${kind}${m.important?" imp":""}" tabindex="0" data-id="${esc(m.id)}"><h3><span>${esc(m.from)}</span><i class="at">${esc(m.at)}</i></h3>`+
  (kind==="mail"?`<div class="subj">${esc(m.subject)}</div><p>${esc(m.gist)}</p>`:`<p class="say">${esc(m.body)}</p>`)+(setSample?`<small class="smp">Sample</small>`:"")+`</article>`;
/* a note asked for ("open my shopping list") opens in its own window beside Orion, not among the cards, and stays
   until "close it", Escape, or the briefing or email cards take the screen; it follows changes while open */
let listOpen=null;
function showList(names){if(calcOpen)closeCalc();listOpen=names;const all=names.map(nm=>NOTES.get(nm)).filter(Boolean);if(!all.length){closeList();return}
  $("listwin").innerHTML=all.map(n=>`<h3>${esc(n.name)}</h3><ul>${n.lines.map(l=>`<li>${esc(l)}</li>`).join("")}</ul>`).join("")+`<small>Say \u201cclose it\u201d to put it away</small>`;
  $("listwin").setAttribute("aria-label",all.map(n=>n.name).join(", "));$("listwin").hidden=false;document.body.classList.add("listing")}
function closeList(){listOpen=null;$("listwin").hidden=true;document.body.classList.remove("listing")}
/* ---------- the calculator (core/calculator.js; Option B, approved): asked by voice, or tapped ---------- */
const CALC=createCalculator();let calcOpen=false,calcEntry="";
function paintCalc(){const last=CALC.tape.at(-1),r=$("calcres");$("calcsum").textContent=calcEntry||(last?last.shown:"");
  const big=calcEntry?(calcEntry.match(/[\d.]+%?$/)||[""])[0]||(last?calcFormat(last.value):"0"):last?calcFormat(last.value):"0";r.textContent=big;r.classList.toggle("long",big.length>8&&big.length<=12);r.classList.toggle("longer",big.length>12)}
function showCalc(){closeList();calcOpen=true;paintCalc();$("calcwin").hidden=false;document.body.classList.add("calcing")}
function closeCalc(){calcOpen=false;calcEntry="";$("calcwin").hidden=true;document.body.classList.remove("calcing")}
const CALC_WHY={"divide-by-zero":"I can't divide by zero.","negative-root":"There's no square root of a negative number here.","too-big":"That's too big for me to show.","not-a-sum":"I didn't catch the sum. Try something like 12 times 7."};
/* a sum, a step from the last answer, start again or close: the calculator shows it, and this is what Orion says */
function calcDo(action,sum=""){
  if(action==="close"){closeCalc();return {done:true,said:"Calculator closed."}}
  if(action==="open"){showCalc();return {done:true,said:"Here's the calculator. Tell me a sum."}}
  if(action==="clear"){CALC.clear();calcEntry="";showCalc();return {done:true,said:"Starting again."}}
  const r=CALC.run(sum);if(r.error){if(calcOpen)paintCalc();return {done:false,reason:r.error,said:CALC_WHY[r.error]||CALC_WHY["not-a-sum"]}}
  calcEntry="";showCalc();return {done:true,result:r.result,shown:r.shown,said:cap1(`${spokenSum(r.shown)} is ${r.result}.`)}}
const calcNow=t=>{const c=calcIntent(t,{open:calcOpen,value:CALC.value});if(!c)return null;const r=calcDo(c.do==="sum"?"calculate":c.do,t);return {said:r.said}};
/* the keys: tap a sum and press =; an operator first carries on from the answer */
document.querySelectorAll("#calcwin [data-ck]").forEach(b=>b.onclick=()=>{const k=b.dataset.ck;
  if(k==="ac"){CALC.clear();calcEntry=""}
  else if(k==="="){if(calcEntry){const r=CALC.run(calcEntry.replace(/×/g,"*").replace(/÷/g,"/").replace(/−/g,"-"));if(r.error){$("calcres").textContent="Error";calcEntry="";return}calcEntry=""}}
  else if(k==="neg"){const m=calcEntry.match(/(-?)([\d.]+)$/);if(m)calcEntry=calcEntry.slice(0,m.index)+(m[1]?"":"-")+m[2];else if(!calcEntry&&CALC.value!=null)calcEntry="× -1"}
  else if(/[+−×÷%]/.test(k)){if(k!=="%"&&!calcEntry&&CALC.value==null)return;calcEntry+=(k==="%"?"%":` ${k} `)}
  else calcEntry+=k;
  calcEntry=calcEntry.replace(/\s+/g," ").replace(/^ /,"");paintCalc()});
const refreshList=()=>{if(listOpen)showList(listOpen)};
function showSet(kind,items,sample=true){closeList();setSample=sample;setCards([]);fadeArmed=false;clearTimeout(fadeTimer);$("mailp").classList.remove("fading");if(panelsOpen){panelsOpen=false;$("panels").classList.remove("open");$("brief").classList.remove("on");$("brief").setAttribute("aria-pressed",false)}
  closeSet();const box=$("mailp"),cols=box.querySelectorAll(".col");setList=items;
  cols[0].innerHTML=items.filter((_,i)=>i%2===0).map(m=>setCard(kind,m)).join("");cols[1].innerHTML=items.filter((_,i)=>i%2===1).map(m=>setCard(kind,m)).join("");
  box.setAttribute("aria-label",kind==="mail"?"Your email":"Your messages");box.classList.add("open");setOpen=kind;placeCards();
  const order=items.map(m=>box.querySelector(`[data-id="${CSS.escape(m.id)}"]`));order.forEach((c,i)=>{if(c)c.style.order=i});
  setOrbit=createCardOrbit({box,stage:$("stage"),cards:order,reduceMotion:()=>matchMedia("(prefers-reduced-motion: reduce)").matches});syncOrbit()}
function closeSet(){fadeArmed=false;clearTimeout(fadeTimer);if(!setOpen)return;setOrbit?.close();setOrbit=null;setOpen=null;$("mailp").classList.remove("open");syncOrbit()}
function focusSet(id){const i=setList.findIndex(m=>m.id===id);if(i<0)return;$("mailp").querySelectorAll(".pn").forEach(c=>c.classList.toggle("sel",c.dataset.id===id));
  if(setOrbit?.on)setOrbit.focus(i);else $("mailp").querySelector(`[data-id="${CSS.escape(id)}"]`)?.scrollIntoView({block:"nearest",inline:"center",behavior:"smooth"})}
$("mailp").onclick=e=>{const c=e.target.closest(".pn");if(!c||!setOpen)return;const m=setList.find(x=>x.id===c.dataset.id);if(m)core.send(`Read ${setOpen==="mail"?"the email":"the message"} from ${m.from}`)};
/* for the email and message tools: show the cards, or open one */
async function mailbox(kind,action,q={}){
  const live=kind==="mail"&&OL.connected;
  if(live){
    if(action==="list"){const r=await OL.list(q);if(!r.ok)return{available:false,reason:r.reason};const items=r.data.items;if(items.length)showSet(kind,items,false);return{available:true,sample:false,count:items.length,items:items.map(brief)}}
    let hit=setOpen===kind&&!setSample?findItem(setList,q):null;
    if(!hit){const r=await OL.list(q.from?{from:q.from}:{});if(!r.ok)return{available:false,reason:r.reason};hit=findItem(r.data.items,q)||(q.from&&r.data.items[0])||(!q.id&&!q.about&&setOpen===kind&&setList[0])||null;
      if(hit&&!(setOpen===kind&&!setSample&&setList.some(m=>m.id===hit.id)))showSet(kind,r.data.items,false)}
    if(!hit)return{available:true,sample:false,found:false};
    const o=await OL.open(hit.id);if(!o.ok)return{available:false,reason:o.reason};const m=o.data.item;focusSet(m.id);fadeAfterRead();return{available:true,sample:false,found:true,...brief(m),body:m.body}}
  if(action==="list"){const items=MAIL.list(kind,q);if(items.length)showSet(kind,items);return{available:true,sample:true,count:items.length,items:items.map(brief)}}
  let m=MAIL.open(kind,q);if(!m&&setOpen===kind)m=setList[0]||null;if(!m)return{available:true,sample:true,found:false};
  if(setOpen!==kind)showSet(kind,MAIL.list(kind));focusSet(m.id);fadeAfterRead();return{available:true,sample:true,found:true,...brief(m),body:m.body}}
/* Once Orion has read one out, the cards fade away by themselves: after it has finished and rested a few
 * seconds (config.ui.cardsFadeAfterMs). Talking to it again (a reply, say) keeps them until it rests again. */
let fadeArmed=false,fadeTimer=0;
function fadeAfterRead(){fadeArmed=true;clearTimeout(fadeTimer)}
function fadeSet(){fadeArmed=false;if(!setOpen)return;const box=$("mailp");
  if(matchMedia("(prefers-reduced-motion: reduce)").matches)return closeSet();
  box.classList.add("fading");setTimeout(()=>{box.classList.remove("fading");if(fadeArmed)return;closeSet()},900)}
M.on(({to})=>{if(sleepAfter&&to==='idle'&&!busy){sleepAfter=false;setTimeout(()=>{if(M.state==='idle')goSleep()},600)}});
M.on(({to})=>{clearTimeout(fadeTimer);if(fadeArmed&&setOpen&&to==="idle")fadeTimer=setTimeout(()=>{if(M.state==="idle")fadeSet()},config.ui.cardsFadeAfterMs)});
/* for send_message: before asking, find the real address (or the email being answered), so the question shows exactly where it goes */
async function prepareSend(i){
  if(i.via==="text"||!OL.connected)return{input:i};
  if(i.reply_to){let m=setList.find(x=>x.id===i.reply_to);if(!m){const o=await OL.open(i.reply_to);if(!o.ok)return{error:"not-found",message:"I couldn't find the email to reply to"};m=o.data.item}
    const{address,...rest}=i;return{input:{...rest,to:m.from||i.to||"",...(m.address?{address:m.address}:{})}}}
  if(!i.to)return{error:"no-recipient",message:"Who should it go to?"};
  const r=await OL.resolve(i.to);if(!r.ok)return{error:r.reason==="not-connected"?"not-connected":"failed",message:"Couldn't look up the address"};
  if(!r.data.address)return{error:"no-address",message:`No email address found for ${i.to}. Say the address, or reply to one of their emails`};
  return{input:{...i,to:r.data.name||i.to,address:r.data.address}}}
/* for send_message, after your OK: really send, through Outlook */
async function sendMail(i){
  if(i.via==="text"||!OL.connected)return{sent:false,preview:true};
  const r=i.reply_to?await OL.reply({id:i.reply_to,text:i.text}):i.address?await OL.send({to:i.address,subject:i.subject,text:i.text}):{ok:false,reason:"no-address"};
  return r.ok?{sent:true,to:i.to,...(i.reply_to?{reply:true}:{})}:{sent:false,reason:r.reason}}
$("brief").onclick=()=>{if(setOpen)return closeSet();panels(!panelsOpen)};
document.querySelectorAll(".pn").forEach(el=>el.addEventListener("pointerenter",()=>{if(innerWidth>=1240)uiSound("card")}));

/* ---------- conversation ---------- */
const SAMPLE=[{w:"me",t:"What's on my plate this afternoon?"},{w:"or",t:"Three things: the design review at 2:00, a call with Jordan at 3:30, and the Q1 notes are due by 5. Want me to block an hour to finish the notes?"}];
/* The old sample chat is no longer shown; drop it from saved history too. */
const isSample=m=>SAMPLE.some(x=>x.w===m.w&&x.t===m.t);
msgs=[];
try{const m=JSON.parse(localStorage.getItem(config.storage.historyKey)||"null");if(P.hist&&Array.isArray(m)&&m.length)msgs=m.filter(x=>x.w!=="steps"&&!isSample(x))}catch(e){}
document.body.classList.toggle("preview",config.ai.backend==="preview");
const NOTE=()=>(config.ai.backend==="preview"?"Preview. Orion isn't connected to a model yet, so replies and briefing cards are samples."
  :`Answers come from Claude (${config.ai.models.cloud}). Briefing cards are still samples.`)+(OL.connected?" Email is your real Outlook: nothing is sent until you press Approve.":" Actions are samples.");
function render(){const cut=msgs.map(m=>m.w).lastIndexOf("me"),lastOr=msgs.map(m=>m.w).lastIndexOf("or");document.body.classList.toggle("has-convo",msgs.length>0);
  const keep=[...$("convo").querySelectorAll(":scope>.panels")]; /* the cards, in the conversation pane: kept, after the messages */
  $("convo").innerHTML=`<p class="note">${esc(NOTE())}</p>`+withCards(msgs.map((m,i)=>{const o=i<cut?" old":"";
  if(m.w==="me")return (m.f&&m.f.length?`<div class="mfs${o}">${m.f.map(fileChip).join("")}</div>`:"")+(m.t?`<div class="msg me${o}">${esc(m.t)}</div>`:"");
  if(m.w==="steps")return `<div class="steps${o}">${m.items.map((s,j)=>`<div class="${j<m.at?"done":j===m.at?"now":""}"><i></i>${esc(s)}</div>`).join("")}</div>`;
  if(m.w==="ask")return `<div class="ask${o}"><b>Needs your OK</b><p>${esc(m.t)}</p>${m.res?`<div class="res">${esc(m.res)}</div>`:`<div class="row2"><button class="btn pri" data-act="yes">Approve</button><button class="btn" data-act="no">Not now</button></div>`}</div>`;
  const ctl=i===lastOr&&m.done!==false&&m.t?`<div class="racts"><button type="button" data-ra="again" aria-label="Play this answer again"><svg class="i" viewBox="0 0 24 24"><path d="M3 12a9 9 0 1 0 3-6.7M3 4v4h4"/></svg>Again</button><button type="button" data-ra="speed" aria-label="Speaking speed, ${speedLabel()}">${speedLabel()}</button></div>`:"";
  return `<div class="msg or${o}"><b>Orion</b><p>${esc(m.t)}${m.stopped?"<em>Stopped</em>":""}</p><span class="cap" aria-hidden="true"></span>${ctl}</div>`}),keep.length).join("");putCards(keep);
  $("convo").scrollTop=1e6;
  const lo=[...msgs].reverse().find(m=>m.w==="or"||m.w==="ask");if(lo)$("bubtx").textContent=lo.t;$("bask").hidden=!(lo&&lo.w==="ask"&&!lo.res)}
/* Speaking speed: the quick button steps through these (Settings → Speed has the fine control). */
const SPEEDS=[.8,1,1.2,1.4],speedLabel=()=>`${+(+P.rate).toFixed(2)}×`;
document.addEventListener("click",e=>{const b=e.target.closest("[data-ra]");if(!b)return;
  if(b.dataset.ra==="again"){const m=[...msgs].reverse().find(x=>x.w==="or"&&x.t);if(m)core.replay(m.t)}
  else{P.rate=SPEEDS.find(v=>v>+P.rate+.001)??SPEEDS[0];sync();save();render()}});
/* Picture cards beside the O for the weather, times and places Orion mentions (ui/mention-cards.js). */
const CARD_ICONS={...WEATHER_ICONS,clock:'<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',pin:'<path d="M12 21s-7-6.2-7-11.5a7 7 0 0 1 14 0C19 14.8 12 21 12 21z"/><circle cx="12" cy="9.5" r="2.5"/>'};let cardsKey="";
function setCards(list){if(panelsOpen||setOpen)list=[]; // never over the briefing or email cards
  const k=JSON.stringify(list);if(k===cardsKey)return;cardsKey=k;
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
  settleApproval(res){const a=[...msgs].reverse().find(m=>m.w==="ask"&&!m.res);if(a){a.res=res;render();save();setTimeout(()=>{if(msgs.includes(a)){msgs=msgs.filter(m=>m!==a);render();save()}},config.ui.approvalGoneMs)}}, // "Approved" shows only a moment
  speak(text,{mode,signal,again}={}){return new Promise(resolve=>{if(again){const i=msgs.map(m=>m.w).lastIndexOf("or");if(i>=0&&msgs[i].t===text)msgs.splice(i,1)}
    msgs=[...msgs,{w:"or",t:"",done:false}];render();setCards([]);
    const words=text.split(" "),idx=[];let c=0;words.forEach(w=>{idx.push(c);c+=w.length+1});let shown=0,ended=false;
    const off=()=>signal&&signal.aborted;
    const showTo=n=>{n=Math.min(words.length,n);if(n<=shown)return;shown=n;const m={w:"or",t:words.slice(0,n).join(" "),done:false};msgs[msgs.length-1]=m;
      const lm=lastOr(),el=lm?.querySelector("p");if(el)el.textContent=m.t;$("bubtx").textContent=m.t;$("convo").scrollTop=1e6;
      const cap=lm?.querySelector(".cap");const said=captionAt(text,m.t.length);if(cap)cap.innerHTML=capHTML(said);setCards(mentionCards(said))};
    const end=()=>{if(ended)return;ended=true;if(!off()){showTo(words.length);msgs[msgs.length-1].done=true;render();if(convo&&farewellReply(text)){convo=false;ending=true}endChime();save()}resolve()};
    if(signal)signal.addEventListener("abort",end,{once:true});
    const voiced=say(text,ch=>{if(off())return;let n=0;while(n<idx.length&&idx[n]<=ch)n++;showTo(n)},end);
    if(!voiced){const tick=()=>{if(off()||ended)return;showTo(shown+1);if(shown<words.length)setTimeout(tick,mode==="quick"?60:80);else end()};tick();return}
    let last=0,stall=0;const guard=()=>{if(off()||ended)return;if(cloudVoice.waiting)stall=0;else if(shown===last){if(++stall>2)showTo(shown+1)}else stall=0;last=shown;setTimeout(guard,380)};setTimeout(guard,800);
    setTimeout(end,words.length*700+4000)})},
  stopSpeaking(){if(SY)SY.cancel();cloudVoice.cancel()},
  markStopped(){const last=msgs[msgs.length-1];if(last&&last.w==="or"&&last.done===false){last.stopped=1;render();save()}},
  showBriefing(){panels(true)},
  weather:place=>weatherFor(place),
  mailbox:(kind,action,q)=>mailbox(kind,action,q),
  prepareSend:i=>prepareSend(i),
  sendMail:i=>sendMail(i),
  setBusy(b){busy=b;renderState();if(!b&&sleepAfter&&M.state==="idle"){sleepAfter=false;setTimeout(()=>{if(M.state==="idle")goSleep()},600)}},/* the answer can end (idle) before busy clears */
  wake(){wakeUp(true)},
  /* voice control (tools/control.js): look-and-feel only, at once */
  sleepSoon(){sleepAfter=true},
  /* reminders, timers and alarms (core/reminders.js) */
  addReminder({kind,text="",at,in_minutes,briefing}){
    const due=kind==="alarm"?alarmWhen({at,in_minutes}):resolveWhen({at,in_minutes}); // alarmWhen: "9:21" at night is tonight, "wake me at 7" the morningif(!due)return {set:false,reason:"bad-time"};
    const it=REM.add({kind,text,due,briefing,...(kind==="timer"?{mins:+in_minutes}:{})});paintReminders();return {set:true,kind,text,when:whenText(due),time:new Date(due).toTimeString().slice(0,5),...(briefing?{briefing:true}:{})}},
  listReminders(){return {items:REM.list().map(i=>({kind:i.kind,text:i.text,when:whenText(i.due)}))}},
  findReminder(w){const i=REM.find(w);return i?{id:i.id,label:remLabel(i)}:null},
  cancelReminder(id){const ok=REM.remove(id);paintReminders();return ok},
  /* tasks (core/tasks.js): only what the user asks to add, on this machine */
  addTask(text){const t=TASKS.add(text);paintTasks();return t?{added:true,task:t.text,dup:!!t.dup,open:TASKS.open().length}:{added:false,reason:"empty"}},
  readTasks(){const all=TASKS.list(),open=all.filter(t=>!t.done);return {tasks:open.map(t=>t.text),doneToday:all.length-open.length}},
  completeTask(words,undo){const t=undo?TASKS.reopen(words):TASKS.complete(words);paintTasks();return t?{done:!undo,undo:!!undo,task:t.text,left:TASKS.open().length}:{done:false,reason:"not-found"}},
  findTask(words){return TASKS.find(words)},
  removeTask(id){const ok=TASKS.remove(id);paintTasks();return ok},
  /* notes (core/notes.js): only what the user asks to note, on this machine */
  addNote(note,text){const n=NOTES.add(note,text);paintNotes();return n?{added:true,note:n.name,lines:n.lines.length}:{added:false,reason:"empty"}},
  readNotes(note){if(note){const n=NOTES.get(note);if(n)showList([n.name]);return n?{notes:[{name:n.name,lines:n.lines}],shown:true}:{notes:[],missing:note}}const all=NOTES.list();if(all.length)showList(all.map(n=>n.name));return {notes:all.map(n=>({name:n.name,lines:n.lines})),shown:all.length>0}},
  findNote(note){const n=NOTES.get(note);return n?{name:n.name,lines:n.lines}:null},
  removeNote(note,text){const ok=text?NOTES.removeLine(note,text):NOTES.remove(note);paintNotes();return ok},
  setTheme(words){const f=findTheme(THEMES,words);if(!f||(!f.auto&&!f.key))return {changed:false,reason:"unknown-theme",themes:Object.values(THEMES).map(t=>t.name)};
    if(f.auto){P.auto.on=true;bgDirty=true;sync();save();return {changed:true,theme:"automatic",said:`Automatic: ${THEMES[P.auto.day].name} by day, ${THEMES[P.auto.night].name} in the evening.`}}
    P.theme=f.key;P.auto.on=false;bgDirty=true;sync();save();return {changed:true,theme:THEMES[f.key].name}},
  changeSetting(k,v){const r=applyControl(P,k,v);if(r.error)return {changed:false,reason:r.error};Object.assign(P,r.patch);if("layout" in r.patch)applyLayout();sync();save();
    if(r.patch.layout==="split"&&!WIDE.matches)return {changed:true,said:"Saved, but the conversation pane needs a wider window: on this screen it stays minimal."};return {changed:r.changed,said:r.said}},
  setVoice(want){if(!P.voiceByAsk)return {changed:false,reason:"change-by-asking-off"};const list=voiceChoices(),c=list.length>1||/own|mine|my/.test(String(want))?pickVoice(list,voiceNow(),want):null;
    if(!c)return {changed:false,reason:"unknown-voice",voices:list.map(v=>v.name)};if(c.id===voiceNow())return {changed:false,voice:c.name,said:`I'm already speaking as ${c.name}.`};chooseVoice(c.id);return {changed:true,voice:c.name}},
};
/* ---------- reminders, timers and alarms: rung by this window, once each ---------- */
const REM=createReminders({storage:localStorage,key:config.storage.settingsKey+".reminders"});
const remLabel=i=>i.kind==="timer"?`the ${i.text?i.text+" ":""}timer (${whenText(i.due).replace(/^in /,"")} left)`:i.kind==="alarm"?`the alarm ${whenText(i.due)}`:`the reminder to ${i.text} ${whenText(i.due)}`;
function paintReminders(){const l=REM.list().slice(0,3);$("remlist").innerHTML=l.length?l.map(i=>`<li>${esc(i.kind==="timer"?(i.text?cap1(i.text)+" timer":"Timer"):i.kind==="alarm"?"Alarm":cap1(i.text))}<small>${esc(whenText(i.due))}</small></li>`).join(""):"<li>Nothing set. Say \u201cremind me\u2026\u201d</li>"}
const cap1=t=>t?t[0].toUpperCase()+t.slice(1):t;
let ringing=null,ringT=0,ringEnd=0;
function ringOut(it){if(ringing){setTimeout(()=>ringOut(it),4000);return}ringing=it;if(S==="sleeping")wakeUp(true);
  $("ringk").textContent=it.kind==="timer"?"Timer":it.kind==="alarm"?"Alarm":"Reminder";
  $("ringt").textContent=it.kind==="timer"?(it.text?`${cap1(it.text)}: time's up`:"Time's up"):it.kind==="alarm"?`${greet()}. It's ${new Date().toTimeString().slice(0,5)}`:cap1(it.text);
  $("ringsnooze").hidden=it.kind==="timer";$("ring").hidden=false;document.body.classList.add("ringing");ac();
  const late=Date.now()-it.due>5*60000,said=it.kind==="timer"?`Your ${it.text?it.text+" ":""}timer is done.`:it.kind==="alarm"?`${greet()}. It's ${new Date().toTimeString().slice(0,5)}. Time to get up.`:`${late?"Earlier, you asked me to remind you":"Reminder"}: ${it.text}.`;
  /* alarms and timers ring with the alarm sound you chose (Settings → Sounds → Alarms), gently at first; reminders with the soft chime.
     Orion says it after the second ring, then the alarm keeps ringing (an alarm up to 10 minutes, a timer four times) */
  let n=0;ringEnd=Date.now()+(it.kind==="alarm"?10:2)*60000;const tone=it.kind!=="reminder"&&ALARM_SOUNDS[P.alarmSound]?P.alarmSound:null;
  const chime=()=>{if(ringing!==it)return;if(S==="listening"){ringT=setTimeout(chime,800);return} // quiet while it listens for "stop" or "snooze"
    const a=ac(),gap=tone&&a?playAlarm(a,sounds.out,tone,{volume:alarmSwell(n,P.alarmVol)}):0;if(!gap)sfx("confirm");
    if(++n===2)core.say(said);else if(n>2&&n%3===0)setTimeout(listenForRing,(gap||2)*1000);if(Date.now()<ringEnd&&(it.kind==="alarm"||n<4))ringT=setTimeout(chime,gap?gap*1000+(n===2?2500:400):it.kind==="alarm"?3000:2200);else if(Date.now()>=ringEnd)stopRing()};chime()}
function stopRing(snooze,mins=10){const it=ringing;if(!it)return;clearTimeout(ringT);ringing=null;$("ring").hidden=true;document.body.classList.remove("ringing");if(core.busy())core.stop();
  if(snooze){REM.snooze(it,mins);paintReminders();notice(`Snoozed for ${mins} minute${mins===1?"":"s"}.`)}else if(it.kind==="alarm"&&it.briefing){panels(true);setTimeout(()=>core.say("Here's your day."),400)}}
$("ringstop").onclick=()=>stopRing(false);$("ringsnooze").onclick=()=>stopRing(true);
addEventListener("keydown",e=>{if(ringing&&e.key==="Escape")stopRing(false)});
setInterval(()=>{const due=REM.due();if(due.length){due.forEach(ringOut);paintReminders()}else if(REM.list().some(i=>i.kind==="timer"))paintReminders()},1000);
paintReminders();
/* ---------- tasks: by voice or typing, the briefing's Tasks card (tap one to tick it off or back) and Settings → General → Tasks ---------- */
const TASKS=createTasks({storage:localStorage,key:config.storage.settingsKey+".tasks"});
function paintTasks(){const all=TASKS.list(),open=all.filter(t=>!t.done),done=all.filter(t=>t.done);
  const show=[...open.slice(0,4),...(open.length<4?done.slice(0,4-open.length):[])];
  $("tasklist").innerHTML=show.length?show.map(t=>`<li data-t="${esc(t.id)}" class="${t.done?"dn":""}" role="button" tabindex="0" aria-pressed="${!!t.done}">${esc(t.text)}</li>`).join("")+(open.length>4?`<li class="more">and ${open.length-4} more</li>`:"")
    :"<li class=\"more\">Nothing to do. Say \u201cadd \u2026 to my tasks\u201d</li>";
  const box=$("tasksset");if(!box)return;
  box.innerHTML=(all.length?all.map(t=>`<div class="trow${t.done?" dn":""}" data-t="${esc(t.id)}"><input type="checkbox" aria-label="Done" ${t.done?"checked":""}><input type="text" value="${esc(t.text)}" aria-label="Task" spellcheck="true"><button class="btn" data-td aria-label="Delete ${esc(t.text)}">Delete</button></div>`).join(""):"")
    +`<div class="trow tnew"><input type="text" id="tasknew" placeholder="Add a task" aria-label="Add a task" spellcheck="true"><button class="btn" data-ta>Add</button></div>`
    +(all.length?"":`<div class="nempty">No tasks yet. Say \u201cadd call the dentist to my tasks\u201d, then \u201ctick off the dentist\u201d when it's done. Kept on this computer only; ticked ones go after a day.</div>`)}
const tickTask=id=>{const t=TASKS.list().find(x=>x.id===id);if(!t)return;t.done?TASKS.reopen(id):TASKS.complete(id);paintTasks()};
$("tasklist").addEventListener("click",e=>{const li=e.target.closest("li[data-t]");if(li){e.stopPropagation();tickTask(li.dataset.t)}});
$("tasklist").addEventListener("keydown",e=>{const li=e.target.closest("li[data-t]");if(li&&(e.key==="Enter"||e.key===" ")){e.preventDefault();e.stopPropagation();tickTask(li.dataset.t)}});
$("tasksset").addEventListener("change",e=>{const r=e.target.closest(".trow[data-t]");if(!r)return;if(e.target.type==="checkbox")tickTask(r.dataset.t);else if(e.target.type==="text"){TASKS.setText(r.dataset.t,e.target.value);paintTasks()}});
$("tasksset").addEventListener("click",e=>{const r=e.target.closest(".trow");if(!r)return;
  if(e.target.closest("[data-td]")){const t=TASKS.find(r.dataset.t);if(t&&confirm(`Delete the task \u201c${t.text}\u201d?`)){TASKS.remove(r.dataset.t);paintTasks()}}
  if(e.target.closest("[data-ta]")){const v=$("tasknew").value;if(TASKS.add(v)){paintTasks();$("tasknew").focus()}}});
$("tasksset").addEventListener("keydown",e=>{if(e.target.id==="tasknew"&&e.key==="Enter"){e.preventDefault();if(TASKS.add(e.target.value)){paintTasks();$("tasknew").focus()}}});
paintTasks();
/* ---------- notes: asked for by voice, and Settings → General → Notes (no briefing card, by the user's choice) ---------- */
const NOTES=createNotes({storage:localStorage,key:config.storage.settingsKey+".notes"});
function paintNotes(){const all=NOTES.list();refreshList();
  const box=$("notesset");if(!box)return;
  box.innerHTML=all.length?all.map(n=>`<div class="nrow" data-n="${esc(n.id)}"><div class="nh"><b>${esc(n.name)}</b><small>${n.lines.length} ${n.lines.length===1?"line":"lines"}</small><button class="btn" data-nd>Delete</button></div>`
    +`<textarea aria-label="${esc(n.name)}, one line each" spellcheck="true">${esc(n.lines.join("\n"))}</textarea></div>`).join("")
    :`<div class="nempty">No notes yet. Say \u201cnote that the boiler code is 4471\u201d or \u201cadd milk to my shopping list\u201d. They're kept on this computer only.</div>`}
$("notesset").addEventListener("change",e=>{const r=e.target.closest(".nrow");if(r&&e.target.tagName==="TEXTAREA"){NOTES.setLines(r.dataset.n,e.target.value.split("\n"));paintNotes()}});
$("notesset").addEventListener("click",e=>{const r=e.target.closest(".nrow");if(r&&e.target.closest("[data-nd]")){const n=NOTES.get(r.dataset.n);if(n&&confirm(`Delete the ${n.name} note? This can't be undone.`)){NOTES.remove(r.dataset.n);paintNotes()}}});
paintNotes();
/* "Go to sleep": Orion says goodnight first, then sleeps once it is resting. */
let sleepAfter=false;
const online=()=>navigator.onLine&&!offline,cloudB=createCloudBackend();
const ai=createAIClient({config,backends:{preview:createPreviewBackend(),cloud:cloudB,local:createLocalBackend(),hybrid:createHybridBackend({cloud:cloudB,isOnline:online})},isOnline:online});
/* Settings by voice (ui/settings-voice.js): "open settings", "go to Sounds", "turn on start-up music", "done".
 * The page's own controls make each change (as a tap would), on every brain. */
const svParse=t=>parseSettings(t,{options:readOptions($("v-ctrl")),open:V==="controls",group:smenu.group,now:o=>+o.el.value});
let svTold=false;
function svShow(o){if(V!=="controls")show("controls");smenu.open(o.group);const el=o.el.closest(".row")||o.el.closest(".grp")||o.el;
  requestAnimationFrame(()=>el.scrollIntoView({block:"center",behavior:matchMedia("(prefers-reduced-motion: reduce)").matches?"auto":"smooth"}))}
const fire=(el,...evs)=>evs.forEach(e=>el.dispatchEvent(new Event(e,{bubbles:true})));
function settingsDo(a){const o=a.opt,open=V==="controls";
  if(a.do==="open"){show("controls");smenu.open(a.group);$("v-ctrl").scrollTop=0;const first=!svTold;svTold=true;
    return (a.group==="general"?"Here's Settings.":`Here's ${groupName(a.group)}.`)+(first?" Say what to change, or done to close.":"")}
  if(a.do==="group"){smenu.open(a.group);$("v-ctrl").scrollTop=0;return groupName(a.group)+"."}
  if(a.do==="close"){show("assistant");convo=false;ending=true;return "Done."} // closing Settings ends the conversation: the goodbye chime
  if(a.do==="locked"){svShow(o);return o.kind==="text"?`${o.label} is typed in. It's on screen now.`:`${o.label} needs a tap, so a misheard word can't change it. It's on screen now.`}
  if(open)svShow(o);
  if(a.do==="switch"){const was=o.el.getAttribute("aria-checked")==="true",want=a.value==="toggle"?!was:a.value;
    if(want===was)return `${o.label} is already ${was?"on":"off"}.`;o.el.click();return `${o.label}: ${want?"on":"off"}.`}
  if(a.do==="pick"){const c=a.choice;
    if((o.key==="vopts"||o.key==="voice")&&!P.voiceByAsk)return "Change by asking is off in Voice settings, so my voice changes only with a tap.";
    if(o.key==="vopts"){chooseVoice(c.value);return `Now I'm speaking as ${c.label}.`}
    if(o.el.tagName==="SELECT"){o.el.value=c.value;fire(o.el,"input","change")}else c.el.click();
    return `${o.label}: ${c.label}.`}
  if(a.do==="range"){o.el.value=a.to;fire(o.el,"input","change");const v=o.el.parentElement.querySelector(".val")?.textContent;return `${o.label}: ${v||"changed"}.`}
  if(a.do==="press"){o.el.click();return ""}
  return null}
const settingsNow=t=>{const a=svParse(t);if(!a)return null;const said=settingsDo(a);return said==null?null:{said}};
ui.settingsCommand=t=>{const r=settingsNow(t);return r?{done:true,said:r.said}:{done:false,reason:"not-understood",options:readOptions($("v-ctrl")).map(o=>o.label)}};
ui.calculator=(action,sum)=>calcDo(action,sum);
const core=createAssistant({config,machine:M,ai,tools:createDefaultTools({config}),ui,getSettings:()=>P,instant:t=>settingsNow(t)||calcNow(t)}); // plain sums are answered at once, here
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
/* "Go to sleep" / "goodnight" is handled here on every brain: Orion goes straight to sleep (a model might only
   say goodnight without using its go_to_sleep tool) */
/* Chimes in a spoken conversation: the mic's chime once, when you open it; none while the conversation goes on (the mic
   opens again by itself, silently: a chime after every answer was irritating); one "done" chime when it is over
   ("that's all", "goodbye", or Orion's own goodbye), and the mic stays closed. */
let ending=false,lastBye="";
const willListen=()=>convo&&P.keepListening&&P.brain!=="local"&&!!REC&&P.voiceOK&&!document.hidden;
const byeChime=()=>sfx("done");
function endChime(){if(ending){ending=false;byeChime()}else if(!willListen())sfx("done")}
const send=(t,{voice=false}={})=>{convo=voice;
  /* while an alarm, timer or reminder rings: "stop" or "snooze (for 15 minutes)", spoken or typed */
  if(ringing){const r=ringIntent(t);if(r){convo=false;if(S==="listening")setState("idle");stopRing(!!r.snooze,r.snooze);return}}
  /* a spoken or typed answer to "Needs your OK": yes approves, no declines; anything else declines and goes on as a new request */
  if(!pending.length&&core.awaiting){const yes=approvalIntent(t);if(S==="listening")setState("confirm");if(yes!==null){core.answerApproval(yes);return}core.answerApproval(false)}
/* "that's all", "goodbye": Orion answers briefly ("As you wish."), then the done chime; the mic stays closed */
if(!pending.length&&V!=="controls"&&endIntent(t)){convo=false;core.stop();if(S!=="idle")setState("idle");lastBye=endReply(lastBye);ending=true;core.say(lastBye);return}
  if(!pending.length&&sleepIntent(t)&&!(V==="controls"&&svParse(t)?.do==="close")){core.stop();goSleep();return}if(!pending.length&&(setOpen||panelsOpen||listOpen||calcOpen)&&closeIntent(t)&&!calcOpen){closeList();closeSet();if(panelsOpen)panels(false);return}const files=pending;pending=[];renderTray();core.send(t,{files})},stop=()=>{convo=false;return core.stop()},answerAsk=yes=>core.answerApproval(yes);
$("form").onsubmit=e=>{e.preventDefault();if((busy||S==="speaking")&&!$("q").value.trim()&&!pending.length){stop();return}send($("q").value);$("q").value="";if(LAY==="minimal"){$("q").blur();setTyping(false)}};
$("bform").onsubmit=e=>{e.preventDefault();send($("bq").value);$("bq").value=""};
document.querySelectorAll("#sugg button").forEach(b=>b.onclick=()=>send(b.textContent));
document.addEventListener("click",e=>{const b=e.target.closest("[data-act]");if(b)answerAsk(b.dataset.act==="yes")});
$("stage").addEventListener("click",e=>{if(e.target===$("stage")||e.target===$("cv"))stageTap()});function stageTap(){if(S==="sleeping")wakeUp();else if(busy||S==="speaking")stop();else if(S==="listening"){convo=autoHeard=false;setState("idle")}};
/* ---------- voice typing (voice/listen.js; asks first, never on Local) ---------- */
const REC=findRecognition(window);
/* A short line under the message box; with actions it stays until answered. */
function notice(text,actions=""){clearTimeout(noticeT);$("hint").innerHTML=esc(text)+actions;
  if(text&&!actions)noticeT=setTimeout(()=>{$("hint").textContent=""},config.timeouts.noticeMs)}
const heardNothing=r=>{$("q").value="";const quiet=autoHeard&&r==="nothing";autoHeard=false;convo=false;if(S==="listening")setState("idle");
  notice(quiet?LISTEN_MESSAGES.closed:LISTEN_MESSAGES[r]||LISTEN_MESSAGES.failed)};
function listenStart(){
  if((busy||S==="speaking")&&S!=="confirm")stop(); // while a card waits for your OK, listening must not cancel it
  listener=listener||createListener({Recognition:REC,lang:navigator.language||"en-GB",pauseMs:config.voice.endPauseMs,
    onInterim:t=>{$("q").value=t;heardAt=performance.now();M.extend()},
    onFinal:t=>{$("q").value="";autoHeard=false;send(t,{voice:true})},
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
  if(S==="sleeping")wakeUp(true);/* the mic wakes Orion and starts listening straight away */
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
  if(V==="controls"&&e.key===" "&&$("start").hidden&&!e.metaKey&&!e.ctrlKey&&!e.altKey&&!typingIn(e.target)&&!/^(BUTTON|A|SUMMARY)$/.test(e.target.tagName)&&!e.target.closest("[role=button]")){e.preventDefault();if(!e.repeat)pressDown();return} // hold space to talk in Settings too
  if(V!=="assistant"||!$("start").hidden||e.metaKey||e.ctrlKey||e.altKey||typingIn(e.target))return;
  if(e.key===" "&&!/^(BUTTON|A)$/.test(e.target.tagName)){e.preventDefault();if(!e.repeat)pressDown();return}
  if(activeOrbit().on&&(e.key==="ArrowRight"||e.key==="ArrowLeft")&&!document.body.classList.contains("typing")){e.preventDefault();activeOrbit().step(e.key==="ArrowRight"?1:-1);return}
  if(e.key==="\\"){e.preventDefault();toggleLayout();return}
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
let launchT=0,nameGoT=0;const NAME_FADE_MS=520; /* the name's quick fade (styles: .namegoing) before the clock */
/* the launch ring starts on Orion's ring straight above the first O of the name (about 10 o'clock) */
function bootStartAngle(){const w=$("wmb").getBoundingClientRect(),st=$("stage"),sr=st.getBoundingClientRect(),cs=getComputedStyle(st);
  const R=parseFloat(cs.getPropertyValue("--orb-r")),cx=sr.left+sr.width/2;if(!R||!w.width)return null; /* not laid out yet: the frame loop asks again */
  const dx=Math.max(-R*.9,Math.min(R*.9,w.left+w.width*FIRST_O-cx));return Math.atan2(-Math.sqrt(R*R-dx*dx),dx)}
let bootStart=null;
/* the start angle, measured once the page is laid out (on the first launch the first frame comes before that) */
function bootAt(){if(bootStart==null&&performance.now()-bootT<RING_DRAW_MS)bootStart=bootStartAngle();return bootStart??-Math.PI/2}
/* still: the ring and name are put in place already drawn, without their animation (under the start-up launch, which hands over to them) */
function runBoot(quiet,{launch=false,force=false,silent=false,hold=0,still=false,ringLater=false}={}){bootT=ringLater?performance.now()+1e9:performance.now()-(still?RING_DRAW_MS+60:0);bootStart=bootStartAngle();boot=still&&!ringLater?1:0;if(!still){mark.launch(launchTiming());if(launch)letterShadows(launchTiming())}
  if(launch)document.body.classList.add("launching");clearTimeout(launchT);launchT=setTimeout(()=>{/* the name fades first, then the clock comes in */document.body.classList.add("namegoing");document.body.classList.remove("launching");clearTimeout(nameGoT);nameGoT=setTimeout(()=>document.body.classList.remove("namegoing"),NAME_FADE_MS)},(letterTimes(P.launch.sound)[4]+config.timeouts.wordmarkHoldMs/1000)*1000+hold);
  statusOverride=quiet?null:greet();setState("idle");if(launch){if(!silent)playLaunch({force})}else sfx("wake");setTimeout(()=>{statusOverride=null;if(S==="idle")setState("idle")},2600)}
/* Asleep, the screen keeps only Orion and the clock: what it last said fades (the history is kept), and any cards close. */
function goSleep(){stop();sfx("sleep");closeSet();if(panelsOpen)panels(false);setState("sleeping");$("hint").textContent=""}
/* Waking from sleep: Orion sings its name at its usual speed (Settings → Sounds → Sing when waking), but not when the mic
   woke it (quiet), since the mic would hear the song */
function wakeUp(quiet){runBoot(quiet,!quiet&&P.wakeSing?{launch:true,force:P.launch.when!=="never"}:{})}
/* The letters' shadows at launch: a copy of the name drawn as shadows (styles: .wsd), each letter's timed to land with it */
function letterShadows({start,gap}){$("wmbS")?.remove();if(reduce.matches)return;const h=$("wmb"),c=h.cloneNode(true);
  c.id="wmbS";c.classList.remove("launch","hov");c.classList.add("wsd");["role","aria-label"].forEach(a=>c.removeAttribute(a));c.setAttribute("aria-hidden","true");
  c.querySelectorAll(".wsh,mask").forEach(e=>e.remove());c.querySelectorAll("[mask]").forEach(e=>e.removeAttribute("mask"));c.querySelectorAll("[id]").forEach(e=>e.removeAttribute("id"));
  c.style.setProperty("--start",start+"ms");c.style.setProperty("--gap",gap+"ms");h.parentNode.insertBefore(c,h);setTimeout(()=>c.remove(),start+gap*4+1600)}
/* The start-up (Settings → Sounds → Start-up screen; ui/cine-launch.js, agreed from the launch mock-ups): full screen,
   close on the first O, a point of light on the first heartbeat of the start-up music that pulses with each beat; on
   the hit the ring shines into existence and draws round as the view pulls back; each letter rises on its sung note; a
   white bar glints across the name with a glass tap; then the picture fades, leaving Orion's own ring and name, which
   started their launch silently underneath. A tap or any key skips: Orion's own launch at once (it sings, unless the
   name is already being sung). The sounds share one gain, so a skip can fade what hasn't played yet. */
let starting=false;
const cine=createCineLaunch({geometry(){const st=$("stage"),sr=st.getBoundingClientRect(),cs=getComputedStyle(st),w=$("wmb").getBoundingClientRect();
  const R=parseFloat(cs.getPropertyValue("--orb-r"))||Math.min(innerWidth,innerHeight)*.22,cy=parseFloat(st.style.getPropertyValue("--orb-cy"));
  const xs=[...$("wmb").querySelectorAll(".wl text")].slice(0,5).map(t=>+t.getAttribute("x"));
  return {cx:sr.left+sr.width/2,cy:Number.isFinite(cy)?sr.top+cy:w.top+w.height/2,R,word:w,letters:xs.length===5&&xs.every(Number.isFinite)?xs:[51,128,193,264,355]}}});
function startUp(){if(starting)return;if(!P.startScreen||reduce.matches){runBoot(false,{launch:true});return}
  starting=true;document.body.classList.add("waking","booting");setState("idle");
  const key=P.launch.sound,TL=cineTimeline(letterTimes(key)),a=ac(),sing=P.launch.when!=="never";
  let bus=null;
  if(a&&a.state==="running"&&(P.startMusic||sing)){const c=sounds.ctx,T0=c.currentTime+.06;bus=c.createGain();bus.connect(sounds.out);
    if(P.startMusic)scheduleBootMusic(c,bus,{at:T0,volume:P.vol});
    if(sing)scheduleLaunch(c,bus,key,{at:T0+TL.launch,volume:P.vol});
    scheduleGlassTap(c,bus,{at:T0+TL.tap,freq:glassNote(LAUNCH_SOUNDS[key].root),volume:P.vol});
    setTimeout(()=>bus.disconnect(),(TL.end+8)*1000)}
  const skip=e=>{if(e.type==="keydown"&&(e.metaKey||e.ctrlKey||e.altKey))return;e.preventDefault();e.stopPropagation();run.skip()};
  const hold=QS.get("handoff")!=="fade"; /* agreed: the name stays and becomes Orion's, and Orion's ring draws itself on again (?handoff=fade: the old crossfade) */
  if(hold)document.body.classList.add("cinename"); /* the picture's name is Orion's name until the clock */
  const run=cine.play({letters:letterTimes(key),hold,nameDone:()=>!document.body.classList.contains("launching"),
    onRing(){bootT=performance.now();bootStart=bootStartAngle()}, /* Orion's own ring draws itself on again, flashes and all */onGone(){document.body.classList.remove("cinename")},
    onPrepare(skipped){document.body.classList.remove("waking");
      const singing=!!bus&&sing&&run.t()>=TL.launch-.1; /* the name is already being sung: let it finish */
      if(skipped&&bus&&!singing){const c=sounds.ctx;bus.gain.setTargetAtTime(0,c.currentTime,.08)}
      runBoot(false,skipped?{launch:true,force:sing,silent:singing}:hold?{launch:true,silent:true,still:true,hold:3600,ringLater:true}:{launch:true,silent:true,hold:2200})},
    onEnd(){removeEventListener("pointerdown",skip,true);removeEventListener("keydown",skip,true);starting=false;document.body.classList.remove("waking","booting")}});
  addEventListener("pointerdown",skip,true);addEventListener("keydown",skip,true)}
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
/* The clock in the O (ui/clock-face.js): the time in seven-segment digits and the date small underneath.
 * It shows while Orion rests; styles/layouts.css fades it back for every other state and during the launch. */
const LOCALE=navigator.language||"en-GB";let faceKey="";
function paintFace(d){const tp=timeParts(d),dp=dateParts(d,LOCALE),k=tp.text+dp.text+P.faceClock;
  document.body.classList.toggle("noface",!P.faceClock);if(k===faceKey)return;faceKey=k;
  const t=segments(tp.text),dd=segments(dp.text);$("ftime").setAttribute("viewBox",`-6 -2 ${t.width+12} 106`);$("ftime").innerHTML=t.svg;
  $("fdate").setAttribute("viewBox",`-6 -2 ${dd.width+12} 106`);$("fdate").innerHTML=dd.svg;$("fwd").textContent=dp.weekday;
  $("face").setAttribute("aria-label",d.toLocaleString(LOCALE,{hour:"2-digit",minute:"2-digit",hour12:false,weekday:"long",day:"numeric",month:"long"}))}
/* the weather symbol beside the temperature: from the description, with the moon at night */
const paintWeather=d=>{const el=$("wxi"),live=WX.last&&hasPlace(P.wx);if(el)el.innerHTML=weatherIcon(conditionOf(live?WX.last.cond:$("wxd").textContent),live?!WX.last.day:isNight(d,{from:config.ui.nightFromHour,to:config.ui.nightToHour}))};
/* ---------- the weather: your town's forecast on the Weather card (platform/weather.js) ---------- */
const WX=createWeather({config}),WX_SAMPLE={t:$("wxt").textContent,d:$("wxd").textContent};
const WX_NOTE={"no-server":"The weather needs the Orion server on your Mac (npm run dev)",busy:"The weather service is busy. Try again in a little while",denied:"Location was turned down. Type your town instead",
  "no-location":"Your Mac didn't give a location. In System Settings → Privacy & Security → Location Services, turn on Google Chrome, then quit Chrome and open it again. Or just type your town","not-found":"No town by that name. Try adding the county or country",default:"Couldn't reach the weather service. Try again in a little while"};
function paintForecast(d){if(d){$("wxt").textContent=`${d.temp}°`;$("wxd").textContent=d.line}else{$("wxt").textContent=WX_SAMPLE.t;$("wxd").textContent=WX_SAMPLE.d}
  $("wxh").textContent=d&&P.wx.name&&P.wx.name!=="Your location"?`Weather · ${P.wx.name}`:"Weather";paintWeather(new Date())}
async function refreshWeather(force){if(!hasPlace(P.wx))return;const r=await WX.forecast(P.wx,{force});if(r.ok)paintForecast(r.data);return r}
let wxPicks=[];
function wxUI(msg){const on=hasPlace(P.wx);$("wxforget").hidden=!on;if(on&&document.activeElement!==$("wxtown"))$("wxtown").value=P.wx.name!=="Your location"?P.wx.name:"";
  $("wxnote").textContent=msg||(on?`Showing ${P.wx.name==="Your location"?"where you are":P.wx.name}. Only a rough location (about 1 km) is sent, to Open-Meteo`:"Your town, for the weather card and questions about the weather. Only a rough location (about 1 km) is sent, to Open-Meteo")}
async function setPlace(p){P.wx=roundPlace(p);save();$("wxpick").hidden=true;wxUI();const r=await refreshWeather(true);if(r&&!r.ok)wxUI(WX_NOTE[r.reason]||WX_NOTE.default)}
async function findTown(){const q=$("wxtown").value.trim();if(!q)return;$("wxfind").disabled=true;wxUI("Looking…");const r=await WX.find(q);$("wxfind").disabled=false;
  if(!r.ok)return wxUI(WX_NOTE[r.reason]||WX_NOTE.default);if(!r.places.length)return wxUI(WX_NOTE["not-found"]);
  if(r.places.length===1)return setPlace(r.places[0]);wxPicks=r.places;
  $("wxsel").innerHTML=`<option value="">Pick one</option>`+r.places.map((p,i)=>`<option value="${i}">${esc(p.name)}${p.area?", "+esc(p.area):""}</option>`).join("");$("wxpick").hidden=false;wxUI("Several places match. Pick yours below")}
$("wxfind").onclick=findTown;$("wxtown").onkeydown=e=>{if(e.key==="Enter"){e.preventDefault();findTown()}};
$("wxsel").onchange=e=>{const p=wxPicks[+e.target.value];if(e.target.value!==""&&p)setPlace(p)};
$("wxhere").onclick=async()=>{wxUI("Asking your browser…");const r=await hereNow();if(r.ok)setPlace(r.place);else wxUI(WX_NOTE[r.reason]||WX_NOTE.default)};
$("wxforget").onclick=()=>{P.wx={...DEFAULT_SETTINGS.wx};save();$("wxtown").value="";wxUI();paintForecast(null)};
/* for the get_weather tool: your town, or a named place (looked up, not saved) */
const HERE=/^(here|home|my (town|place|location|area)|(my |the )?(current|own) (location|town|place)|where i am|where i live|local|nearby|me|user'?s? (town|location))$/i;
async function weatherFor(place){let p=P.wx;place=String(place||"").trim().replace(/[.?!]+$/,"");
  if(place&&(HERE.test(place)||(hasPlace(P.wx)&&P.wx.name&&place.toLowerCase()===P.wx.name.toLowerCase())))place="";
  if(place){const f=await WX.find(place);if(!f.ok)return{available:false,reason:f.reason};if(!f.places.length)return{available:false,reason:"not-found",place};p=f.places[0]}
  else if(!hasPlace(p))return{available:false,reason:"no-place",fix:"Settings → General → Weather"};
  const r=place?await createWeather({config}).forecast(p):await WX.forecast(p);if(!r.ok)return{available:false,reason:r.reason};
  if(p===P.wx)paintForecast(r.data);const{temp,cond,wind,low,high,rainIn,line,next}=r.data;
  return{available:true,place:p.name==="Your location"?"where you are":p.name,temp,cond,wind,low,high,rainIn,line,next}}
refreshWeather();setInterval(()=>refreshWeather(),config.weather.refreshMin*60000);
/* ---------- Outlook: Settings → Privacy → Connections (connectors/outlook.js; the sign-in stays on the Orion server) ---------- */
const OL_NOTE={"no-server":"Needs the Orion server on your Mac (npm run dev)","not-configured":"Not set up yet: add ORION_MS_CLIENT_ID to .env, then restart Orion",
  "app-setup":"Microsoft turned the app down. Check the app registration (personal accounts, public client flows on)",declined:"Sign-in was turned down. Try again when you're ready",
  expired:"The code ran out. Press Connect for a new one",busy:"Microsoft is busy. Try again in a little while",default:"Couldn't reach Microsoft. Try again in a little while"};
let olTimer=null;
function olUI(st,msg){const b=$("olbtn"),code=$("olcode");clearTimeout(olTimer);
  const p=st.pending&&!st.pending.failed?st.pending:null;code.hidden=!p;if(p){$("olc").textContent=p.code;$("olurl").textContent=p.url.replace(/^https?:\/\//,"");$("olurl").href=p.url;olTimer=setTimeout(olCheck,3000)}
  b.hidden=!st.configured;b.textContent=st.connected?"Disconnect":p?"Cancel":"Connect";b.classList.toggle("warn",!!st.connected);
  $("olnote").textContent=msg||(st.connected?`Connected${st.account?` as ${st.account}`:""}. Orion reads your inbox when you ask, and sends only after you press Approve`
    :p?"Waiting for you to sign in…":st.pending?.failed?OL_NOTE[st.pending.failed]:st.configured?"Read and answer your Hotmail. Nothing is sent without your OK":OL_NOTE[st.reason]||OL_NOTE["not-configured"])}
async function olCheck(){const was=OL.connected,st=await OL.status();olUI(st);if(was!==OL.connected)render();if(st.connected&&!was&&setOpen==="mail")closeSet()}
$("olbtn").onclick=async()=>{const st=OL.state,b=$("olbtn");b.disabled=true;
  if(st.connected||(st.pending&&!st.pending.failed)){await OL.disconnect();if(setOpen==="mail")closeSet();await olCheck()}
  else{olUI(st,"Asking Microsoft for a code…");const r=await OL.connect();if(!r.ok)olUI(st,OL_NOTE[r.reason]||OL_NOTE.default);else await olCheck()}
  b.disabled=false};
$("olcopy").onclick=async()=>{try{await navigator.clipboard.writeText($("olc").textContent);$("olcopy").textContent="Copied"}catch{$("olcopy").textContent="Select it"}setTimeout(()=>$("olcopy").textContent="Copy code",1600)};
olCheck();
const clock=()=>{const d=new Date();momentNow=MOMENT_ASKED||datedMoment(d);paintWeather(d);if(activeTheme(P,d)!==curTheme)sync();$("clock").textContent=d.toLocaleTimeString([],{hour:"numeric",minute:"2-digit"});paintFace(d);const on=navigator.onLine&&!offline;
  $("rNet").innerHTML=`<span class="dot${on?"":" off"}"></span>${on?"Online":"Offline"}`;$("rBrain").textContent={local:"Local brain",hybrid:"Hybrid brain",cloud:"Cloud brain"}[P.brain]};
clock();setInterval(()=>{clock();if(V==="controls")$("perfdesc").textContent=perfText()},5000);addEventListener("online",clock);addEventListener("offline",clock);

/* ---------- settings ---------- */
const BD={local:"Everything runs on this machine through LM Studio or Ollama. Private and works offline.",hybrid:"Orion answers on this machine first. If it can't, it searches the web from here, and only then asks Claude, so Claude is used only when needed.",cloud:"Every request goes to a cloud model. Strongest answers, needs an internet connection."};
const IC={calendar:'<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/>',files:'<path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/>',
  browser:'<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c3.5 3.5 3.5 14.5 0 18M12 3c-3.5 3.5-3.5 14.5 0 18"/>',home:'<path d="M3 11l9-7 9 7v9a1 1 0 0 1-1 1h-5v-6h-6v6H4a1 1 0 0 1-1-1z"/>',
  code:'<path d="M8 7l-5 5 5 5M16 7l5 5-5 5"/>',mail:'<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M3 7l9 6 9-6"/>',screen:'<rect x="3" y="4" width="18" height="13" rx="2"/><path d="M8 21h8M12 17v4"/>'};
const AB=[["calendar","Calendar","Read and add events"],["files","Files","Find and open documents on this machine"],["browser","Web search","Live answers: news, sport, opening times. Claude searches the web for you (not on Local)"],["home","Smart home","Lights, heating and plugs"],["code","Code","Explain, write and run code"],["mail","Email","Draft and summarise messages"],["screen","Screen reading","See what's on screen when you ask"]];
$("abil").innerHTML=AB.map(([k,n,d])=>`<div class="row"><span class="ic"><svg viewBox="0 0 24 24">${IC[k]}</svg></span><div class="tx"><div>${n}</div><small>${d}</small></div><button class="sw" role="switch" data-a="${k}" aria-label="${n}"></button></div>`).join("");
$("thopts").innerHTML=Object.entries(THEMES).map(([k,t])=>`<button class="op" data-th="${k}"><span class="thumb"><canvas data-th="${k}"></canvas><svg viewBox="0 0 420 100" aria-hidden="true">${wmInner(t.wordmark)}</svg></span><div>${t.name}${t.mockup?'<span class="tag">Mockup</span>':""}</div><small>${t.desc}</small></button>`).join("");
{const opts=Object.entries(THEMES).map(([k,t])=>`<option value="${k}">${esc(t.name)}</option>`).join("");$("autoday").innerHTML=$("autonight").innerHTML=opts}
$("metal").innerHTML=Object.entries(METALS).map(([k,m])=>`<option value="${k}">${m.name}</option>`).join("");
$("letter").innerHTML=`<option value="match">Match the theme</option>`+Object.entries(WM).map(([k,w])=>`<option value="${k}">${w.name}</option>`).join("");
$("wvopts").innerHTML=Object.entries(WV).map(([k,w])=>`<button class="op" data-wv="${k}"><canvas class="pv"></canvas><div>${w.n}</div><small>${w.d}</small></button>`).join("");
const wvPrev=[...document.querySelectorAll("#wvopts .op")].map(b=>({k:b.dataset.wv,o:mk(b.querySelector("canvas"))}));
$("sdopts").innerHTML=Object.entries(SOUNDS).map(([k,s])=>`<div class="op" data-sd="${k}" role="button" tabindex="0"><div>${s.n}</div><small>${s.d}</small>${k==="off"?"":`<button class="play" data-try="${k}" aria-label="Play ${s.n}"><svg viewBox="0 0 24 24"><path d="M8 5l11 7-11 7z"/></svg></button>`}</div>`).join("");
$("alopts").innerHTML=Object.entries(ALARM_SOUNDS).map(([k,s])=>`<div class="op" data-al="${k}" role="button" tabindex="0"><div>${s.name}</div><small>${s.desc}</small><button class="play" data-altry="${k}" aria-label="Play ${s.name}"><svg viewBox="0 0 24 24"><path d="M8 5l11 7-11 7z"/></svg></button></div>`).join("");
$("lsopts").innerHTML=Object.entries(LAUNCH_SOUNDS).map(([k,s])=>`<div class="op" data-ls="${k}" role="button" tabindex="0"><div>${s.name}</div><small>${s.desc}</small><button class="play" data-lstry="${k}" aria-label="Play ${s.name}"><svg viewBox="0 0 24 24"><path d="M8 5l11 7-11 7z"/></svg></button></div>`).join("");
$("lwhen").innerHTML=Object.entries(LAUNCH_WHEN).map(([k,l])=>`<option value="${k}">${l}</option>`).join("");
$("evs").innerHTML=[["wake","Wake"],["listen","Listening"],["done","Done"],["confirm","Needs OK"],["error","Error"],["sleep","Sleep"]].map(([e,n])=>`<button class="btn" data-ev="${e}">${n}</button>`).join("");
function sync(){
  applyMetal(P.metal);$("metal").value=P.metal;$("metaldesc").textContent=metal(P.metal).desc+". The colour of Orion's ring at rest. The lettering always stays the same";
  document.querySelectorAll("#brain button").forEach(b=>b.classList.toggle("on",b.dataset.b===P.brain));$("bdesc").textContent=BD[P.brain];
  document.querySelectorAll("#depth button").forEach(b=>b.classList.toggle("on",b.dataset.d===P.depth));$("ddesc").textContent=DEPTHS[P.depth].desc;
  document.querySelectorAll("#inside button").forEach(b=>b.classList.toggle("on",b.dataset.in===P.inside));
  document.querySelectorAll("#perf button").forEach(b=>b.classList.toggle("on",b.dataset.pf===P.perf));$("perfdesc").textContent=perfText();
  $("indesc").textContent=INSIDE_DESC[P.inside]||"";
  document.querySelectorAll("#layout button").forEach(b=>b.classList.toggle("on",b.dataset.lay===P.layout));$("laydesc").textContent=LAYOUTS[P.layout].desc+(matchMedia("(pointer:fine)").matches?" Press \\ to switch.":"");
  $("tone").value=P.tone;$("tdesc").textContent=TONES[P.tone].desc;$("callme").value=P.callme;$("bday").value=P.birthday||"";wxUI();
  document.querySelectorAll(".sw[data-p]").forEach(b=>b.setAttribute("aria-checked",!!P[b.dataset.p]));
  document.querySelectorAll(".sw[data-a]").forEach(b=>b.setAttribute("aria-checked",!!P.abil[b.dataset.a]));
  curTheme=activeTheme(P);document.querySelectorAll("button[data-th]").forEach(b=>b.classList.toggle("on",b.dataset.th===curTheme));
  {const A=P.auto;$("autoon").setAttribute("aria-checked",!!A.on);document.querySelectorAll(".auto-row").forEach(r=>r.hidden=!A.on);
   $("autoday").value=A.day;$("autonight").value=A.night;$("autofrom").value=A.from;$("autoto").value=A.to;
   $("autodesc").textContent=A.on?`${THEMES[A.day].name} from ${A.from} to ${A.to}, ${THEMES[A.night].name} the rest of the time. Picking a theme above turns this off.`:"A bright theme for the working day and another for the evening"}$("letter").value=P.letter;$("bgs").value=P.bgs;$("bgsv").textContent=Math.round(P.bgs*100)+"%";
  $("bg").style.opacity=.25+.75*P.bgs;document.body.classList.toggle("light",isLight());document.body.dataset.theme=curTheme;document.body.classList.toggle("cool",THM().light==="cool");applyWM();bgDirty=true;
  document.querySelectorAll("[data-wv]").forEach(b=>b.classList.toggle("on",b.dataset.wv===P.wave));
  document.querySelectorAll("[data-sd]").forEach(b=>b.classList.toggle("on",b.dataset.sd===P.sound));
  document.querySelectorAll("[data-ls]").forEach(b=>b.classList.toggle("on",b.dataset.ls===P.launch.sound));document.querySelectorAll("[data-al]").forEach(b=>b.classList.toggle("on",b.dataset.al===P.alarmSound));document.querySelectorAll("[data-av]").forEach(b=>b.classList.toggle("on",b.dataset.av===P.alarmVol));$("alvdesc").textContent=(ALARM_VOLUMES[P.alarmVol]||ALARM_VOLUMES.everyday).desc;$("lwhen").value=P.launch.when;
  $("wave").style.display=P.wave==="off"?"none":"";
  $("wake").value=P.wake;$("wsize").value=P.wsize;$("wsizev").textContent=P.wsize;$("wop").value=P.wop;$("wopv").textContent=(+P.wop).toFixed(2);$("corner").value=P.corner;
  renderVoices();
  $("rate").value=P.rate;$("ratev").textContent=(+P.rate).toFixed(2);$("pitch").value=P.pitch;$("pitchv").textContent=(+P.pitch).toFixed(2);
  $("vol").value=P.vol;$("volv").textContent=String(Math.round(P.vol*10));
  document.querySelectorAll("#dsl input").forEach(i=>{i.value=P[i.dataset.k];i.nextElementSibling.textContent=P[i.dataset.k]});
  applyWM();place();syncMode();clock();renderState()}
document.querySelectorAll("#brain button").forEach(b=>b.onclick=()=>{P.brain=b.dataset.b;sync();save()});
document.querySelectorAll("#depth button").forEach(b=>b.onclick=()=>{P.depth=b.dataset.d;sync();save()});
/* chosen in Settings, the layout changes when you leave Settings (Done), so the page behind does not rearrange */
document.querySelectorAll("#layout button").forEach(b=>b.onclick=()=>{P.layout=b.dataset.lay;if(V!=="controls")applyLayout();sync();save()});
document.querySelectorAll("#perf button").forEach(b=>b.onclick=()=>{P.perf=b.dataset.pf;bgDirty=true;sync();save()});
document.querySelectorAll("#inside button").forEach(b=>b.onclick=()=>{P.inside=b.dataset.in;bgDirty=true;sync();save();paintThumbs()});
document.querySelectorAll(".sw[data-p],.sw[data-a]").forEach(b=>b.onclick=()=>{if(b.dataset.p)P[b.dataset.p]=!P[b.dataset.p];else P.abil[b.dataset.a]=!P.abil[b.dataset.a];sync();save()});
document.querySelectorAll("button[data-th]").forEach(b=>b.onclick=()=>{P.theme=b.dataset.th;P.auto.on=false;bgDirty=true;sync();save()});
$("autoon").onclick=()=>{P.auto.on=!P.auto.on;sync();save()};
[["autoday","day"],["autonight","night"],["autofrom","from"],["autoto","to"]].forEach(([id,k])=>$(id).onchange=e=>{if(e.target.value){P.auto[k]=e.target.value;sync();save()}});
$("letter").onchange=e=>{P.letter=e.target.value;sync();save()};
$("metal").onchange=e=>{P.metal=e.target.value;sync();save();renderState();paintThumbs()};
$("bgs").oninput=e=>{P.bgs=+e.target.value;sync();save()};
document.querySelectorAll("[data-wv]").forEach(b=>b.onclick=()=>{P.wave=b.dataset.wv;sync();save()});
document.querySelectorAll("[data-sd]").forEach(b=>{const pick=()=>{P.sound=b.dataset.sd;sync();save();sfx("done")};b.onclick=e=>{if(!e.target.closest(".play"))pick()};b.onkeydown=e=>{if(e.target===b&&(e.key==="Enter"||e.key===" ")){e.preventDefault();pick()}}});
document.querySelectorAll("[data-ls]").forEach(b=>{const pick=()=>{P.launch.sound=b.dataset.ls;sync();save()};b.onclick=e=>{if(!e.target.closest(".play"))pick()};b.onkeydown=e=>{if(e.target===b&&(e.key==="Enter"||e.key===" ")){e.preventDefault();pick()}}});
document.querySelectorAll("[data-al]").forEach(b=>{const pick=()=>{P.alarmSound=b.dataset.al;sync();save();const a=ac();if(a)playAlarm(a,sounds.out,P.alarmSound,{volume:alarmSwell(0,P.alarmVol)})};b.onclick=e=>{if(!e.target.closest(".play"))pick()};b.onkeydown=e=>{if(e.target===b&&(e.key==="Enter"||e.key===" ")){e.preventDefault();pick()}}});
document.querySelectorAll("[data-av]").forEach(b=>b.onclick=()=>{P.alarmVol=b.dataset.av;sync();save();const a=ac();if(a)playAlarm(a,sounds.out,P.alarmSound,{volume:ALARM_VOLUMES[P.alarmVol].to})}); // you hear how loud it gets
document.querySelectorAll("[data-altry]").forEach(b=>b.onclick=()=>{const a=ac();if(a)playAlarm(a,sounds.out,b.dataset.altry,{volume:alarmSwell(0,P.alarmVol)})});
document.querySelectorAll("[data-lstry]").forEach(b=>b.onclick=()=>{const k=b.dataset.lstry;mark.launch(LAUNCH_SOUNDS[k].timing);playLaunch({force:true,key:k})});
$("lwhen").onchange=e=>{P.launch.when=e.target.value;save()};
document.querySelectorAll("[data-try]").forEach(b=>b.onclick=()=>{const k=b.dataset.try;ac();setTimeout(()=>{sfx("wake",k);setTimeout(()=>sfx("done",k),900)},60)});
document.querySelectorAll("[data-ev]").forEach(b=>b.onclick=()=>{ac();setTimeout(()=>sfx(b.dataset.ev),60)});
$("tone").onchange=e=>{P.tone=e.target.value;sync();save()};
$("callme").oninput=e=>{P.callme=e.target.value.slice(0,40);save()};
$("bday").onchange=e=>{P.birthday=/^\d{4}-\d{2}-\d{2}$/.test(e.target.value)?e.target.value:"";save()};
$("wake").oninput=e=>{P.wake=e.target.value;save();renderState()};
$("wsize").oninput=e=>{P.wsize=+e.target.value;sync();save()};
$("wop").oninput=e=>{P.wop=+e.target.value;sync();save()};
$("vol").oninput=e=>{P.vol=Math.round(+e.target.value*10)/10;sync();save()};
$("voice").onchange=e=>{P.voice=e.target.value;P.ownVoice=false;save();renderVoices()};
/* Settings → Voice: your voice first, then the computer's few best voices (voice/device-voice.js). Tap one to choose it and hear it. */
const hasOwn=()=>config.voice.backend==="cloud";
function voiceChoices(){const out=hasOwn()?[{id:"own",name:"Your voice",desc:"Made with ElevenLabs. Never used on Local"}]:[];
  const vs=curateVoices(dvoice.voices||[]);const cur=P.voice&&(dvoice.voices||[]).find(v=>v.name===P.voice);if(cur&&!vs.includes(cur))vs.push(cur);
  vs.forEach(v=>out.push({id:v.name,name:shortName(v.name),desc:(/^en[-_]GB/i.test(v.lang)?"British":/^en[-_]US/i.test(v.lang)?"American":v.lang)+(v.localService?", on this computer":", online: the text goes to the voice's maker")}));return out}
const voiceNow=()=>ownVoice()?"own":(P.voice||$("voice").value);
function chooseVoice(id){if(id==="own")P.ownVoice=true;else{P.ownVoice=false;P.voice=id;$("voice").value=id}save();renderVoices()}
function renderVoices(){const now=voiceNow();$("vopts").innerHTML=voiceChoices().map(c=>`<button class="op${c.id===now?" on":""}" role="radio" aria-checked="${c.id===now}" data-vo="${esc(c.id)}"><div>${esc(c.name)}</div><small>${esc(c.desc)}</small></button>`).join("")||'<small class="none">No voices on this computer</small>';
  const m=config.ai.models,cl=config.ai.backend==="cloud",lo=!!config.ai.hasLocal,b=!cl&&!lo?"preview":P.brain==="local"||!cl?"local":P.brain==="hybrid"&&lo?"hybrid":"cloud";
  $("answering").textContent=b==="preview"?"Preview: sample answers (no AI connected yet)":b==="local"?`Local brain: ${m.local}, on this machine`:b==="hybrid"?`${m.local} on this machine, then ${modelName(m.cloud)} when needed (Hybrid brain)`:modelName(m.cloud)+(P.brain==="hybrid"?" (Hybrid brain)":" (Cloud brain)")}
const modelName=id=>{const r=String(id).match(/^claude-([a-z]+)-(\d+)(?:-(\d+))?/);return r?`Claude ${r[1][0].toUpperCase()+r[1].slice(1)} ${r[2]}${r[3]?"."+r[3]:""}`:id};
$("vopts").onclick=e=>{const b=e.target.closest("[data-vo]");if(!b)return;chooseVoice(b.dataset.vo);ac();if(S==="sleeping")wakeUp(true);say(greet()+". This is how I sound.",()=>{},()=>{if(S==="speaking")setState("idle")},true);setState("speaking")};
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
$("boot").onclick=()=>{dev(false);show("assistant");if(P.startScreen)startUp();else runBoot(false,{launch:true,force:true})};
$("offl").onclick=()=>{offline=!offline;$("offl").textContent=offline?"Back online":"Simulate offline";clock()};
addEventListener("keydown",e=>{const typing=e.target.tagName==="INPUT";if(e.key==="`"&&!typing)dev(!$("dev").classList.contains("open"));
  if(e.key==="Escape"&&V!=="assistant"&&!$("dev").classList.contains("open")&&!e.target.closest?.("input,textarea,select,dialog")){show("assistant");return}
  if(e.key==="Escape"){if(busy||S==="speaking")stop();else if(S==="listening"){convo=autoHeard=false;setState("idle")}else if(document.body.classList.contains("show-all"))drawer(false);
    else if(document.body.classList.contains("typing")&&!$("q").value){$("q").blur();setTyping(false)}else if(listOpen)closeList();else if(setOpen)closeSet();else if(panelsOpen)panels(false);else{dev(false);$("bub").classList.remove("open")}}});
$("copy").onclick=async()=>{try{await navigator.clipboard.writeText(JSON.stringify(P,null,2));$("copy").textContent="Copied"}catch(e){$("copy").textContent="Copy blocked"}setTimeout(()=>$("copy").textContent="Copy settings",1500)};
$("reset").onclick=()=>{["glow","halo","spin","size","hud"].forEach(k=>P[k]=DEF[k]);sync();save()};

/* ---------- loop ---------- */
const reduce=matchMedia("(prefers-reduced-motion: reduce)");
/* without a voice, a level that rises and falls like speech: uneven syllables, in phrases with pauses */
const speechLike=u=>{const ph=Math.min(1,Math.max(0,(Math.sin(u*1.6)+.5*Math.sin(u*.61+1)+.75)*3));
  const sy=.5+.5*(.5*Math.sin(u*9.1)+.3*Math.sin(u*14.3+1)+.2*Math.sin(u*5.3+2));return ph*(.25+.75*sy)};
/* asleep: the glow breathes now and then, and the clock wanders a few pixels over many minutes (ui/sleep.js) */
const sleepPulse=createSleepPulse();let driftAt=-1e9;
let last=performance.now();const orbSm={r:0,y:0},orbCss={r:0,y:0}; // the O's drawn size and centre, easing to where the layout puts them
function frame(now){if(!pacer.draw(now,lite()&&V==="assistant"&&!reduce.matches)){requestAnimationFrame(frame);return}const raw=(now-last)/1000,dt=Math.min(raw,.05);last=now;if(V==="assistant"&&!document.hidden)speed.tick(raw);const t=reduce.matches?0:now/1000,k=1-Math.exp(-dt*3);
  const bp=reduce.matches?1:Math.max(0,Math.min(1,(now-bootT)/RING_DRAW_MS));boot=1-(1-bp)**2;
  const tg=ST[S],tc=stateColour(S);for(let i=0;i<3;i++)cur.c[i]=lerp(cur.c[i],tc[i],k);
  cur.spin=lerp(cur.spin,tg.spin,k);cur.think=lerp(cur.think,S==="thinking"?1:0,k);cur.listen=lerp(cur.listen,S==="listening"?1:0,k);
  /* the mic in the O: on from the moment Orion listens, for at least a second, and while words are arriving */
  if(S==="listening"&&prevS!=="listening")listenAt=now;prevS=S;
  const micOn=S==="listening"||now<Math.max(listenAt+MIC_MIN_MS,heardAt+MIC_AFTER_MS);cur.mic=lerp(cur.mic,micOn?1:0,1-Math.exp(-dt*(micOn?6:4)));cur.heard=Math.exp(-Math.max(0,now-heardAt)/260);
  cur.work=lerp(cur.work,S==="working"?1:S==="working_harder"?2:0,k);cur.conf=lerp(cur.conf,S==="confirm"?1:0,k);cur.err=lerp(cur.err,S==="error"?1:0,k);cur.face=lerp(cur.face,P.faceClock&&S==="idle"&&document.body.classList.contains("rested")&&!document.body.classList.contains("launching")&&!document.body.classList.contains("namegoing")?1:0,k*1.5);cur.gm=lerp(cur.gm,S==="sleeping"?.25*(1+(reduce.matches?.08:.5)*sleepPulse(now/1000)):1,k*.7);
  if(now-driftAt>2000&&orbSm.r){driftAt=now;const d=reduce.matches?{x:0,y:0}:clockDrift(now/1000,orbSm.r),fs=$("face").style;fs.setProperty("--fdx",d.x.toFixed(2)+"px");fs.setProperty("--fdy",d.y.toFixed(2)+"px")}
  dvoice.decay(dt);let aT=0;if(S==="speaking")aT=ext!=null?ext:dvoice.speaking?Math.min(1,.08+.92*dvoice.level*(.55+.45*Math.abs(Math.sin(now/1000*13)))):speechLike(now/1000);
  else if(S==="listening")aT=.25+.2*Math.sin(now/260);else if(S==="working_harder")aT=.15+.1*Math.sin(now/90);else if(S==="working"||S==="thinking")aT=.08;
  cur.amp=lerp(cur.amp,aT,1-Math.exp(-dt*12));breath=lerp(breath,S==="speaking"&&!reduce.matches?cur.amp:0,1-Math.exp(-dt*1.6));
  if(V==="controls"&&smenu.group==="look"&&smenu.inside)drawPreview(t);
  if(V==="assistant"||dfx.busy)dayFrame(now/1000);
  if(V==="assistant"){drawBg(now/1000,dt);{if(!STG.W)stageSize();const SW=STG.W,SH=STG.H,L=LAYOUTS[LAY],tR=Math.min(SW*L.r[0],SH*L.r[1],Math.min(SH*L.y,SH*(1-L.y),SW/2)/O_OUTER)*P.size,tY=SH*L.y;
    if(!orbSm.r||reduce.matches){orbSm.r=tR;orbSm.y=tY}else{const e=1-Math.exp(-dt*3000/config.timeouts.orbEaseMs);orbSm.r+=(tR-orbSm.r)*e;orbSm.y+=(tY-orbSm.y)*e}
    const ro=ringBox(SW,SH,orbSm.r,orbSm.y,tR,tY),cf=.5;if(PT.orb)orb(ro,orbSm.r,t,false,cf);else big.ctx.clearRect(0,0,big.W,big.H);{const live=WX.last&&hasPlace(P.wx)?ringWeather(conditionOf(WX.last.cond)):"",kind=WX_ASKED||live;if(kind)RW.kind=kind;RW.a+=((touches()&&panelsOpen&&kind?1:0)-RW.a)*k*.8;rwx.draw(ro,orbSm.r,cf,now/1000,RW.kind,RW.a,isLight())}if(Math.abs(orbSm.r-orbCss.r)>.5||Math.abs(orbSm.y-orbCss.y)>.5){orbCss.r=orbSm.r;orbCss.y=orbSm.y;const st=$("stage").style;st.setProperty("--orb-r",orbSm.r.toFixed(1)+"px");st.setProperty("--orb-cy",orbSm.y.toFixed(1)+"px")}if(prog)ring(ro,orbSm.r,cf,now)}drawWave(wave,P.wave,t,S==="sleeping"?0:cur.amp,isLight()?cur.c.map(v=>v*.6):cur.c)}
  if(V==="desktop"){$("mini").style.opacity=S==="idle"&&!$("bub").classList.contains("open")?P.wop:S==="sleeping"?.5:1;orb(mini,P.wsize*.5,t,true)}
  if(V==="controls"){const pa=Math.min(1,.3+.7*Math.abs(Math.sin(now/1000*6.3)*Math.sin(now/1000*2.1+1)));wvPrev.forEach(p=>drawWave(p.o,p.k,t,p.k==="off"?0:pa,metal(P.metal).idle))}
  requestAnimationFrame(frame)}
applyLayout();WIDE.addEventListener("change",applyLayout);
render();sync();show(location.hash.slice(1)||"assistant");requestAnimationFrame(frame);
if(QS.has("perftest"))setTimeout(()=>createPerfTest({flags:PT,onStep:()=>{if(big.max!==PT.ringMax){big.max=PT.ringMax;big.fit()}}}).run(),3000);
/* Start screen: when the launch will play, one click (or key) lets the browser play its sound,
 * so the letters and the chord always arrive together. */
/* With the start-up screen the music and the song play every start (unless both are off), so the click is needed only
   while the browser is holding sound back (on the hub, Edge may play it at once) */
const soundAtStart=P.startScreen?(P.startMusic||P.launch.when!=="never"):shouldPlayLaunch({when:P.launch.when,last:P.launch.last,today:dayKey()});
const held=()=>{const a=ac();return !a||a.state!=="running"};
if(soundAtStart&&(!P.startScreen||held())){
  const st=$("start");st.hidden=false;
  /* with the start-up screen, the start screen is the opening's own black, Orion unseen behind it (agreed from mock-ups);
     a click fades only the ring and words and the opening begins from that black */
  const dark=P.startScreen&&!reduce.matches;if(dark)st.classList.add("dark");
  if(matchMedia("(pointer:coarse)").matches){st.querySelector(".stx").textContent="Tap anywhere to begin";st.querySelector(".ssub").hidden=true}
  const begin=e=>{if(e.type==="keydown"){if(e.metaKey||e.ctrlKey||e.altKey)return;e.preventDefault();e.stopImmediatePropagation()}
    removeEventListener("keydown",begin,true);st.removeEventListener("pointerdown",begin);
    if(dark)st.classList.add("go");else{st.classList.add("out");setTimeout(()=>{st.hidden=true},config.timeouts.startFadeMs)}
    const a=ac();Promise.resolve(a&&a.state!=="running"?a.resume():0).catch(()=>{}).finally(()=>{startUp();if(dark)st.hidden=true /* the opening, already on top, covers it from here */})};
  st.addEventListener("pointerdown",begin);addEventListener("keydown",begin,true)}
else startUp();
}
