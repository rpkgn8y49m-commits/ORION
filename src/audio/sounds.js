/* Orion's sounds, synthesised (no files): the chimes for wake, listening, done, needs OK, error and sleep
 * in ten styles, and the quiet interface sounds. One AudioContext, shared with the launch sound.
 *
 * createSounds({ get, reduceMotion }) → { ac(), ctx, out, sfx(event, style?), uiSound(kind) }
 *   get() returns the settings (sound, vol, uiSounds); ac() starts the audio (after a click or key press). */
import { safeOut } from "./safe-out.js";
import { playbackSession } from "../platform/audio-session.js";
import { studioRoom } from "./launch-studio.js";
/* 19 Dec, the iPhone: Safari mutes web audio when the ringer switch is on silent unless the page says it plays media, as a
 * music app does; and it only lets the audio start inside a tap. "playback" here (Safari 17+, ignored elsewhere), and
 * unlockOnTap() below wakes the audio on every tap until it runs. */
playbackSession(); /* platform/audio-session.js: play-and-record only while a mic is open */
export function createSounds({get,reduceMotion=()=>false}){
let AC=null,OUT=null,REV=null,REV2=null,HALL=false,NOISE=null;
function ac(){if(!AC){try{AC=new (window.AudioContext||window.webkitAudioContext)();
  const comp=AC.createDynamicsCompressor();comp.threshold.value=-18;comp.ratio.value=4;comp.connect(safeOut(AC));OUT=AC.createGain();OUT.connect(comp);
  const len=Math.floor(AC.sampleRate*2.6),ir=AC.createBuffer(2,len,AC.sampleRate);for(let ch=0;ch<2;ch++){const d=ir.getChannelData(ch);for(let i=0;i<len;i++)d[i]=(Math.random()*2-1)*Math.pow(1-i/len,3.2)}
  const cv=AC.createConvolver();cv.buffer=ir;const pre=AC.createBiquadFilter();pre.type="highpass";pre.frequency.value=300;pre.connect(cv);cv.connect(OUT);REV=pre;
  const hall=AC.createConvolver();hall.buffer=studioRoom(AC,2.8,9,{predelay:.02});const hpre=AC.createBiquadFilter();hpre.type="highpass";hpre.frequency.value=220;hpre.connect(hall);
  const hsh=AC.createBiquadFilter();hsh.type="highshelf";hsh.frequency.value=6000;hsh.gain.value=-4;hall.connect(hsh);hsh.connect(OUT);REV2=hpre;
  NOISE=AC.createBuffer(1,AC.sampleRate,AC.sampleRate);const nd=NOISE.getChannelData(0);for(let i=0;i<nd.length;i++)nd[i]=Math.random()*2-1}catch(e){AC=null}}
  if(AC&&AC.state!=="running"&&AC.state!=="closed")AC.resume().catch(()=>{});return AC}
/* iOS: a tap is the only moment the audio may start, and a short silent sound played in it keeps it started */
function unlockOnTap(){const go=()=>{const a=ac();if(!a)return;if(a.state==="running"){removeEventListener("touchend",go,true);removeEventListener("pointerdown",go,true);removeEventListener("click",go,true);return}
  try{const b=a.createBuffer(1,1,a.sampleRate),s=a.createBufferSource();s.buffer=b;s.connect(a.destination);s.start(0)}catch(e){}};
  addEventListener("touchend",go,true);addEventListener("pointerdown",go,true);addEventListener("click",go,true)}
unlockOnTap();
function bus(t0,dur,v,att,pan,rev){const P=get(),a=AC,g=a.createGain();g.gain.setValueAtTime(0,t0);g.gain.linearRampToValueAtTime(Math.max(.0002,v*P.vol),t0+att);g.gain.exponentialRampToValueAtTime(.0001,t0+dur);
  let n=g;if(a.createStereoPanner){const p=a.createStereoPanner();p.pan.value=pan||0;g.connect(p);n=p}n.connect(OUT);if(rev){const s=a.createGain();s.gain.value=rev;n.connect(s);s.connect(HALL&&REV2?REV2:REV)}return g}
function osc(type,f,t0,dur,dest,det){const o=AC.createOscillator();o.type=type;o.frequency.value=f;if(det)o.detune.value=det;o.connect(dest);o.start(t0);o.stop(t0+dur+.1);return o}
/* 20 Dec: on the iPhone the chimes sounded harsh and stuttered (high bell partials, long tails and two reverbs on a small
   speaker and a busy phone). There each chime is a soft, short pure tone, an octave lower, with no reverb: gentle, cheap to
   play, and over before the mic opens (app-legacy waits for it). Sinister keeps its own sound. */
const PHONE=/iP(hone|ad|od)/.test(navigator.userAgent)||(navigator.platform==="MacIntel"&&navigator.maxTouchPoints>1);
const VO={
  soft(f,t,o){const g=AC.createGain();g.gain.setValueAtTime(0,t);g.gain.linearRampToValueAtTime(Math.max(.0002,o.v*get().vol),t+.018);g.gain.setTargetAtTime(0,t+.05,o.dur/4);g.connect(OUT);osc("sine",f,t,o.dur,g)},
  bell(f,t,o){[[1,1,1],[2,.45,.7],[2.76,.32,.5],[4.07,.14,.35],[5.4,.08,.25]].forEach(([m,a,d])=>osc("sine",f*m,t,o.dur*d,bus(t,o.dur*d,o.v*a,.004,o.pan,o.rev)))},
  pluck(f,t,o){osc(o.wave||"triangle",f,t,o.dur,bus(t,o.dur,o.v,.003,o.pan,o.rev));osc("sine",f*2,t,o.dur*.3,bus(t,o.dur*.3,o.v*.25,.003,-(o.pan||0),o.rev))},
  fm(f,t,o){const g=bus(t,o.dur,o.v,.003,o.pan,o.rev),c=osc("sine",f,t,o.dur,g),m=AC.createOscillator(),mg=AC.createGain();m.frequency.value=f*3.5;mg.gain.setValueAtTime(f*2.4,t);mg.gain.exponentialRampToValueAtTime(1,t+o.dur);m.connect(mg);mg.connect(c.frequency);m.start(t);m.stop(t+o.dur)},
  pad(f,t,o){const g=bus(t,o.dur,o.v,.35,o.pan,o.rev),l=AC.createBiquadFilter();l.type="lowpass";l.frequency.setValueAtTime(500,t);l.frequency.linearRampToValueAtTime(1600,t+o.dur*.5);l.Q.value=.7;l.connect(g);[-9,0,8].forEach(d=>osc("sawtooth",f,t,o.dur,l,d))},
  kalimba(f,t,o){osc("sine",f,t,o.dur,bus(t,o.dur,o.v,.002,o.pan,o.rev));osc("sine",f*5.4,t,.12,bus(t,.12,o.v*.2,.001,o.pan,o.rev));const n=AC.createBufferSource(),bp=AC.createBiquadFilter();n.buffer=NOISE;bp.type="bandpass";bp.frequency.value=f*2;bp.Q.value=4;n.connect(bp);bp.connect(bus(t,.05,o.v*.5,.001,o.pan,0));n.start(t);n.stop(t+.06)},
  marimba(f,t,o){osc("sine",f,t,o.dur,bus(t,o.dur,o.v,.002,o.pan,o.rev));osc("sine",f*4,t,o.dur*.18,bus(t,o.dur*.18,o.v*.35,.001,o.pan,o.rev));osc("sine",f*10,t,.03,bus(t,.03,o.v*.1,.001,o.pan,0))},
  air(f,t,o){const n=AC.createBufferSource(),bp=AC.createBiquadFilter();n.buffer=NOISE;n.loop=true;bp.type="bandpass";bp.frequency.value=f;bp.Q.value=18;n.connect(bp);bp.connect(bus(t,o.dur,o.v*3,o.dur*.35,o.pan,o.rev));n.start(t);n.stop(t+o.dur+.1);osc("sine",f,t,o.dur,bus(t,o.dur,o.v*.35,o.dur*.3,-(o.pan||0),o.rev))},
  analog(f,t,o){const g=bus(t,o.dur,o.v,.004,o.pan,o.rev),l=AC.createBiquadFilter();l.type="lowpass";l.Q.value=6;l.frequency.setValueAtTime(5000,t);l.frequency.exponentialRampToValueAtTime(400,t+o.dur*.6);l.connect(g);osc("sawtooth",f,t,o.dur,l,-6);osc("sawtooth",f,t,o.dur,l,7)},
  /* Sinister: a low, detuned, closing-down growl with a sub an octave under and a cold inharmonic glint on top. */
  dread(f,t,o){const g=bus(t,o.dur,o.v,.02,o.pan,o.rev),l=AC.createBiquadFilter();l.type="lowpass";l.Q.value=5;l.frequency.setValueAtTime(1400,t);l.frequency.exponentialRampToValueAtTime(180,t+o.dur*.8);l.connect(g);
    [-12,11].forEach(d=>{const s=osc("sawtooth",f,t,o.dur,l,d);s.frequency.setValueAtTime(f,t);s.frequency.exponentialRampToValueAtTime(f*.97,t+o.dur)});
    osc("sine",f/2,t,o.dur,bus(t,o.dur,o.v*.9,.03,0,0));
    const gl=bus(t,o.dur*.5,o.v*.12,.003,-(o.pan||0),o.rev*1.4),c=osc("sine",f*7.13,t,o.dur*.5,gl),m=AC.createOscillator(),mg=AC.createGain();m.frequency.value=f*2.31;mg.gain.value=f*3;m.connect(mg);mg.connect(c.frequency);m.start(t);m.stop(t+o.dur*.5+.1)},
  /* Sinister's "done": one short, cold, slightly sour bip (two tones a quarter-tone apart through a closing filter). */
  dbip(f,t,o){const g=bus(t,o.dur,o.v,.002,o.pan,o.rev),l=AC.createBiquadFilter();l.type="lowpass";l.Q.value=3;l.frequency.setValueAtTime(3200,t);l.frequency.exponentialRampToValueAtTime(600,t+o.dur);l.connect(g);
    osc("square",f,t,o.dur,l);osc("square",f,t,o.dur,l,48)},
  /* Studio styles (16 Dec; each played through the better room, HALL). Singing bowl: inharmonic partials in close pairs
     that beat slowly as they fade, after a soft felt mallet. */
  bowl(f,t,o){[[1,1,1],[2.71,.42,.7],[5.15,.2,.45],[8.4,.08,.3]].forEach(([m,a,d],k)=>[-.6-k*.3,.6+k*.3].forEach((hz,j)=>osc("sine",f*m+hz,t,o.dur*d,bus(t,o.dur*d,o.v*a*.5,.012,(o.pan||0)+(j?.25:-.25),o.rev))));
    const n=AC.createBufferSource(),lp=AC.createBiquadFilter();n.buffer=NOISE;lp.type="lowpass";lp.frequency.value=f*1.5;n.connect(lp);lp.connect(bus(t,.04,o.v*.6,.001,o.pan,0));n.start(t);n.stop(t+.05)},
  /* Celesta: a clear struck bar, a bright partial that dies at once and a tiny hammer */
  celesta(f,t,o){osc("sine",f,t,o.dur,bus(t,o.dur,o.v,.002,o.pan,o.rev));osc("sine",f*2,t,o.dur*.4,bus(t,o.dur*.4,o.v*.18,.002,o.pan,o.rev));osc("sine",f*4.02,t,.18,bus(t,.18,o.v*.22,.001,o.pan,o.rev));
    const n=AC.createBufferSource(),bp=AC.createBiquadFilter();n.buffer=NOISE;bp.type="bandpass";bp.frequency.value=f*3;bp.Q.value=2;n.connect(bp);bp.connect(bus(t,.02,o.v*.25,.0005,o.pan,0));n.start(t);n.stop(t+.03)},
  /* Felt piano: soft hammers through felt, the tone closing down as it rings, a low thump */
  felt(f,t,o){const g=bus(t,o.dur,o.v,.008,o.pan,o.rev),l=AC.createBiquadFilter();l.type="lowpass";l.Q.value=.4;l.frequency.setValueAtTime(Math.min(5000,f*5),t);l.frequency.exponentialRampToValueAtTime(Math.max(300,f*1.2),t+o.dur*.7);l.connect(g);
    osc("triangle",f,t,o.dur,l,-3);osc("sine",f,t,o.dur,l,3);osc("sine",f*2,t,o.dur*.5,l);osc("sine",f*3,t,o.dur*.25,bus(t,o.dur*.25,o.v*.08,.006,o.pan,o.rev));
    const th=osc("sine",f/2,t,.09,bus(t,.09,o.v*.35,.002,o.pan,0));th.frequency.setValueAtTime(f*.6,t);th.frequency.exponentialRampToValueAtTime(f/2,t+.05)},
  /* Glass harmonica: rubbed glass, a slow-ish swell and a gentle tremble */
  gharm(f,t,o){const g=bus(t,o.dur,o.v,.07,o.pan,o.rev),tr=AC.createGain();tr.gain.value=.85;const l=AC.createOscillator(),ld=AC.createGain();l.frequency.value=5.2;ld.gain.value=.15;l.connect(ld);ld.connect(tr.gain);l.start(t);l.stop(t+o.dur+.1);tr.connect(g);
    osc("sine",f,t,o.dur,tr);osc("sine",f*2.005,t,o.dur*.7,bus(t,o.dur*.7,o.v*.12,.08,-(o.pan||0),o.rev));osc("sine",f*3,t,o.dur*.4,bus(t,o.dur*.4,o.v*.04,.08,o.pan,o.rev))},
  blip(f,t,o){const g=bus(t,o.dur,o.v,.002,o.pan,o.rev),s=osc("sine",f,t,o.dur,g);s.frequency.setValueAtTime(f*1.02,t);s.frequency.exponentialRampToValueAtTime(f,t+.04)}
};
/* Interface sounds: a soft settle as the ring locks into a new state, a faint rising air while Orion starts
 * thinking, a tiny tick as a briefing card comes forward. Quiet under the chimes; Settings → Sounds turns them off. */
function uiSound(kind){const P=get();if(!P.uiSounds||P.sound==="off"||reduceMotion())return;const a=AC;if(!a||a.state!=="running")return;const t0=a.currentTime+.02;
  const thock=(at,f,v)=>{const g=bus(at,.32,v,.004,0,.12),o=osc("sine",f,at,.32,g);o.frequency.setValueAtTime(f*1.6,at);o.frequency.exponentialRampToValueAtTime(f,at+.07)};
  const air=(at,f0,f1,dur,v)=>{const n=a.createBufferSource(),bp=a.createBiquadFilter();n.buffer=NOISE;n.loop=true;bp.type="bandpass";bp.Q.value=4;bp.frequency.setValueAtTime(f0,at);bp.frequency.exponentialRampToValueAtTime(f1,at+dur);
    n.connect(bp);bp.connect(bus(at,dur,v,dur*.45,0,.3));n.start(at);n.stop(at+dur+.05)};
  if(kind==="thinking"){air(t0,500,2400,.55,.05);thock(t0+.18,92,.16)}
  else if(kind==="speaking"||kind==="confirm"){thock(t0+.16,110,.14)}
  else if(kind==="listening"){thock(t0+.1,130,.08)}
  else if(kind==="card"){const g=bus(t0,.06,.035,.001,0,.1);osc("sine",2600,t0,.06,g)}}
function sfx(ev,set){const P=get(),k=set||P.sound,Z=SOUNDS[k];if(!Z||k==="off"||!EV[ev])return;const a=ac();if(!a||a.state!=="running")return;HALL=!!Z.hall;
  /* iPhone (22 Dec, the user: every style sounded the same there): each style keeps its own instrument, but phone-safe:
     an octave lower if it sits high, no room or reverb, short tails, at most three notes, a touch quieter (the long
     tails, reverbs and high partials were what sounded harsh and stuttered on the phone's speaker) */
  if(PHONE&&k!=="sinister"){const t=a.currentTime+.02,notes=(Z.ev?.[ev]||EV[ev]).slice(0,3),soft=ev==="error"||ev==="sleep",alt=Z.alt?.[ev]||{};
    let base=alt.base||Z.base;while(base>600)base/=2;HALL=false;
    notes.forEach((s,i)=>VO[alt.v||Z.v](base*2**(s/12),t+i*Math.min(Z.gap,.12),{dur:Math.min(alt.dur||Z.dur,.7),v:(alt.vol||Z.vol)*(soft?.65:.8),rev:0,pan:0,wave:Z.wave}));return}
  const t=a.currentTime+.03,notes=(Z.ev?.[ev]||EV[ev]).slice(0,Z.max||9),soft=ev==="error"||ev==="sleep";
  const alt=Z.alt?.[ev]||{};
  notes.forEach((s,i)=>{const f=(alt.base||Z.base)*2**(s/12),pan=Z.spread?(i/Math.max(1,notes.length-1)-.5)*2*Z.spread:0,o={dur:alt.dur||Z.dur,v:(alt.vol||Z.vol)*(soft?.8:1),rev:alt.rev??Z.rev,pan,wave:Z.wave};
    VO[alt.v||Z.v](f,t+i*Z.gap,o);if(Z.sparkle&&!soft)VO.pluck(f*4,t+i*Z.gap+.02,{dur:.3,v:Z.vol*.3,rev:Z.rev,pan:-pan,wave:"sine"})});HALL=false}
return {ac,sfx,uiSound,get ctx(){return AC},get out(){return OUT}};
}
export const EV={wake:[0,4,7,11,14],listen:[12,19],done:[7,12,16],confirm:[0,5,9],error:[6,1],sleep:[14,11,7,4,0]};
export const SOUNDS={
  chimes:{n:"Soft chimes",d:"Bell tones with a long soft tail",v:"bell",base:784,gap:.12,dur:1.8,vol:.11,rev:.35},
  /* 22 Dec (the user: the chimes sounded scratchy at the end on the TV): low, round, pure tones with a short clean fade, no
     bright partials and no room, so a small speaker has nothing harsh to struggle with */
  deep:{n:"Deep and soft",d:"Low, round tones with no bright edge or echo",v:"soft",base:262,gap:.13,dur:.9,vol:.13,rev:0},
  /* studio styles (16 Dec): fuller instruments in a better room (hall) */
  bowl:{n:"Singing bowl",d:"Warm metal bowls that shimmer as they fade",v:"bowl",base:330,gap:.16,dur:3,vol:.09,rev:.3,hall:1,spread:.3},
  celesta:{n:"Celesta",d:"Clear little struck bells, bright and sweet",v:"celesta",base:1046,gap:.085,dur:1.3,vol:.1,rev:.32,hall:1,spread:.35},
  felt:{n:"Felt piano",d:"Soft, close piano notes, intimate and warm",v:"felt",base:523,gap:.1,dur:1.6,vol:.085,rev:.3,hall:1,spread:.25},
  gharm:{n:"Glass harmonica",d:"Rubbed glass, pure and gently trembling",v:"gharm",base:880,gap:.12,dur:1.5,vol:.09,rev:.42,hall:1,spread:.3},
  spangly:{n:"Spangly chords",d:"Fast sparkling arpeggio, wide and bright",v:"pluck",base:659,gap:.045,dur:1.1,vol:.08,rev:.5,spread:.7,sparkle:1},
  glass:{n:"Glass",d:"Crystal bell, clear and high",v:"fm",base:1046,gap:.1,dur:1.1,vol:.07,rev:.45},
  starlight:{n:"Starlight",d:"Airy shimmer that rises like a breath",v:"air",base:1318,gap:.09,dur:1.6,vol:.06,rev:.7,spread:.5},
  musicbox:{n:"Music box",d:"Tiny high plucks, delicate and sweet",v:"pluck",wave:"sine",base:1568,gap:.09,dur:.9,vol:.08,rev:.3},
  kalimba:{n:"Kalimba",d:"Warm thumb-piano plucks",v:"kalimba",base:523,gap:.1,dur:.9,vol:.12,rev:.25},
  marimba:{n:"Marimba",d:"Soft wooden mallets",v:"marimba",base:392,gap:.08,dur:.7,vol:.14,rev:.2},
  pad:{n:"Warm pad",d:"A slow swelling chord, the calmest",v:"pad",base:262,gap:0,dur:2.2,vol:.035,rev:.5},
  retro:{n:"Retro synth",d:"80s analogue pluck with a filter sweep",v:"analog",base:330,gap:.07,dur:.6,vol:.05,rev:.3,spread:.4},
  /* every Sinister sound is one note (the user's rule for Compromised): short sour bips, a single low growl for error and sleep */
  sinister:{n:"Sinister",d:"Low, cold and ominous: the Compromised theme's own",v:"dread",base:98,gap:.16,dur:.7,vol:.07,rev:.2,
    ev:{wake:[0],listen:[0],done:[0],confirm:[0],error:[0],sleep:[0]},
    alt:{wake:{v:"dbip",base:932,dur:.11,vol:.05,rev:.04},listen:{v:"dbip",base:1046,dur:.08,vol:.045,rev:.04},done:{v:"dbip",base:784,dur:.11,vol:.05,rev:.04},
      confirm:{v:"dbip",base:698,dur:.16,vol:.05,rev:.04}}},
  minimal:{n:"Minimal",d:"Tiny soft blips, barely there",v:"blip",base:1318,gap:.07,dur:.09,vol:.06,rev:.1,max:2},
  off:{n:"Off",d:"No sounds"}
};
