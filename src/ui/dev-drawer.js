/* The developer drawer (the ` key, or the small button): try each state, tune the glow, particles, spin, size and
 * chart rings, replay the start, pretend to be offline, copy the settings, and put the tuning back.
 *
 * createDevDrawer({ $, ST, settings, save, sync, defaults, redraw, replayStart, toggleOffline }) → { open(on) }.
 * settings() gives the live settings; redraw() asks for the backdrop to be drawn again; toggleOffline() gives the new
 * offline state. */
export function createDevDrawer({$,ST,settings,save,sync,defaults,redraw,replayStart,toggleOffline}){
$("dst").innerHTML=Object.keys(ST).map(s=>`<button class="btn" data-s="${s}">${ST[s].label}</button>`).join("");
document.querySelectorAll("#dst button").forEach(b=>b.onclick=()=>window.orion.setState(b.dataset.s));
const DS=[["glow","Glow",0,2,.05],["halo","Particles",0,900,10],["spin","Spin speed",0,3,.05],["size","Orb size",.6,1.3,.01],["hud","Chart rings",0,1,1]];
$("dsl").innerHTML=DS.map(([k,l,a,b,s])=>`<label class="sl">${l}<input type="range" data-k="${k}" min="${a}" max="${b}" step="${s}"><span class="val"></span></label>`).join("");
document.querySelectorAll("#dsl input").forEach(i=>i.oninput=()=>{redraw();settings()[i.dataset.k]=+i.value;i.nextElementSibling.textContent=i.value;save()});
const dev=o=>$("dev").classList.toggle("open",o);
$("devopen").onclick=()=>dev(true);$("devclose").onclick=()=>dev(false);
$("boot").onclick=()=>{dev(false);replayStart()};
$("offl").onclick=()=>{const off=toggleOffline();$("offl").textContent=off?"Back online":"Simulate offline"};
addEventListener("keydown",e=>{const typing=e.target.tagName==="INPUT";if(e.key==="`"&&!typing)dev(!$("dev").classList.contains("open"))});
$("copy").onclick=async()=>{try{await navigator.clipboard.writeText(JSON.stringify(settings(),null,2));$("copy").textContent="Copied"}catch(e){$("copy").textContent="Copy blocked"}setTimeout(()=>$("copy").textContent="Copy settings",1500)};
$("reset").onclick=()=>{const P=settings();["glow","halo","spin","size","hud"].forEach(k=>P[k]=defaults[k]);sync();save()};
return {open:dev}}
