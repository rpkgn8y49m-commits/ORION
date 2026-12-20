/* Compromised: the fun last theme (moved out of app-legacy.js, 17 Dec; nothing changed). Agreed from the mock-up 10 Dec;
 * ui/takeover.js plays it, ui/rogue-orb.js draws it, audio/rogue-sounds.js sounds it, core/rogue.js has its words.
 * "Orion compromised" (or picking the theme) plays the takeover; "Orion backup restore" (or picking another theme) brings
 * Orion back, to the theme it had before. While compromised Orion speaks in a clipped, faintly ominous tone, and still does
 * everything as usual.
 * createCompromised(deps) → { takeover, name(), command(r), sync(), step(), wink(), tick(), night(), talked() }
 * deps: $, settings() → P, save(), sync(), sounds, reduce (a media query), core, corrupt(text) (said in the corrupted voice
 *       even once restored), rogueOn(), closeSet(), show(view),
 *       view() → { S, V, busy, setOpen, cardsOpen } */
import { createTakeover } from "./takeover.js";
import { createRogueSounds } from "../audio/rogue-sounds.js";
import { named, ROGUE_NAME, ROGUE_LINES, remarkFor } from "../core/rogue.js";
import { quietHour } from "./special-days.js";
import { THEMES } from "./backdrop/themes.js";
import { DEFAULT_SETTINGS } from "../settings.js";

export function createCompromised({ $, settings, save, sync, sounds, reduce, core, corrupt, rogueOn, closeSet, show, view }) {
  const rogueName=()=>String(settings().rogueName||"").trim()||ROGUE_NAME;
  let RSo=null,winkAt=-1e9;const RS=()=>{const c=sounds.ctx;if(!c)return null;if(!RSo||RSo.ctx!==c){RSo=createRogueSounds(c,sounds.out);RSo.ctx=c}return RSo};
  const night=()=>quietHour(new Date());
  const TK=createTakeover({el:$("rogue"),sounds:RS,volume:()=>settings().vol,night,reduce:()=>reduce.matches,orionSays:t=>core.say(t),saysAfter:t=>corrupt(t),
  toRogue:()=>{const P=settings();if(!rogueOn())P.preRogue={theme:P.theme,auto:!!P.auto.on};P.theme="compromised";P.auto.on=false;sync();save()},
  toNormal:()=>{const P=settings(),pr=P.preRogue||{},k=THEMES[pr.theme]&&!THEMES[pr.theme].rogue?pr.theme:"nebular";P.theme=k;P.auto.on=!!pr.auto;sync();save()},
  wink:()=>{winkAt=performance.now()},awake:()=>named(ROGUE_LINES.awake,rogueName())});
  if(rogueOn())TK.k=1;
  function rogueCommand(r){
  /* asked to restore while the takeover is still playing: done as soon as it ends, rather than ignored */
  if(TK.running){if(r==="off"&&rogueOn()){const after=()=>TK.running?setTimeout(after,300):TK.restore();setTimeout(after,300)}return}
  if(r==="on"){if(rogueOn()){core.say(ROGUE_LINES.already);return}if(view().setOpen)closeSet();if(view().V!=="assistant")show("assistant");TK.takeover();return}
  if(!rogueOn()){core.say(ROGUE_LINES.notRogue);return}TK.restore()}
  /* the theme picked by hand (Settings, or "pick Compromised"): the takeover plays all the same; another theme picked by hand
   while compromised simply changes, without the restore */
  let rogueWas=null,preRogueCand=null;
  function rogueSync(){const P=settings(),on=rogueOn();document.body.classList.toggle("rogue",on);
  if(!on)preRogueCand={theme:P.theme,auto:!!P.auto.on};
  if(rogueWas===null){rogueWas=on;return}
  if(on===rogueWas)return;rogueWas=on;
  if(TK.running)return;
  if(on){P.preRogue=preRogueCand||{theme:DEFAULT_SETTINGS.theme,auto:false};save();TK.k=0;
    setTimeout(()=>{if(view().setOpen)closeSet();if(view().V!=="assistant")show("assistant");TK.takeover()},60)}
  else TK.k=0}
  /* the arcs' clunk as they step, quietly; never asleep, at night or off the assistant page */
  /* 20 Dec: nothing while a mic listens (yours, or the wake word's): Whisper took the clunks and the hum for words */
  const ears=()=>view().S==="listening"||$("wakemark")?.hidden===false;
  function rogueStep(){const {S,V}=view(),P=settings();if(V==="assistant"&&S!=="sleeping"&&!document.hidden&&!night()&&P.uiSounds&&!ears())RS()?.clunk(P.vol*.35)}
  const rogueWink=()=>{const a=(performance.now()-winkAt)/1600;return a<0||a>1?0:Math.sin(Math.PI*a)};
  /* every second: the drone (while the eye is awake, Orion is awake on this page and it isn't night), the lettering's twitch,
   and now and then something said unprompted while it rests (every 4 to 7 minutes; never at night, with cards or Settings open) */
  let droneOn=false,idleSince=0,remarkGap=300000,remarkN=0;
  function rogueTick(){const {S,V,busy,cardsOpen}=view(),on=rogueOn(),k=on?TK.k:0,now=Date.now();
  const want=on&&k>.5&&S!=="sleeping"&&!night()&&!document.hidden&&V==="assistant"&&sounds.ctx?.state==="running"&&!ears();
  if(want!==droneOn){droneOn=want;RS()?.drone(want?.06:0,want?3:1.5)} /* 20 Dec: near silent, felt more than heard */
  if(on&&k>.9&&!reduce.matches&&Math.random()<.06){document.body.classList.add("twitch");setTimeout(()=>document.body.classList.remove("twitch"),140)}
  if(on&&k>.9&&!reduce.matches&&S!=="sleeping"&&Math.random()<.012)wrongLetter();
  const rest=on&&k>.9&&!TK.running&&S==="idle"&&!busy&&V==="assistant"&&!document.hidden&&!cardsOpen&&!night();
  if(!rest){idleSince=0;return}if(!idleSince){idleSince=now;return}
  if(now-idleSince>remarkGap){const quiet=now-lastTalk;idleSince=0;remarkGap=(9+Math.random()*6)*60000;
    const line=remarkFor({hour:new Date().getHours(),quietMin:quiet/60000,n:remarkN++,said});if(line){said.add(line);core.say(named(line,rogueName()))}}}
  /* a wrong letter in ORION for a split second (20 Dec): one of the logo's letters becomes another, then is itself again */
  function wrongLetter(){const ts=[...document.querySelectorAll("#wms text")].filter(t=>/^[A-Z]$/.test(t.textContent));if(!ts.length)return;
    const t=ts[Math.floor(Math.random()*ts.length)],was=t.textContent,alt="XЯ0ΛИ7";t.textContent=alt[Math.floor(Math.random()*alt.length)];setTimeout(()=>{t.textContent=was},110)}
  let lastTalk=Date.now();const said=new Set();
  const talked=()=>{lastTalk=Date.now()};
  return { takeover: TK, name: rogueName, command: rogueCommand, sync: rogueSync, step: rogueStep, wink: rogueWink, tick: rogueTick, night, talked };
}
