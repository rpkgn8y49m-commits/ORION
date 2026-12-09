/* Notes on screen: Settings → General → Notes (edit a note's lines, delete a note). No briefing card, by the
 * user's choice. The notes themselves live in core/notes.js.
 *
 * createNotesView({ $, esc, notes, onChange }) → { paint() }: draws the list again; onChange runs first each time
 * (the open list window redraws too). */
export function createNotesView({$,esc,notes,onChange=()=>{}}){
function paint(){const all=notes.list();onChange();
  const box=$("notesset");if(!box)return;
  box.innerHTML=all.length?all.map(n=>`<div class="nrow" data-n="${esc(n.id)}"><div class="nh"><b>${esc(n.name)}</b><small>${n.lines.length} ${n.lines.length===1?"line":"lines"}</small><button class="btn" data-nd>Delete</button></div>`
    +`<textarea aria-label="${esc(n.name)}, one line each" spellcheck="true">${esc(n.lines.join("\n"))}</textarea></div>`).join("")
    :`<div class="nempty">No notes yet. Say “note that the boiler code is 4471” or “add milk to my shopping list”. They're kept on this computer only.</div>`}
$("notesset").addEventListener("change",e=>{const r=e.target.closest(".nrow");if(r&&e.target.tagName==="TEXTAREA"){notes.setLines(r.dataset.n,e.target.value.split("\n"));paint()}});
$("notesset").addEventListener("click",e=>{const r=e.target.closest(".nrow");if(r&&e.target.closest("[data-nd]")){const n=notes.get(r.dataset.n);if(n&&confirm(`Delete the ${n.name} note? This can't be undone.`)){notes.remove(r.dataset.n);paint()}}});
paint();
return {paint}}
