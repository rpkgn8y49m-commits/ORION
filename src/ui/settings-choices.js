/* The choices in Settings, filled in once from their lists: abilities, themes, metals, lettering, waves, chimes,
 * alarms, launch songs and the developer's sound buttons. Which one is chosen is shown by sync() in the app.
 *
 * fillSettingsChoices({ $, esc }) */
import { THEMES } from "./backdrop/themes.js";
import { METALS } from "./metal.js";
import { WORDMARKS, wordmarkMarkup } from "./wordmark.js";
import { WAVES } from "./waveform.js";
import { SOUNDS } from "../audio/sounds.js";
import { ALARM_SOUNDS } from "../audio/alarm-sounds.js";
import { LAUNCH_SOUNDS, LAUNCH_WHEN } from "../audio/launch.js";
export function fillSettingsChoices({$,esc}){
const IC={calendar:'<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/>',files:'<path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/>',
  browser:'<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c3.5 3.5 3.5 14.5 0 18M12 3c-3.5 3.5-3.5 14.5 0 18"/>',home:'<path d="M3 11l9-7 9 7v9a1 1 0 0 1-1 1h-5v-6h-6v6H4a1 1 0 0 1-1-1z"/>',
  code:'<path d="M8 7l-5 5 5 5M16 7l5 5-5 5"/>',mail:'<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M3 7l9 6 9-6"/>',screen:'<rect x="3" y="4" width="18" height="13" rx="2"/><path d="M8 21h8M12 17v4"/>'};
const AB=[["calendar","Calendar","Read and add events"],["files","Files","Find and open documents on this machine"],["browser","Web search","Live answers: news, sport, opening times. Searches the web for you (on Local only if you let it, in General, Brain)"],["home","Smart home","Lights, heating and plugs"],["code","Code","Explain, write and run code"],["mail","Email","Draft and summarise messages"],["screen","Screen reading","See what's on screen when you ask"]];
$("abil").innerHTML=AB.map(([k,n,d])=>`<div class="row"><span class="ic"><svg viewBox="0 0 24 24">${IC[k]}</svg></span><div class="tx"><div>${n}</div><small>${d}</small></div><button class="sw" role="switch" data-a="${k}" aria-label="${n}"></button></div>`).join("");
$("thopts").innerHTML=Object.entries(THEMES).map(([k,t])=>`<button class="op" data-th="${k}"><span class="thumb"><canvas data-th="${k}"></canvas><svg viewBox="0 0 420 100" aria-hidden="true">${wordmarkMarkup(t.wordmark)}</svg></span><div>${t.name}${t.mockup?'<span class="tag">Mockup</span>':""}</div><small>${t.desc}</small></button>`).join("");
{const opts=Object.entries(THEMES).filter(([,t])=>!t.rogue).map(([k,t])=>`<option value="${k}">${esc(t.name)}</option>`).join("");$("autoday").innerHTML=$("autonight").innerHTML=opts}
$("metal").innerHTML=Object.entries(METALS).map(([k,m])=>`<option value="${k}">${m.name}</option>`).join("");
$("letter").innerHTML=`<option value="match">Match the theme</option>`+Object.entries(WORDMARKS).map(([k,w])=>`<option value="${k}">${w.name}</option>`).join("");
$("wvopts").innerHTML=Object.entries(WAVES).map(([k,w])=>`<button class="op" data-wv="${k}"><canvas class="pv"></canvas><div>${w.n}</div><small>${w.d}</small></button>`).join("");
$("sdopts").innerHTML=Object.entries(SOUNDS).map(([k,s])=>`<div class="op" data-sd="${k}" role="button" tabindex="0"><div>${s.n}</div><small>${s.d}</small>${k==="off"?"":`<button class="play" data-try="${k}" aria-label="Play ${s.n}"><svg viewBox="0 0 24 24"><path d="M8 5l11 7-11 7z"/></svg></button>`}</div>`).join("");
$("alopts").innerHTML=Object.entries(ALARM_SOUNDS).map(([k,s])=>`<div class="op" data-al="${k}" role="button" tabindex="0"><div>${s.name}</div><small>${s.desc}</small><button class="play" data-altry="${k}" aria-label="Play ${s.name}"><svg viewBox="0 0 24 24"><path d="M8 5l11 7-11 7z"/></svg></button></div>`).join("");
$("lsopts").innerHTML=Object.entries(LAUNCH_SOUNDS).map(([k,s])=>`<div class="op" data-ls="${k}" role="button" tabindex="0"><div>${s.name}</div><small>${s.desc}</small><button class="play" data-lstry="${k}" aria-label="Play ${s.name}"><svg viewBox="0 0 24 24"><path d="M8 5l11 7-11 7z"/></svg></button></div>`).join("");
$("lwhen").innerHTML=Object.entries(LAUNCH_WHEN).map(([k,l])=>`<option value="${k}">${l}</option>`).join("");
$("evs").innerHTML=[["wake","Wake"],["listen","Listening"],["done","Done"],["confirm","Needs OK"],["error","Error"],["sleep","Sleep"]].map(([e,n])=>`<button class="btn" data-ev="${e}">${n}</button>`).join("");
}
