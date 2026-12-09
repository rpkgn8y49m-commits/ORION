/* Photos and files for Orion to look at: the paperclip, drag and drop, and paste. They wait as chips above the
 * message box (tap one to take it off) and go with the next message. Reading and checking them: core/attachments.js,
 * platform/files.js.
 *
 * createAttachTray({ $, config, fileChip, minimal, setTyping, notice, inAssistant, toAssistant }) → { count(), take() }.
 * take() hands over the files waiting and empties the tray. minimal() says whether the Minimal layout is on. */
import { checkFiles, ATTACH_MESSAGES } from "../core/attachments.js";
import { readFile } from "../platform/files.js";
export function createAttachTray({$,config,fileChip,minimal,setTyping,notice,inAssistant,toAssistant}){
let pending=[],reading=0;
function renderTray(){const a=$("atts");a.hidden=!pending.length&&!reading;
  a.innerHTML=pending.map((f,i)=>fileChip({n:f.name,k:f.kind,th:f.thumb,rm:1},i)).join("")+(reading?`<span class="fchip"><i class="fi">…</i><span>Opening</span></span>`:"");
  $("q").placeholder=pending.length?"Ask about this, or tap the mic":"Ask Orion anything"}
$("atts").onclick=e=>{const b=e.target.closest("[data-rm]");if(!b)return;pending.splice(+b.dataset.rm,1);renderTray();if(!pending.length&&minimal()&&!$("q").value)setTyping(false)};
async function addFiles(list){const files=[...(list||[])];if(!files.length)return;
  const{accept,problems}=checkFiles(files,pending.length+reading,config);reading+=accept.length;renderTray();
  if(accept.length&&minimal())setTyping(true);
  for(const{file,kind}of accept){try{pending.push(await readFile(file,kind,config))}catch(e){problems.push(ATTACH_MESSAGES.unreadable(file.name||"That file"))}reading--;renderTray()}
  if(problems.length)notice(problems.join(" "));if(minimal()&&pending.length)$("q").focus()}
$("att").onclick=()=>$("file").click();
$("file").onchange=()=>{addFiles($("file").files);$("file").value=""};
let dragN=0;const hasFiles=e=>[...(e.dataTransfer?.types||[])].includes("Files");
addEventListener("dragenter",e=>{if(!hasFiles(e))return;e.preventDefault();dragN++;document.body.classList.add("dropping")});
addEventListener("dragover",e=>{if(hasFiles(e))e.preventDefault()});
addEventListener("dragleave",e=>{if(!hasFiles(e))return;if(--dragN<=0){dragN=0;document.body.classList.remove("dropping")}});
addEventListener("drop",e=>{if(!hasFiles(e))return;e.preventDefault();dragN=0;document.body.classList.remove("dropping");toAssistant();addFiles(e.dataTransfer.files)});
addEventListener("paste",e=>{const f=[...(e.clipboardData?.files||[])];if(!f.length||!inAssistant())return;e.preventDefault();addFiles(f)});
const take=()=>{const files=pending;pending=[];renderTray();return files};
return {count:()=>pending.length,take}}
