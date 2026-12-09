/* Outlook in Settings → Privacy → Connections: Connect shows Microsoft's sign-in code, then the panel waits for you
 * to sign in; Disconnect forgets the account. The sign-in itself stays on the Orion server (connectors/outlook.js).
 *
 * createOutlookPanel({ $, OL, mailOpen, closeMail, onChange }): mailOpen() says whether the mail cards are open,
 * closeMail() closes them, onChange() redraws the conversation when the connection changes. */
export function createOutlookPanel({$,OL,mailOpen,closeMail,onChange}){
const OL_NOTE={"no-server":"Needs the Orion server on your Mac (npm run dev)","not-configured":"Not set up yet: add ORION_MS_CLIENT_ID to .env, then restart Orion",
  "app-setup":"Microsoft turned the app down. Check the app registration (personal accounts, public client flows on)",declined:"Sign-in was turned down. Try again when you're ready",
  expired:"The code ran out. Press Connect for a new one",busy:"Microsoft is busy. Try again in a little while",default:"Couldn't reach Microsoft. Try again in a little while"};
let olTimer=null;
function olUI(st,msg){const b=$("olbtn"),code=$("olcode");clearTimeout(olTimer);
  const p=st.pending&&!st.pending.failed?st.pending:null;code.hidden=!p;if(p){$("olc").textContent=p.code;$("olurl").textContent=p.url.replace(/^https?:\/\//,"");$("olurl").href=p.url;olTimer=setTimeout(olCheck,3000)}
  b.hidden=!st.configured;b.textContent=st.connected?"Disconnect":p?"Cancel":"Connect";b.classList.toggle("warn",!!st.connected);
  $("olnote").textContent=msg||(st.connected?`Connected${st.account?` as ${st.account}`:""}. Orion reads your inbox when you ask, and sends only after you press Approve`
    :p?"Waiting for you to sign in…":st.pending?.failed?OL_NOTE[st.pending.failed]:st.configured?"Read and answer your Hotmail. Nothing is sent without your OK":OL_NOTE[st.reason]||OL_NOTE["not-configured"])}
async function olCheck(){const was=OL.connected,st=await OL.status();olUI(st);if(was!==OL.connected)onChange();if(st.connected&&!was&&mailOpen())closeMail()}
$("olbtn").onclick=async()=>{const st=OL.state,b=$("olbtn");b.disabled=true;
  if(st.connected||(st.pending&&!st.pending.failed)){await OL.disconnect();if(mailOpen())closeMail();await olCheck()}
  else{olUI(st,"Asking Microsoft for a code…");const r=await OL.connect();if(!r.ok)olUI(st,OL_NOTE[r.reason]||OL_NOTE.default);else await olCheck()}
  b.disabled=false};
$("olcopy").onclick=async()=>{try{await navigator.clipboard.writeText($("olc").textContent);$("olcopy").textContent="Copied"}catch{$("olcopy").textContent="Select it"}setTimeout(()=>$("olcopy").textContent="Copy code",1600)};
olCheck();
}
