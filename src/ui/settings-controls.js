/* What each Settings control does when tapped or changed (moved out of app-legacy.js, 17 Dec; nothing changed). Each one
 * changes your settings, saves them and redraws the page (sync); a few also play what you picked so you can hear it.
 * wireSettingsControls(deps)
 * deps: $, settings() → P, save(), sync(), view() → V, applyLayout(), dirty() (redraw the backdrop), paintThumbs(),
 *       renderState(), sfx(name, style), ac(), sounds, markLaunch(timing), playLaunch(opts), renderVoices() */
import { ALARM_VOLUMES, alarmSwell, playAlarm } from "../audio/alarm-sounds.js";
import { LAUNCH_SOUNDS } from "../audio/launch.js";

export function wireSettingsControls({ $, settings, save, sync, view, applyLayout, dirty, paintThumbs, renderState, sfx, ac, sounds, markLaunch, playLaunch, renderVoices }) {
  const P = settings(); // the settings object itself: changed in place, as before
  document.querySelectorAll("#brain [data-b]").forEach(b=>{const pick=e=>{if(e.target.closest("#localweb"))return;if(P.brain!==b.dataset.b){P.brain=b.dataset.b;sync();save()}};b.onclick=pick;b.onkeydown=e=>{if(e.target===b&&(e.key==="Enter"||e.key===" ")){e.preventDefault();pick(e)}}});
  document.querySelectorAll("#depth button").forEach(b=>b.onclick=()=>{P.depth=b.dataset.d;sync();save()});
  /* chosen in Settings, the layout changes when you leave Settings (Done), so the page behind does not rearrange */
  document.querySelectorAll("#layout button").forEach(b=>b.onclick=()=>{P.layout=b.dataset.lay;if(view()!=="controls")applyLayout();sync();save()});
  document.querySelectorAll("#perf button").forEach(b=>b.onclick=()=>{P.perf=b.dataset.pf;dirty();sync();save()});
  document.querySelectorAll("#inside button").forEach(b=>b.onclick=()=>{P.inside=b.dataset.in;dirty();sync();save();paintThumbs()});
  document.querySelectorAll(".sw[data-p],.sw[data-a]").forEach(b=>b.onclick=()=>{if(b.dataset.p)P[b.dataset.p]=!P[b.dataset.p];else P.abil[b.dataset.a]=!P.abil[b.dataset.a];sync();save()});
  document.querySelectorAll("button[data-th]").forEach(b=>b.onclick=()=>{P.theme=b.dataset.th;P.auto.on=false;dirty();sync();save()});
  $("autoon").onclick=()=>{P.auto.on=!P.auto.on;sync();save()};
  [["autoday","day"],["autonight","night"],["autofrom","from"],["autoto","to"]].forEach(([id,k])=>$(id).onchange=e=>{if(e.target.value){P.auto[k]=e.target.value;sync();save()}});
  $("letter").onchange=e=>{P.letter=e.target.value;sync();save()};
  $("metal").onchange=e=>{P.metal=e.target.value;sync();save();renderState();paintThumbs()};
  $("bgs").oninput=e=>{P.bgs=+e.target.value;sync();save()};
  document.querySelectorAll("[data-wv]").forEach(b=>b.onclick=()=>{P.wave=b.dataset.wv;sync();save()});
  document.querySelectorAll("[data-sd]").forEach(b=>{const pick=()=>{P.sound=b.dataset.sd;sync();save();sfx("done")};b.onclick=e=>{if(!e.target.closest(".play"))pick()};b.onkeydown=e=>{if(e.target===b&&(e.key==="Enter"||e.key===" ")){e.preventDefault();pick()}}});
  document.querySelectorAll("[data-ls]").forEach(b=>{const pick=()=>{P.launch.sound=b.dataset.ls;sync();save()};b.onclick=e=>{if(!e.target.closest(".play"))pick()};b.onkeydown=e=>{if(e.target===b&&(e.key==="Enter"||e.key===" ")){e.preventDefault();pick()}}});
  document.querySelectorAll("[data-al]").forEach(b=>{const pick=()=>{P.alarmSound=b.dataset.al;sync();save();const a=ac();if(a)playAlarm(a,sounds.out,P.alarmSound,{volume:alarmSwell(0,P.alarmVol)})};b.onclick=e=>{if(!e.target.closest(".play"))pick()};b.onkeydown=e=>{if(e.target===b&&(e.key==="Enter"||e.key===" ")){e.preventDefault();pick()}}});
  document.querySelectorAll("[data-av]").forEach(b=>b.onclick=()=>{P.alarmVol=b.dataset.av;sync();save();const a=ac();if(a)playAlarm(a,sounds.out,P.alarmSound,{volume:ALARM_VOLUMES[P.alarmVol].to})}); // you hear how loud it gets
  document.querySelectorAll("[data-altry]").forEach(b=>b.onclick=()=>{const a=ac();if(a)playAlarm(a,sounds.out,b.dataset.altry,{volume:alarmSwell(0,P.alarmVol)})});
  document.querySelectorAll("[data-lstry]").forEach(b=>b.onclick=()=>{const k=b.dataset.lstry;markLaunch(LAUNCH_SOUNDS[k].timing);playLaunch({force:true,key:k})});
  $("lwhen").onchange=e=>{P.launch.when=e.target.value;save()};
  document.querySelectorAll("[data-try]").forEach(b=>b.onclick=()=>{const k=b.dataset.try;ac();setTimeout(()=>{sfx("wake",k);setTimeout(()=>sfx("done",k),900)},60)});
  document.querySelectorAll("[data-ev]").forEach(b=>b.onclick=()=>{ac();setTimeout(()=>sfx(b.dataset.ev),60)});
  $("tone").onchange=e=>{P.tone=e.target.value;sync();save()};
  $("sleepafter").onchange=e=>{P.sleepAfter=+e.target.value;save()};
  $("callme").oninput=e=>{P.callme=e.target.value.slice(0,40);save()};
  $("rogname").oninput=e=>{P.rogueName=e.target.value.slice(0,40);save()}; /* empty = Clarice */
  $("bday").onchange=e=>{P.birthday=/^\d{4}-\d{2}-\d{2}$/.test(e.target.value)?e.target.value:"";save()};
  $("wsize").oninput=e=>{P.wsize=+e.target.value;sync();save()};
  $("wop").oninput=e=>{P.wop=+e.target.value;sync();save()};
  $("vol").oninput=e=>{P.vol=Math.round(+e.target.value*10)/10;sync();save()};
  $("voice").onchange=e=>{P.voice=e.target.value;P.ownVoice=false;save();renderVoices()};
}
