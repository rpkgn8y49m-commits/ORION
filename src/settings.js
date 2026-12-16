/* Orion's settings: the defaults, loading them (with older saved settings brought up to date) and saving.
 * Kept in browser storage on this device; never synced. */
import { DEFAULT_AUTO, migrateThemeSettings } from "./ui/backdrop/themes.js";
import { METALS, DEFAULT_METAL } from "./ui/metal.js";
import { LAUNCH_SOUNDS, LAUNCH_WHEN, DEFAULT_LAUNCH_SOUND, DEFAULT_LAUNCH_WHEN } from "./audio/launch.js";

export const DEFAULT_SETTINGS={brain:"hybrid",localModel:"",cloudModel:"",localWeb:false,depth:"delve",tone:"calm",callme:"",rogueName:"Clarice",wake:"Orion",wakeOn:false,wakeTest:false,sleepAfter:30,listen:true,speak:true,theme:"nebular",auto:{...DEFAULT_AUTO},launch:{sound:DEFAULT_LAUNCH_SOUND,when:DEFAULT_LAUNCH_WHEN,last:""},startScreen:true,startMusic:true,wakeSing:true,letter:"match",metal:DEFAULT_METAL,bgs:1,drift:true,wave:"bars",sound:"chimes",vol:.6,voice:"",rate:1,pitch:1,voiceOK:false,bargeIn:true,keepListening:true,inside:"shadow",faceClock:true,perf:"auto",clockTicks:true,uiSounds:true,ownVoice:true,voiceByAsk:true,layout:"minimal",touches:true,birthday:"",bdayTune:"",alarmSound:"horizon",alarmVol:"everyday",speakRing:"blend",wx:{name:"",lat:null,lon:null},
  wsize:48,wop:.85,corner:"br",hist:true,glow:1,halo:420,spin:1,size:1,hud:1,
  abil:{calendar:true,files:true,browser:true,home:false,code:true,mail:false,screen:false}};
export const LAYOUT_KEYS=["minimal","split"];
/* How the ring moves while Orion speaks (Settings → Look); ?ring= overrides it for development. */
export const SPEAK_RINGS=["natural","blend","sharp","particles","ripples"];

/* Read the saved settings from storage (anything with getItem), filling gaps with the defaults. */
export function loadSettings(storage,key){const DEF=DEFAULT_SETTINGS;let P=structuredClone(DEF);
  try{const s=JSON.parse(storage.getItem(key)||"null");if(s)P={...P,...s,abil:{...DEF.abil,...(s.abil||{})}}}catch(e){}
  P=migrateThemeSettings(P);
  if(!LAYOUT_KEYS.includes(P.layout))P.layout=DEF.layout;
  if(!SPEAK_RINGS.includes(P.speakRing))P.speakRing=DEF.speakRing;
  if(typeof P.rogueName!=="string")P.rogueName=DEF.rogueName;P.rogueName=P.rogueName.slice(0,40);
  if(typeof P.localModel!=="string")P.localModel="";if(typeof P.cloudModel!=="string")P.cloudModel="";
  delete P.hour24; // the clock is always 24-hour now
  if(!["auto","full","light"].includes(P.perf))P.perf=DEF.perf;
  if(!METALS[P.metal])P.metal=DEF.metal;
  const w=P.wx||{};P.wx=Number.isFinite(w.lat)&&Number.isFinite(w.lon)&&Math.abs(w.lat)<=90&&Math.abs(w.lon)<=180?{name:String(w.name||"").slice(0,60),lat:Math.round(w.lat*100)/100,lon:Math.round(w.lon*100)/100}:{...DEF.wx};
  P.launch={...DEF.launch,...(P.launch||{})};if(!LAUNCH_SOUNDS[P.launch.sound])P.launch.sound=DEFAULT_LAUNCH_SOUND;if(!LAUNCH_WHEN[P.launch.when])P.launch.when=DEFAULT_LAUNCH_WHEN;
  return P}

export function saveSettings(storage,key,P){try{storage.setItem(key,JSON.stringify(P))}catch(e){}}
