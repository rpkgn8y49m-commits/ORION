/* The special days on Orion's main page (moved out of app-legacy.js, 17 Dec; nothing changed): when each touch appears
 * (ui/special-days.js), drawing it (ui/date-fx.js) and its sounds (audio/date-sounds.js); New Year's countdown and greeting;
 * your birthday's greeting and music box.
 *   ?day=valentine|easter|halloween|bonfire|nye|newyear previews one (a touch every 25 s), ?day=nye-midnight the countdown
 * createDayTouches(deps) → { frame(nowSeconds), busy }  (frame is called by the main loop while the assistant page shows)
 * deps: $, query (URLSearchParams), settings() → P, save(), sounds { ctx, out }, clock(), touchesOn(),
 *       view() → { S, V, cardsOpen, theme, orb: { r, y } } */
import { specialDay, countdown, afterMidnight, nextAt, quietHour, ageOn, DAY_TOUCHES, DAY_NAMES } from "./special-days.js";
import { createDateFx } from "./date-fx.js";
import { playDateSound } from "../audio/date-sounds.js";
import { THEMES } from "./backdrop/themes.js";

export function createDayTouches({ $, query, settings, save, sounds, clock, touchesOn, view }) {
  const DAY_ASKED=DAY_NAMES.includes(query.get("day"))?query.get("day"):null,DAY_T0=Date.now();
  const dnow=()=>DAY_ASKED==="nye-midnight"?new Date(new Date(2026,11,31,23,59,42).getTime()+Date.now()-DAY_T0):new Date();
  const dfx=createDateFx($("fx")),dayNext={};
  let dayWas="",dayAwake=false,greetFrom=-1,greetTo=-1,lastCount=0,midnightAt=-1,nextBoom=0,bdayGreeted="";
  function daySound(kind,d,day,pan=0){const {S}=view(),P=settings();if(quietHour(d,day)||S!=="idle"&&S!=="sleeping")return;const a=sounds.ctx;if(a)playDateSound(a,sounds.out,kind,{volume:P.vol,pan})}
  function dayFrame(now){const {S,V,cardsOpen,theme:curTheme,orb:orbSm}=view(),P=settings(),touches=touchesOn;const d=dnow(),day=touches()?(DAY_ASKED&&DAY_ASKED!=="nye-midnight"?DAY_ASKED:specialDay(d,P.birthday)):"",ms=Date.now();
    const ok=!!day&&V==="assistant"&&S!=="sleeping"&&!cardsOpen&&!document.hidden;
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
  return { frame: dayFrame, get busy() { return dfx.busy; } };
}
