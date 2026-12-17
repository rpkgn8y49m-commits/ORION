/* Go to sleep when idle (moved out of app-legacy.js, 17 Dec; nothing changed). Settings → General: 10, 20 or 30 minutes,
 * or never; 30 by default (the user's wish, 16 Dec). Only resting on the assistant page, with nothing ringing or being
 * said; any touch, key or change of state counts as activity. Orion sleeps quietly (no chime).
 * startSleepWhenIdle({ machine, settings() → P, view() → { S, V, busy, ringing, takeover }, sleep() }) */
export function startSleepWhenIdle({ machine, settings, view, sleep }) {
  let lastActive=Date.now();const active=()=>{lastActive=Date.now()};
  ["pointerdown","pointermove","keydown","wheel","touchstart"].forEach(e=>addEventListener(e,active,{passive:true}));
  machine.on(({to})=>{if(to!=="idle"&&to!=="sleeping")active()});
  setInterval(()=>{const m=+settings().sleepAfter||0,{S,V,busy,ringing,takeover}=view();if(!m||S!=="idle"||busy||ringing||takeover||V!=="assistant")return;
    if(Date.now()-lastActive>=m*60000){active();sleep()}},20000);
}
