/* Alarms, timers and reminders ringing (moved out of app-legacy.js, 17 Dec; nothing changed): rung by this window, once
 * each (core/reminders.js keeps them). A card with Stop / Snooze 10 min; alarms and timers ring with the alarm sound chosen in
 * Settings → Sounds → Alarms, gently at first, reminders with the soft chime; Orion says it after the second ring.
 * createReminderRing(deps) → { ringOut(item), stop(snooze, mins), paint(), label(item), get item }
 * deps: $, esc, reminders (core/reminders.js), settings() → P, state() → S, wakeUp(quiet), ac(), sounds, sfx(name), core,
 *       listenForRing(), greet(), notice(text), panels(open), wakeSync(), onRinging(item | null) */
import { whenText } from "../core/reminders.js";
import { ALARM_SOUNDS, playAlarm, alarmSwell } from "../audio/alarm-sounds.js";

export function createReminderRing({ $, esc, reminders: REM, settings, state, wakeUp, ac, sounds, sfx, core, listenForRing, greet, notice, panels, wakeSync, onRinging }) {
  const remLabel=i=>i.kind==="timer"?`the ${i.text?i.text+" ":""}timer (${whenText(i.due).replace(/^in /,"")} left)`:i.kind==="alarm"?`the alarm ${whenText(i.due)}`:`the reminder to ${i.text} ${whenText(i.due)}`;
  function paintReminders(){const l=REM.list().slice(0,3);$("remlist").innerHTML=l.length?l.map(i=>`<li>${esc(i.kind==="timer"?(i.text?cap1(i.text)+" timer":"Timer"):i.kind==="alarm"?"Alarm":cap1(i.text))}<small>${esc(whenText(i.due))}</small></li>`).join(""):"<li>Nothing set. Say \u201cremind me\u2026\u201d</li>"}
  const cap1=t=>t?t[0].toUpperCase()+t.slice(1):t;
  let ringing=null,ringT=0,ringEnd=0;const setRinging=it=>{ringing=it;onRinging(it)};
  function ringOut(it){if(ringing){setTimeout(()=>ringOut(it),4000);return}setRinging(it);if(state()==="sleeping")wakeUp(true);
    $("ringk").textContent=it.kind==="timer"?"Timer":it.kind==="alarm"?"Alarm":"Reminder";
    $("ringt").textContent=it.kind==="timer"?(it.text?`${cap1(it.text)}: time's up`:"Time's up"):it.kind==="alarm"?`${greet()}. It's ${new Date().toTimeString().slice(0,5)}`:cap1(it.text);
    $("ringsnooze").hidden=it.kind==="timer";$("ring").hidden=false;document.body.classList.add("ringing");ac();
    const late=Date.now()-it.due>5*60000,said=it.kind==="timer"?`Your ${it.text?it.text+" ":""}timer is done.`:it.kind==="alarm"?`${greet()}. It's ${new Date().toTimeString().slice(0,5)}. Time to get up.`:`${late?"Earlier, you asked me to remind you":"Reminder"}: ${it.text}.`;
    /* alarms and timers ring with the alarm sound you chose (Settings → Sounds → Alarms), gently at first; reminders with the soft chime.
       Orion says it after the second ring, then the alarm keeps ringing (an alarm up to 10 minutes, a timer four times) */
    let n=0;ringEnd=Date.now()+(it.kind==="alarm"?10:2)*60000;const P=settings(),tone=it.kind!=="reminder"&&ALARM_SOUNDS[P.alarmSound]?P.alarmSound:null;
    const chime=()=>{if(ringing!==it)return;if(state()==="listening"){ringT=setTimeout(chime,800);return} // quiet while it listens for "stop" or "snooze"
      const a=ac(),gap=tone&&a?playAlarm(a,sounds.out,tone,{volume:alarmSwell(n,P.alarmVol)}):0;if(!gap)sfx("confirm");
      if(++n===2)core.say(said);else if(n>2&&n%3===0)setTimeout(listenForRing,(gap||2)*1000);if(Date.now()<ringEnd&&(it.kind==="alarm"||n<4))ringT=setTimeout(chime,gap?gap*1000+(n===2?2500:400):it.kind==="alarm"?3000:2200);else if(Date.now()>=ringEnd)stopRing()};chime()}
  function stopRing(snooze,mins=10){const it=ringing;if(!it)return;clearTimeout(ringT);setRinging(null);$("ring").hidden=true;document.body.classList.remove("ringing");setTimeout(wakeSync,0);if(core.busy())core.stop();
    if(snooze){REM.snooze(it,mins);paintReminders();notice(`Snoozed for ${mins} minute${mins===1?"":"s"}.`)}else if(it.kind==="alarm"&&it.briefing){panels(true);setTimeout(()=>core.say("Here's your day."),400)}}
  $("ringstop").onclick=()=>stopRing(false);$("ringsnooze").onclick=()=>stopRing(true);
  addEventListener("keydown",e=>{if(ringing&&e.key==="Escape")stopRing(false)});
  setInterval(()=>{const due=REM.due();if(due.length){due.forEach(ringOut);paintReminders()}else if(REM.list().some(i=>i.kind==="timer"))paintReminders()},1000);
  paintReminders();
  return { ringOut, stop: stopRing, paint: paintReminders, label: remLabel, get item() { return ringing; } };
}
