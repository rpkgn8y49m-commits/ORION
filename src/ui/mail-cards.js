/* Email and messages as cards round Orion (moved out of app-legacy.js, 17 Dec; nothing changed). Samples until Outlook is
 * connected (connectors/mail.js, connectors/outlook.js). The set orbits Orion like the briefing (ui/card-orbit.js); tapping a
 * card reads it; once Orion has read one and rested config.ui.cardsFadeAfterMs, the set fades away by itself.
 * createMailCards(deps) → { show, close, focus, mailbox, fadeAfterRead, prepareSend, sendMail, orbit, kind, OL }
 * deps: $, esc, config, machine, mail (sample source), outlook, findItem, brief, closeLists(), setCards(cards),
 *       closeBriefing(), placeCards(), syncOrbit(), send(text), onOpen(kind | null) */
import { createCardOrbit } from "./card-orbit.js";

export function createMailCards({ $, esc, config, machine, mail: MAIL, outlook: OL, findItem, brief, closeLists, setCards, closeBriefing, placeCards, syncOrbit, send, onOpen }) {
  const LW = { close: closeLists };
  let setOpen=null,setOrbit=null,setList=[],setSample=true;const open=k=>{setOpen=k;onOpen(k)};
  const setCard=(kind,m)=>`<article class="pn ${kind}${m.important?" imp":""}" tabindex="0" data-id="${esc(m.id)}"><h3><span>${esc(m.from)}</span><i class="at">${esc(m.at)}</i></h3>`+
    (kind==="mail"?`<div class="subj">${esc(m.subject)}</div><p>${esc(m.gist)}</p>`:`<p class="say">${esc(m.body)}</p>`)+(setSample?`<small class="smp">Sample</small>`:"")+`</article>`;
  function showSet(kind,items,sample=true){LW.close();setSample=sample;setCards([]);fadeArmed=false;clearTimeout(fadeTimer);$("mailp").classList.remove("fading");closeBriefing();
    closeSet();const box=$("mailp"),cols=box.querySelectorAll(".col");setList=items;
    cols[0].innerHTML=items.filter((_,i)=>i%2===0).map(m=>setCard(kind,m)).join("");cols[1].innerHTML=items.filter((_,i)=>i%2===1).map(m=>setCard(kind,m)).join("");
    box.setAttribute("aria-label",kind==="mail"?"Your email":"Your messages");box.classList.add("open");open(kind);placeCards();
    const order=items.map(m=>box.querySelector(`[data-id="${CSS.escape(m.id)}"]`));order.forEach((c,i)=>{if(c)c.style.order=i});
    setOrbit=createCardOrbit({box,stage:$("stage"),cards:order,reduceMotion:()=>matchMedia("(prefers-reduced-motion: reduce)").matches});syncOrbit()}
  function closeSet(){fadeArmed=false;clearTimeout(fadeTimer);if(!setOpen)return;setOrbit?.close();setOrbit=null;open(null);$("mailp").classList.remove("open");syncOrbit()}
  function focusSet(id){const i=setList.findIndex(m=>m.id===id);if(i<0)return;$("mailp").querySelectorAll(".pn").forEach(c=>c.classList.toggle("sel",c.dataset.id===id));
    if(setOrbit?.on)setOrbit.focus(i);else $("mailp").querySelector(`[data-id="${CSS.escape(id)}"]`)?.scrollIntoView({block:"nearest",inline:"center",behavior:"smooth"})}
  $("mailp").onclick=e=>{const c=e.target.closest(".pn");if(!c||!setOpen)return;const m=setList.find(x=>x.id===c.dataset.id);if(m)send(`Read ${setOpen==="mail"?"the email":"the message"} from ${m.from}`)};
  /* for the email and message tools: show the cards, or open one */
  async function mailbox(kind,action,q={}){
    const live=kind==="mail"&&OL.connected;
    if(live){
      if(action==="list"){const r=await OL.list(q);if(!r.ok)return{available:false,reason:r.reason};const items=r.data.items;if(items.length)showSet(kind,items,false);return{available:true,sample:false,count:items.length,items:items.map(brief)}}
      let hit=setOpen===kind&&!setSample?findItem(setList,q):null;
      if(!hit){const r=await OL.list(q.from?{from:q.from}:{});if(!r.ok)return{available:false,reason:r.reason};hit=findItem(r.data.items,q)||(q.from&&r.data.items[0])||(!q.id&&!q.about&&setOpen===kind&&setList[0])||null;
        if(hit&&!(setOpen===kind&&!setSample&&setList.some(m=>m.id===hit.id)))showSet(kind,r.data.items,false)}
      if(!hit)return{available:true,sample:false,found:false};
      const o=await OL.open(hit.id);if(!o.ok)return{available:false,reason:o.reason};const m=o.data.item;focusSet(m.id);fadeAfterRead();return{available:true,sample:false,found:true,...brief(m),body:m.body}}
    if(action==="list"){const items=MAIL.list(kind,q);if(items.length)showSet(kind,items);return{available:true,sample:true,count:items.length,items:items.map(brief)}}
    let m=MAIL.open(kind,q);if(!m&&setOpen===kind)m=setList[0]||null;if(!m)return{available:true,sample:true,found:false};
    if(setOpen!==kind)showSet(kind,MAIL.list(kind));focusSet(m.id);fadeAfterRead();return{available:true,sample:true,found:true,...brief(m),body:m.body}}
  /* Once Orion has read one out, the cards fade away by themselves: after it has finished and rested a few
   * seconds (config.ui.cardsFadeAfterMs). Talking to it again (a reply, say) keeps them until it rests again. */
  let fadeArmed=false,fadeTimer=0;
  function fadeAfterRead(){fadeArmed=true;clearTimeout(fadeTimer)}
  function fadeSet(){fadeArmed=false;if(!setOpen)return;const box=$("mailp");
    if(matchMedia("(prefers-reduced-motion: reduce)").matches)return closeSet();
    box.classList.add("fading");setTimeout(()=>{box.classList.remove("fading");if(fadeArmed)return;closeSet()},900)}
  machine.on(({to})=>{clearTimeout(fadeTimer);if(fadeArmed&&setOpen&&to==="idle")fadeTimer=setTimeout(()=>{if(machine.state==="idle")fadeSet()},config.ui.cardsFadeAfterMs)});
  /* for send_message: before asking, find the real address (or the email being answered), so the question shows exactly where it goes */
  async function prepareSend(i){
    if(i.via==="text"||!OL.connected)return{input:i};
    if(i.reply_to){let m=setList.find(x=>x.id===i.reply_to);if(!m){const o=await OL.open(i.reply_to);if(!o.ok)return{error:"not-found",message:"I couldn't find the email to reply to"};m=o.data.item}
      const{address,...rest}=i;return{input:{...rest,to:m.from||i.to||"",...(m.address?{address:m.address}:{})}}}
    if(!i.to)return{error:"no-recipient",message:"Who should it go to?"};
    const r=await OL.resolve(i.to);if(!r.ok)return{error:r.reason==="not-connected"?"not-connected":"failed",message:"Couldn't look up the address"};
    if(!r.data.address)return{error:"no-address",message:`No email address found for ${i.to}. Say the address, or reply to one of their emails`};
    return{input:{...i,to:r.data.name||i.to,address:r.data.address}}}
  /* for send_message, after your OK: really send, through Outlook */
  async function sendMail(i){
    if(i.via==="text"||!OL.connected)return{sent:false,preview:true};
    const r=i.reply_to?await OL.reply({id:i.reply_to,text:i.text}):i.address?await OL.send({to:i.address,subject:i.subject,text:i.text}):{ok:false,reason:"no-address"};
    return r.ok?{sent:true,to:i.to,...(i.reply_to?{reply:true}:{})}:{sent:false,reason:r.reason}}
  return { show: showSet, close: closeSet, focus: focusSet, mailbox, fadeAfterRead, prepareSend, sendMail,
    get orbit() { return setOrbit; }, get kind() { return setOpen; }, get list() { return setList; } };
}
