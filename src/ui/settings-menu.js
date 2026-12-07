/* The Settings menu: five groups in a side menu (or ?menu=tabs / ?menu=tiles). On a phone the list of
 * groups comes first, then the chosen group with a way back.
 *
 * createSettingsMenu({ $, menu, onLook }) → { group, inside, open(group) }: the group showing, whether it is open, and
 * a way to open one (Settings by voice). */
export function createSettingsMenu({$,menu,onLook}){
const SGROUPS=[["general","General","Brain, answers and tone",'<path d="M4 6h10M18 6h2M4 12h4M12 12h8M4 18h12M20 18h0"/><circle cx="16" cy="6" r="2"/><circle cx="10" cy="12" r="2"/><circle cx="18" cy="18" r="2"/>'],
  ["voice","Voice","Your voice, listening and speaking",'<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3"/>'],
  ["look","Look","Theme, inside Orion, layout",'<circle cx="12" cy="12" r="8.5"/><circle cx="12" cy="12" r="4"/>'],
  ["sounds","Sounds","Launch sound, chimes and alarms",'<path d="M4 10v4h4l5 4V6L8 10H4z"/><path d="M16.5 9a4 4 0 0 1 0 6M19 6.5a7.5 7.5 0 0 1 0 11"/>'],
  ["privacy","Privacy","What Orion can do and keep",'<path d="M12 3l7 3v5c0 4.5-3 8.3-7 10-4-1.7-7-5.5-7-10V6l7-3z"/><path d="M9 12l2 2 4-4"/>']];
const MENU=["side","tabs","tiles"].includes(menu)?menu:"side";
const narrowSet=matchMedia("(max-width:760px)");
let sg="general",sgInside=false;
$("snav").innerHTML=SGROUPS.map(([k,n,d,ic])=>`<button type="button" data-sg="${k}"><svg class="i" viewBox="0 0 24 24">${ic}</svg><span>${n}<small>${d}</small></span></button>`).join("");
function setGroup(k,inside=true){sg=k;sgInside=inside;const set=$("v-ctrl").querySelector(".set");set.className="set menu-"+MENU+(inside?" inside":"");
  document.querySelectorAll("#snav button").forEach(b=>{const on=b.dataset.sg===k&&(inside||(MENU!=="tiles"&&!narrowSet.matches));b.classList.toggle("on",on);b.setAttribute("aria-current",on?"true":"false")});
  document.querySelectorAll(".spane").forEach(p=>p.classList.toggle("on",p.dataset.g===k));
  if(k==="look")requestAnimationFrame(onLook)}
document.querySelectorAll("#snav button").forEach(b=>b.onclick=()=>{setGroup(b.dataset.sg,true);$("v-ctrl").scrollTop=0});
$("sback").onclick=()=>{setGroup(sg,false);$("v-ctrl").scrollTop=0};
const homeFirst=()=>MENU==="tiles"||(MENU==="side"&&narrowSet.matches);
narrowSet.addEventListener("change",()=>setGroup(sg,!homeFirst()||sgInside));
setGroup("general",!homeFirst());
return {get group(){return sg},get inside(){return sgInside},open:k=>setGroup(k,true)};
}
