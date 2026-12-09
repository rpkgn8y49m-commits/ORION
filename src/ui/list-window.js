/* The note window: a note asked for ("open my shopping list") opens in its own window beside Orion, not among the
 * cards, and stays until "close it", Escape, or the briefing or email cards take the screen; it follows changes while open.
 *
 * createListWindow({ $, esc, getNote, onShow }) → { names(), show(names), close(), refresh() }. getNote(name) finds a
 * note; onShow() runs before it opens (the calculator closes). */
export function createListWindow({$,esc,getNote,onShow=()=>{}}){
let open=null;
function show(names){onShow();open=names;const all=names.map(nm=>getNote(nm)).filter(Boolean);if(!all.length){close();return}
  $("listwin").innerHTML=all.map(n=>`<h3>${esc(n.name)}</h3><ul>${n.lines.map(l=>`<li>${esc(l)}</li>`).join("")}</ul>`).join("")+`<small>Say “close it” to put it away</small>`;
  $("listwin").setAttribute("aria-label",all.map(n=>n.name).join(", "));$("listwin").hidden=false;document.body.classList.add("listing")}
function close(){open=null;$("listwin").hidden=true;document.body.classList.remove("listing")}
const refresh=()=>{if(open)show(open)};
return {names:()=>open,show,close,refresh}}
