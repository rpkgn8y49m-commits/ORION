/* Settings → Voice: your voice first, then the computer's few best voices (voice/device-voice.js), and the line that
 * says which brain is answering. Tap one to choose it.
 *
 * createVoiceChoices({ $, esc, config, settings, dvoice, ownVoice, save }) → { list(), now(), choose(id), render() }.
 * settings() gives the live settings; ownVoice() says whether Orion speaks in your own voice now. */
import { curateVoices, shortName } from "../voice/device-voice.js";
export function createVoiceChoices({$,esc,config,settings,dvoice,ownVoice,save}){
const hasOwn=()=>config.voice.backend==="cloud";
function voiceChoices(){const out=hasOwn()?[{id:"own",name:"Your voice",desc:config.voice.private?"Made on this computer. Works on Local too":"Made with ElevenLabs. Never used on Local"}]:[];
  const vs=curateVoices(dvoice.voices||[]);const cur=settings().voice&&(dvoice.voices||[]).find(v=>v.name===settings().voice);if(cur&&!vs.includes(cur))vs.push(cur);
  vs.forEach(v=>out.push({id:v.name,name:shortName(v.name),desc:(/^en[-_]GB/i.test(v.lang)?"British":/^en[-_]US/i.test(v.lang)?"American":v.lang)+(v.localService?", on this computer":", online: the text goes to the voice's maker")}));return out}
const voiceNow=()=>ownVoice()?"own":(settings().voice||$("voice").value);
function chooseVoice(id){if(id==="own")settings().ownVoice=true;else{settings().ownVoice=false;settings().voice=id;$("voice").value=id}save();renderVoices()}
function renderVoices(){const now=voiceNow();$("vopts").innerHTML=voiceChoices().map(c=>`<button class="op${c.id===now?" on":""}" role="radio" aria-checked="${c.id===now}" data-vo="${esc(c.id)}"><div>${esc(c.name)}</div><small>${esc(c.desc)}</small></button>`).join("")||'<small class="none">No voices on this computer</small>';
  const m=config.ai.models,lm=settings().localModel||m.local,cm=settings().cloudModel||m.cloud,cl=config.ai.backend==="cloud",lo=!!config.ai.hasLocal,b=!cl&&!lo?"preview":settings().brain==="local"||!cl?"local":settings().brain==="hybrid"&&lo?"hybrid":"cloud";
  $("answering").textContent=b==="preview"?"Preview: sample answers (no AI connected yet)":b==="local"?`Local brain: ${lm}, on this machine`:b==="hybrid"?`${lm} on this machine, then ${modelName(cm)} when needed (Hybrid brain)`:modelName(cm)+(settings().brain==="hybrid"?" (Hybrid brain)":" (Cloud brain)")}
const modelName=id=>{const r=String(id).match(/^claude-([a-z]+)-(\d+)(?:-(\d+))?/);return r?`Claude ${r[1][0].toUpperCase()+r[1].slice(1)} ${r[2]}${r[3]?"."+r[3]:""}`:id};
return {list:voiceChoices,now:voiceNow,choose:chooseVoice,render:renderVoices}}
