/* Compromised: the fun last theme (moved out of app-legacy.js, 17 Dec; nothing changed). Agreed from the mock-up 10 Dec;
 * ui/takeover.js plays it, ui/rogue-orb.js draws it, audio/rogue-sounds.js sounds it, core/rogue.js has its words.
 * "Orion compromised" (or picking the theme) plays the takeover; "Orion backup restore" (or picking another theme) brings
 * Orion back, to the theme it had before. While compromised Orion speaks in a clipped, faintly ominous tone, and still does
 * everything as usual.
 * createCompromised(deps) → { takeover, name(), command(r), sync(), step(), wink(), tick(), night() }
 * deps: $, settings() → P, save(), sync(), sounds, reduce (a media query), dvoice, core, rogueOn(), closeSet(), show(view),
 *       view() → { S, V, busy, setOpen, cardsOpen } */
import { createTakeover } from "./takeover.js";
import { createRogueSounds } from "../audio/rogue-sounds.js";
import { named, ROGUE_NAME, ROGUE_LINES, ANNOUNCER_VOICE, pickAnnouncer } from "../core/rogue.js";
import { quietHour } from "./special-days.js";
import { THEMES } from "./backdrop/themes.js";
import { DEFAULT_SETTINGS } from "../settings.js";

export function createCompromised({ $, settings, save, sync, sounds, reduce, dvoice, core, rogueOn, closeSet, show, view }) {
  const rogueName=()=>String(settings().rogueName||"").trim()||ROGUE_NAME;
  let RSo=null,winkAt=-1e9;const RS=()=>{const c=sounds.ctx;if(!c)return null;if(!RSo||RSo.ctx!==c){RSo=createRogueSounds(c,sounds.out);RSo.ctx=c}return RSo};
  const night=()=>quietHour(new Date());
  function announce(text){return new Promise(res=>{let done=false;const fin=()=>{if(!done){done=true;res()}};
  if(!dvoice.say(text,()=>{},fin,{as:{pick:pickAnnouncer,...ANNOUNCER_VOICE}}))setTimeout(fin,900);setTimeout(fin,6000)})}
  const TK=createTakeover({el:$("rogue"),sounds:RS,volume:()=>settings().vol,night,reduce:()=>reduce.matches,announce,orionSays:t=>core.say(t),
  toRogue:()=>{const P=settings();if(!rogueOn())P.preRogue={theme:P.theme,auto:!!P.auto.on};P.theme="compromised";P.auto.on=false;sync();save()},
  toNormal:()=>{const P=settings(),pr=P.preRogue||{},k=THEMES[pr.theme]&&!THEMES[pr.theme].rogue?pr.theme:"nebular";P.theme=k;P.auto.on=!!pr.auto;sync();save()},
  wink:()=>{winkAt=performance.now()},awake:()=>named(ROGUE_LINES.awake,rogueName())});
  if(rogueOn())TK.k=1;
  function rogueCommand(r){
  if(TK.running)return;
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
  function rogueStep(){const {S,V}=view(),P=settings();if(V==="assistant"&&S!=="sleeping"&&!document.hidden&&!night()&&P.uiSounds)RS()?.clunk(P.vol*.35)}
  const rogueWink=()=>{const a=(performance.now()-winkAt)/1600;return a<0||a>1?0:Math.sin(Math.PI*a)};
  /* every second: the drone (while the eye is awake, Orion is awake on this page and it isn't night), the lettering's twitch,
   and now and then something said unprompted while it rests (every 4 to 7 minutes; never at night, with cards or Settings open) */
  let droneOn=false,idleSince=0,remarkGap=300000,remarkN=0;
  function rogueTick(){const {S,V,busy,cardsOpen}=view(),on=rogueOn(),k=on?TK.k:0,now=Date.now();
  const want=on&&k>.5&&S!=="sleeping"&&!night()&&!document.hidden&&V==="assistant"&&sounds.ctx?.state==="running";
  if(want!==droneOn){droneOn=want;RS()?.drone(want?.2:0,want?3:1.5)}
  if(on&&k>.9&&!reduce.matches&&Math.random()<.06){document.body.classList.add("twitch");setTimeout(()=>document.body.classList.remove("twitch"),140)}
  const rest=on&&k>.9&&!TK.running&&S==="idle"&&!busy&&V==="assistant"&&!document.hidden&&!cardsOpen&&!night();
  if(!rest){idleSince=0;return}if(!idleSince){idleSince=now;return}
  if(now-idleSince>remarkGap){idleSince=0;remarkGap=(4+Math.random()*3)*60000;core.say(named(ROGUE_LINES.idle[remarkN++%ROGUE_LINES.idle.length],rogueName()))}}
  return { takeover: TK, name: rogueName, command: rogueCommand, sync: rogueSync, step: rogueStep, wink: rogueWink, tick: rogueTick, night };
}
