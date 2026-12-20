/* The computer's own voices (speech synthesis): the list in Settings → Voice, and speaking an answer in
 * sentences while reporting each word as it starts, so the caption can follow.
 *
 * createDeviceVoice({ select, get, esc, onFirstPress }) → { available, say(text | liveText, onWord, onEnd, { transform, onStart, as }) → bool,
 *   as: { voice, pick(voices), pitch, rate } speaks in another voice (the Compromised theme's: core/rogue.js), whatever is chosen,
 *   cancel(), speaking, level, pulse(), decay(dt) }
 *   level rises to 1 on each word and falls away: the O and the backdrop move with it. */
/* The few best of the computer's voices for Settings → Voice (not the long list): English, British first, the
 * natural-sounding ones first, one per name, and as varied as possible (16 Dec: Libby, Maisie and Sonia sounded alike to
 * the user): the best woman's and man's voice in each accent before a second of either.
 * voices: [{ name, lang, localService }] → up to max of them. */
const GOOD=/premium|enhanced|natural|neural|siri/i,KNOWN=/daniel|serena|kate|oliver|sonia|ryan|libby|maisie|thomas|arthur|martha|samantha|aria|jenny|guy|google uk|ava|andrew|emma|brian/i;
const MALE=/\b(ryan|thomas|oliver|daniel|arthur|guy|andrew|brian|christopher|eric|roger|steffan|william|connor|george|alfie|elliot|ethan|noah|liam|mitchell|prabhat|james|david|mark|fred|alex|tom|reed|rocko|grandpa|eddy)\b/i;
export const voiceSex=v=>MALE.test(shortName(v.name))?"m":"f";
import { voiceGain } from "../tools/control.js"; // the browser voice tops out at 6 of 10
import { asLive, readyPiece } from "../core/live-text.js";
/* Apple's joke and retro voices (19 Dec: "Grandma" was among the iPhone's best four): kept in the full list, never curated */
const NOVELTY=/^(grandma|grandpa|eddy|flo|reed|rocko|sandy|shelley|albert|bad news|bahh|bells|boing|bubbles|cellos|good news|jester|organ|superstar|trinoids|whisper|wobble|zarvox|fred|junior|kathy|ralph|princess|deranged|hysterical|pipe organ)\b/i;
export function curateVoices(voices,max=4){const seen=new Set(),sorted=[];voices=[...voices].filter(v=>!NOVELTY.test(shortName(v.name)));
  const score=v=>(/^en[-_]GB/i.test(v.lang)?4:/^en/i.test(v.lang)?1:-9)+(GOOD.test(v.name)?5:0)+(/multilingual/i.test(v.name)?1:0)+(KNOWN.test(v.name)?2:0)+(/sonia|ryan/i.test(v.name)?1:0)+(v.localService?1:0);
  for(const v of [...voices].filter(v=>/^en/i.test(v.lang)).sort((a,b)=>score(b)-score(a)||a.name.localeCompare(b.name))){
    const first=shortName(v.name).toLowerCase();if(seen.has(first))continue;seen.add(first);sorted.push(v)}
  const out=[],kinds=new Map(),key=v=>voiceSex(v)+(/^en[-_]GB/i.test(v.lang)?"gb":"other");
  for(let round=1;out.length<max&&round<=max;round++) // round 1: one per kind (woman / man, British / other), then a second, ...
    for(const v of sorted){if(out.length>=max)break;if(out.includes(v)||(kinds.get(key(v))||0)>=round)continue;
      if(round===1&&!/^en[-_]GB/i.test(v.lang)&&sorted.filter(x=>/^en[-_]GB/i.test(x.lang)).length>=max)continue; // enough British voices: keep them
      out.push(v);kinds.set(key(v),(kinds.get(key(v))||0)+1)}
  return out.sort((a,b)=>score(b)-score(a)||(voiceSex(a)===voiceSex(b)?0:voiceSex(a)==="f"?-1:1))}
