/* The computer's own voices (speech synthesis): the list in Settings → Voice, and speaking an answer in
 * sentences while reporting each word as it starts, so the caption can follow.
 *
 * createDeviceVoice({ select, get, esc, onFirstPress }) → { available, say(text, onWord, onEnd) → bool,
 *   cancel(), speaking, level, pulse(), decay(dt) }
 *   level rises to 1 on each word and falls away: the O and the backdrop move with it. */
/* The few best of the computer's voices for Settings → Voice (not the long list): English, British first,
 * the natural-sounding ones first, one per name. voices: [{ name, lang, localService }] → up to max of them. */
const GOOD=/premium|enhanced|natural|neural|siri/i,KNOWN=/daniel|serena|kate|oliver|sonia|ryan|libby|maisie|thomas|arthur|martha|samantha|aria|jenny|guy|google uk/i;
import { voiceGain } from "../tools/control.js"; // the browser voice tops out at 6 of 10
export function curateVoices(voices,max=4){const seen=new Set(),out=[];
  const score=v=>(/^en[-_]GB/i.test(v.lang)?4:/^en/i.test(v.lang)?1:-9)+(GOOD.test(v.name)?5:0)+(KNOWN.test(v.name)?2:0)+(v.localService?1:0);
  for(const v of [...voices].filter(v=>/^en/i.test(v.lang)).sort((a,b)=>score(b)-score(a)||a.name.localeCompare(b.name))){
    const first=shortName(v.name).toLowerCase();if(seen.has(first))continue;seen.add(first);out.push(v);if(out.length>=max)break}
  return out}
/* "Microsoft Sonia Online (Natural) - English (United Kingdom)" → "Sonia"; "Daniel (Enhanced)" → "Daniel" */
export function shortName(name){const n=String(name).replace(/^(microsoft|google|apple)\s+/i,"").replace(/\s*[-(].*$/,"").replace(/\s+(online|desktop)\b.*$/i,"").trim();return n||String(name)}
export function createDeviceVoice({select,get,esc,onFirstPress=()=>{},onVoices=()=>{}}){
const SY=window.speechSynthesis||null;let voices=[],vAmp=0;const P=()=>get();
function loadVoices(){if(!SY)return;const all=SY.getVoices();voices=all.filter(v=>/^en/i.test(v.lang));if(!voices.length)voices=all;
  voices.sort((a,b)=>(b.localService-a.localService)||a.name.localeCompare(b.name));const sel=select;
  sel.innerHTML=voices.length?voices.map(v=>`<option value="${esc(v.name)}">${esc(v.name)} (${esc(v.lang)})</option>`).join(""):`<option value="">No voices found</option>`;
  if(P().voice&&voices.some(v=>v.name===P().voice))sel.value=P().voice;else{const pref=voices.find(v=>/premium|enhanced|natural|neural|siri|samantha|daniel|google uk|aria|jenny|sonia/i.test(v.name));if(pref)sel.value=pref.name}}
if(SY){loadVoices();SY.onvoiceschanged=()=>{loadVoices();onVoices()}}
addEventListener("pointerdown",()=>{onFirstPress();try{if(SY)SY.speak(new SpeechSynthesisUtterance(""))}catch(e){}},{once:true});
const TV={calm:[.95,1],bright:[1.06,1.12],precise:[1.05,.96],professor:[.92,.94]};
function sayDevice(text,onWord,onEnd){if(!SY)return false;SY.cancel();const parts=text.match(/[^.!?]+[.!?]*\s*/g)||[text];let off=0,left=parts.length;
  const p=P(),v=voices.find(x=>x.name===select.value),tv=TV[p.tone]||TV.calm;
  parts.forEach(pt=>{const u=new SpeechSynthesisUtterance(pt.trim()),base=off;let fin=false;if(v)u.voice=v;u.rate=tv[0]*p.rate;u.pitch=tv[1]*p.pitch;u.volume=Math.min(1,voiceGain(p.vol));
    u.onboundary=e=>{vAmp=1;onWord(base+(e.charIndex||0))};u.onstart=()=>{vAmp=1;onWord(base)};u.onend=u.onerror=()=>{if(fin)return;fin=true;if(--left===0)onEnd()};SY.speak(u);off+=pt.length});return true}
return {available:!!SY,say:sayDevice,get voices(){return voices},cancel(){if(SY)SY.cancel()},get speaking(){return !!(SY&&SY.speaking)},
  get level(){return vAmp},pulse(){vAmp=1},decay(dt){vAmp*=Math.exp(-dt*4.5)}};
}
