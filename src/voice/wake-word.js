/* The "Orion" wake word on the page (moved out of app-legacy.js, 17 Dec; nothing changed): voice/wake.js listens, this
 * decides when (only while Orion is resting or asleep, the page is showing, nothing rings and the mic isn't open for you),
 * shows the tiny mic mark (#wakemark, brighter while it hears talking) and, with the testing switch, what it heard.
 * createWakeWord(deps) → { sync() }   (call sync() whenever the state, Settings or the page changes)
 * deps: $, config, priv (Whisper on this machine), settings() → P, view() → { S, busy, ringing, takeover }, onWake(rest) */
import { createWakeListener } from "./wake.js";
import { serverTranscribe } from "./listen-private.js";

export function createWakeWord({ $, config, priv, settings, view, onWake }) {
  let wakeL=null,wakeErr=0;
  const wakeWanted=()=>{const P=settings(),{S,busy,ringing,takeover}=view();return P.wakeOn&&priv&&(S==="idle"||S==="sleeping")&&!busy&&!ringing&&!document.hidden&&!takeover&&Date.now()>wakeErr};
  function wakeSync(){let want=false;try{want=wakeWanted()}catch{/* still starting up */}if(!$("wakemark"))return;
    if(want&&!wakeL?.active){wakeL=wakeL||createWakeListener({transcribe:serverTranscribe({endpoint:config.listen.endpoint+"?for=wake"}),asleep:()=>view().S==="sleeping",
      onWake:rest=>{if(!wakeWanted())return;wakeL.stop();onWake(rest)},
      onHearing:on=>$("wakemark").classList.toggle("hear",on),
      onHeard:(said,ok)=>{if(!settings().wakeTest)return;const w=$("wakeheard");w.textContent=said?(ok?"Heard “Orion”: ":"Heard: ")+"“"+said+"”":"Heard talking, but no words";w.hidden=false;clearTimeout(w._t);w._t=setTimeout(()=>{w.hidden=true},5000)},
      onError:r=>{if(settings().wakeTest){const w=$("wakeheard");w.textContent="Couldn't turn it into words ("+r+")";w.hidden=false}wakeL?.stop();wakeErr=Date.now()+(r==="blocked"||r==="no-mic"?60000:15000);setTimeout(wakeSync,r==="blocked"||r==="no-mic"?60500:15500)}});wakeL.start()}
    else if(!want&&wakeL?.active)wakeL.stop();
    $("wakemark").hidden=!(want&&wakeL?.active);if(!(want&&wakeL?.active))$("wakemark").classList.remove("hear")}
  document.addEventListener("visibilitychange",()=>wakeSync());
  return { sync: wakeSync };
}