/* "Microsoft Sonia Online (Natural) - English (United Kingdom)" → "Sonia"; "Daniel (Enhanced)" → "Daniel" */
export function shortName(name){const n=String(name).replace(/^(microsoft|google|apple)\s+/i,"").replace(/\s*[-(].*$/,"").replace(/\s+(online|desktop)\b.*$/i,"").trim();return n||String(name)}
export function createDeviceVoice({select,get,esc,onFirstPress=()=>{},onVoices=()=>{}}){
const SY=window.speechSynthesis||null;let voices=[],vAmp=0;const P=()=>get();
function loadVoices(){if(!SY)return;const all=SY.getVoices();voices=all.filter(v=>/^en/i.test(v.lang));if(!voices.length)voices=all;
  voices.sort((a,b)=>(b.localService-a.localService)||a.name.localeCompare(b.name));const sel=select;
  sel.innerHTML=voices.length?voices.map(v=>`<option value="${esc(v.name)}">${esc(v.name)} (${esc(v.lang)})</option>`).join(""):`<option value="">No voices found</option>`;
  if(P().voice&&voices.some(v=>v.name===P().voice))sel.value=P().voice;else{const pref=voices.find(v=>/premium|enhanced|natural|neural|siri|samantha|daniel|google uk|aria|jenny|sonia/i.test(v.name));if(pref)sel.value=pref.name}}
if(SY){loadVoices();SY.onvoiceschanged=()=>{loadVoices();onVoices()}}
/* the computer's voice may only start after a tap. 20 Dec: on the iPhone the Compromised announcer ("Error. System compromised.")
   stayed silent: Safari counts a touchend or a click as the tap, not a pointerdown, and wants a real (silent) utterance */
let unlocked=false;const unlock=()=>{if(unlocked)return;unlocked=true;onFirstPress();try{if(SY){const u=new SpeechSynthesisUtterance(" ");u.volume=0;SY.speak(u)}}catch(e){}};
["pointerdown","touchend","click","keydown"].forEach(ev=>addEventListener(ev,unlock,{once:true,capture:true}));
const TV={calm:[.95,1],bright:[1.06,1.12],precise:[1.05,.96],professor:[.92,.94]};
/* src: the answer, or a live text still arriving (core/live-text.js): each sentence is spoken as soon as it is whole.
   transform(sentence) → { text, back(i) }: what the voice says (voice/spoken.js); onWord gets places in src. */
let run=0;
function sayDevice(src,onWord,onEnd,{transform=null,onStart=()=>{},as=null}={}){if(!SY)return false;
  /* 19 Dec: Safari cancels what is spoken straight after cancel(), so the computer's voice taking over said a second and
     stopped. It now cancels only when something is being said, and starts a moment later. */
  const busy=SY.speaking||SY.pending;if(busy)SY.cancel();const me=++run,live=asLive(src),max=400;
  const p=P(),all=SY.getVoices(),v=as?(as.pick?.(all)||null):voices.find(x=>x.name===select.value),tv=as?[as.rate/p.rate,as.pitch/p.pitch]:TV[p.tone]||TV.calm;let left=0,pos=0,started=false,over=false;
  const finish=()=>{if(!over&&me===run&&live.ended&&left===0&&!live.text.slice(pos).trim()){over=true;onEnd()}};
  const queue=pc=>{const t=transform?transform(pc.text):{text:pc.text,back:i=>i},base=pc.start;let fin=false;left++;
    const u=new SpeechSynthesisUtterance(t.text.trim());if(v){u.voice=v;u.lang=v.lang}u.rate=tv[0]*p.rate;u.pitch=tv[1]*p.pitch;u.volume=Math.min(1,voiceGain(p.vol));
    const lead=t.text.length-t.text.trimStart().length;
    u.onboundary=e=>{vAmp=1;onWord(base+t.back(lead+(e.charIndex||0)))};u.onstart=()=>{vAmp=1;if(!started){started=true;onStart()}onWord(base)};
    u.onend=u.onerror=()=>{if(fin)return;fin=true;left--;finish()};SY.speak(u)};
  (async()=>{if(busy)await new Promise(r=>setTimeout(r,120));for(;;){if(me!==run)return;const pc=readyPiece(live.text,pos,{ended:live.ended,max,first:true});
    if(pc){pos+=pc.text.length;if(pc.text.trim())queue(pc);continue}
    if(live.ended){finish();return}await live.changed()}})();
  return true}
return {available:!!SY,say:sayDevice,get voices(){return voices},cancel(){run++;if(SY)SY.cancel()},get speaking(){return !!(SY&&SY.speaking)},get all(){return SY?SY.getVoices():[]},
  get level(){return vAmp},pulse(){vAmp=1},decay(dt){vAmp*=Math.exp(-dt*4.5)}};
}
