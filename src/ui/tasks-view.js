/* Tasks on screen: the briefing's Tasks card (tap one to tick it off or back) and Settings → General → Tasks
 * (tick, rename, delete, add). The list itself lives in core/tasks.js.
 *
 * createTasksView({ $, esc, tasks }) → { paint() }: draws both places again after a change. */
export function createTasksView({$,esc,tasks}){
function paint(){const all=tasks.list(),open=all.filter(t=>!t.done),done=all.filter(t=>t.done);
  const show=[...open.slice(0,4),...(open.length<4?done.slice(0,4-open.length):[])];
  $("tasklist").innerHTML=show.length?show.map(t=>`<li data-t="${esc(t.id)}" class="${t.done?"dn":""}" role="button" tabindex="0" aria-pressed="${!!t.done}">${esc(t.text)}</li>`).join("")+(open.length>4?`<li class="more">and ${open.length-4} more</li>`:"")
    :"<li class=\"more\">Nothing to do. Say “add … to my tasks”</li>";
  const box=$("tasksset");if(!box)return;
  box.innerHTML=(all.length?all.map(t=>`<div class="trow${t.done?" dn":""}" data-t="${esc(t.id)}"><input type="checkbox" aria-label="Done" ${t.done?"checked":""}><input type="text" value="${esc(t.text)}" aria-label="Task" spellcheck="true"><button class="btn" data-td aria-label="Delete ${esc(t.text)}">Delete</button></div>`).join(""):"")
    +`<div class="trow tnew"><input type="text" id="tasknew" placeholder="Add a task" aria-label="Add a task" spellcheck="true"><button class="btn" data-ta>Add</button></div>`
    +(all.length?"":`<div class="nempty">No tasks yet. Say “add call the dentist to my tasks”, then “tick off the dentist” when it's done. Kept on this computer only; ticked ones go after a day.</div>`)}
const tick=id=>{const t=tasks.list().find(x=>x.id===id);if(!t)return;t.done?tasks.reopen(id):tasks.complete(id);paint()};
$("tasklist").addEventListener("click",e=>{const li=e.target.closest("li[data-t]");if(li){e.stopPropagation();tick(li.dataset.t)}});
$("tasklist").addEventListener("keydown",e=>{const li=e.target.closest("li[data-t]");if(li&&(e.key==="Enter"||e.key===" ")){e.preventDefault();e.stopPropagation();tick(li.dataset.t)}});
$("tasksset").addEventListener("change",e=>{const r=e.target.closest(".trow[data-t]");if(!r)return;if(e.target.type==="checkbox")tick(r.dataset.t);else if(e.target.type==="text"){tasks.setText(r.dataset.t,e.target.value);paint()}});
$("tasksset").addEventListener("click",e=>{const r=e.target.closest(".trow");if(!r)return;
  if(e.target.closest("[data-td]")){const t=tasks.find(r.dataset.t);if(t&&confirm(`Delete the task “${t.text}”?`)){tasks.remove(r.dataset.t);paint()}}
  if(e.target.closest("[data-ta]")){const v=$("tasknew").value;if(tasks.add(v)){paint();$("tasknew").focus()}}});
$("tasksset").addEventListener("keydown",e=>{if(e.target.id==="tasknew"&&e.key==="Enter"){e.preventDefault();if(tasks.add(e.target.value)){paint();$("tasknew").focus()}}});
paint();
return {paint}}
