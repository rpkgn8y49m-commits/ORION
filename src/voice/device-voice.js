/* The computer's own voices (speech synthesis): the list in Settings → Voice, and speaking an answer in
 * sentences while reporting each word as it starts, so the caption can follow.
 *
 * createDeviceVoice({ select, get, esc, onFirstPress }) → { available, say(text, onWord, onEnd) → bool,
 *   cancel(), speaking, level, pulse(), decay(dt) }
 *   level rises to 1 on each word and falls away: the O and the backdrop move with it. */
export function createDeviceVoice({select,get,esc,onFirstPress=()=>{}}){
const SY=window.speechSynthesis||null;let voices=[],vAmp=0;const P=()=>get();
function loadVoices(){if(!SY)return;const all=SY.getVoices();voices=all.filter(v=>/^en/i.test(v.lang));if(!voices.length)voices=all;
  voices.sort((a,b)=>(b.localService-a.localService)||a.name.localeCompare(b.name));const sel=select;
  sel.innerHTML=voices.length?voices.map(v=>`<option value="${esc(v.name)}">${esc(v.name)} (${esc(v.lang)})</option>`).join(""):`<option value="">No voices found</option>`;
  if(P().voice&&voices.some(v=>v.name===P().voice))sel.value=P().voice;else{const pref=voices.find(v=>/premium|enhanced|natural|neural|siri|samantha|daniel|google uk|aria|jenny|sonia/i.test(v.name));if(pref)sel.value=pref.name}}
if(SY){loadVoices();SY.onvoiceschanged=loadVoices}
addEventListener("pointerdown",()=>{onFirstPress();try{if(SY)SY.speak(new SpeechSynthesisUtterance(""))}catch(e){}},{once:true});
const TV={calm:[.95,1],bright:[1.06,1.12],precise:[1.05,.96]};
function sayDevice(text,onWord,onEnd){if(!SY)return false;SY.cancel();const parts=text.match(/[^.!?]+[.!?]*\s*/g)||[text];let off=0,left=parts.length;
  const p=P(),v=voices.find(x=>x.name===select.value),tv=TV[p.tone]||TV.calm;
  parts.forEach(pt=>{const u=new SpeechSynthesisUtterance(pt.trim()),base=off;let fin=false;if(v)u.voice=v;u.rate=tv[0]*p.rate;u.pitch=tv[1]*p.pitch;u.volume=Math.min(1,.4+p.vol);
    u.onboundary=e=>{vAmp=1;onWord(base+(e.charIndex||0))};u.onstart=()=>{vAmp=1;onWord(base)};u.onend=u.onerror=()=>{if(fin)return;fin=true;if(--left===0)onEnd()};SY.speak(u);off+=pt.length});return true}
return {available:!!SY,say:sayDevice,cancel(){if(SY)SY.cancel()},get speaking(){return !!(SY&&SY.speaking)},
  get level(){return vAmp},pulse(){vAmp=1},decay(dt){vAmp*=Math.exp(-dt*4.5)}};
}
