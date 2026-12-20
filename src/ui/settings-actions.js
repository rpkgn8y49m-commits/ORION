/* Settings by voice, carried out (moved out of app-legacy.js, 17 Dec; nothing changed): ui/settings-voice.js understands
 * what was said; this does it on the page, through the page's own controls, as a tap would, and says what changed.
 * Privacy, the brain and voice typing are never changed this way (parseSettings marks them locked): Orion opens the option
 * and says it needs a tap.
 * createSettingsActions(deps) → { parse(text), now(text) → { said } | null, command(text) → for the use_settings tool }
 * deps: $, show(view), smenu (ui/settings-menu.js), view() → V, settings() → P, chooseVoice(value), endConversation() */
import { parseSettings, readOptions, groupName } from "./settings-voice.js";

export function createSettingsActions({ $, show, smenu, view, settings, chooseVoice, endConversation }) {
  const svParse=t=>parseSettings(t,{options:readOptions($("v-ctrl")),open:view()==="controls",group:smenu.group,now:o=>+o.el.value});
  let svTold=false;
  function svShow(o){if(view()!=="controls")show("controls");smenu.open(o.group);const el=o.el.closest(".row")||o.el.closest(".grp")||o.el;
    requestAnimationFrame(()=>el.scrollIntoView({block:"center",behavior:matchMedia("(prefers-reduced-motion: reduce)").matches?"auto":"smooth"}))}
  const fire=(el,...evs)=>evs.forEach(e=>el.dispatchEvent(new Event(e,{bubbles:true})));
  function settingsDo(a){const o=a.opt,open=view()==="controls",P=settings();
    if(a.do==="open"){show("controls");smenu.open(a.group);$("v-ctrl").scrollTop=0;const first=!svTold;svTold=true;
      return (a.group==="general"?"Here's the Control Centre.":`Here's ${groupName(a.group)}.`)+(first?" Say what to change, or done to close.":"")}
    if(a.do==="group"){smenu.open(a.group);$("v-ctrl").scrollTop=0;return groupName(a.group)+"."}
    if(a.do==="close"){show("assistant");endConversation();return "Done."} // closing Settings ends the conversation: the goodbye chime
    if(a.do==="locked"){svShow(o);return o.kind==="text"?`${o.label} is typed in. It's on screen now.`:`${o.label} needs a tap, so a misheard word can't change it. It's on screen now.`}
    if(open)svShow(o);
    if(a.do==="switch"){const was=o.el.getAttribute("aria-checked")==="true",want=a.value==="toggle"?!was:a.value;
      if(want===was)return `${o.label} is already ${was?"on":"off"}.`;o.el.click();return `${o.label}: ${want?"on":"off"}.`}
    if(a.do==="pick"){const c=a.choice;
      if((o.key==="vopts"||o.key==="voice")&&!P.voiceByAsk)return "Change by asking is off in the Control Centre, under Voice, so my voice changes only with a tap.";
      if(o.key==="vopts"){chooseVoice(c.value);return `Now I'm speaking as ${c.label}.`}
      if(o.el.tagName==="SELECT"){o.el.value=c.value;fire(o.el,"input","change")}else c.el.click();
      return `${o.label}: ${c.label}.`}
    if(a.do==="range"){o.el.value=a.to;fire(o.el,"input","change");const v=o.el.parentElement.querySelector(".val")?.textContent;return `${o.label}: ${v||"changed"}.`}
    if(a.do==="press"){o.el.click();return ""}
    return null}
  const settingsNow=t=>{const a=svParse(t);if(!a)return null;const said=settingsDo(a);return said==null?null:{said}};
  const settingsCommand=t=>{const r=settingsNow(t);return r?{done:true,said:r.said}:{done:false,reason:"not-understood",options:readOptions($("v-ctrl")).map(o=>o.label)}};
  return { parse: svParse, now: settingsNow, command: settingsCommand };
}
