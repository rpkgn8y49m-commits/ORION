/* The calculator window (core/calculator.js does the sums; Option B, approved): asked by voice, or tapped.
 *
 * createCalculatorWindow({ $, onShow }) → { isOpen(), close(), run(action, sum), now(text), wants(text) }.
 * wants(text): whether now(text) would answer it (nothing changes).
 * run is for the calculator tool: a sum, a step from the last answer, "open", "clear" or "close", and what Orion says.
 * now(text) answers a plain spoken sum at once ({ said }), or gives null. onShow() runs before it opens (the note
 * window closes). */
import { createCalculator, calcIntent, spokenSum, format as calcFormat } from "../core/calculator.js";
const cap1=t=>t?t[0].toUpperCase()+t.slice(1):t;
export function createCalculatorWindow({$,onShow=()=>{}}){
const CALC=createCalculator();let calcOpen=false,calcEntry="";
function paintCalc(){const last=CALC.tape.at(-1),r=$("calcres");$("calcsum").textContent=calcEntry||(last?last.shown:"");
  const big=calcEntry?(calcEntry.match(/[\d.]+%?$/)||[""])[0]||(last?calcFormat(last.value):"0"):last?calcFormat(last.value):"0";r.textContent=big;r.classList.toggle("long",big.length>8&&big.length<=12);r.classList.toggle("longer",big.length>12)}
function showCalc(){onShow();calcOpen=true;paintCalc();$("calcwin").hidden=false;document.body.classList.add("calcing")}
function closeCalc(){calcOpen=false;calcEntry="";$("calcwin").hidden=true;document.body.classList.remove("calcing")}
const CALC_WHY={"divide-by-zero":"I can't divide by zero.","negative-root":"There's no square root of a negative number here.","too-big":"That's too big for me to show.","not-a-sum":"I didn't catch the sum. Try something like 12 times 7."};
/* a sum, a step from the last answer, start again or close: the calculator shows it, and this is what Orion says */
function calcDo(action,sum=""){
  if(action==="close"){closeCalc();return {done:true,said:"Calculator closed."}}
  if(action==="open"){showCalc();return {done:true,said:"Here's the calculator. Tell me a sum."}}
  if(action==="clear"){CALC.clear();calcEntry="";showCalc();return {done:true,said:"Starting again."}}
  const r=CALC.run(sum);if(r.error){if(calcOpen)paintCalc();return {done:false,reason:r.error,said:CALC_WHY[r.error]||CALC_WHY["not-a-sum"]}}
  calcEntry="";showCalc();return {done:true,result:r.result,shown:r.shown,said:cap1(`${spokenSum(r.shown)} is ${r.result}.`)}}
const calcNow=t=>{const c=calcIntent(t,{open:calcOpen,value:CALC.value});if(!c)return null;const r=calcDo(c.do==="sum"?"calculate":c.do,t);return {said:r.said}};
/* the keys: tap a sum and press =; an operator first carries on from the answer */
document.querySelectorAll("#calcwin [data-ck]").forEach(b=>b.onclick=()=>{const k=b.dataset.ck;
  if(k==="ac"){CALC.clear();calcEntry=""}
  else if(k==="="){if(calcEntry){const r=CALC.run(calcEntry.replace(/×/g,"*").replace(/÷/g,"/").replace(/−/g,"-"));if(r.error){$("calcres").textContent="Error";calcEntry="";return}calcEntry=""}}
  else if(k==="neg"){const m=calcEntry.match(/(-?)([\d.]+)$/);if(m)calcEntry=calcEntry.slice(0,m.index)+(m[1]?"":"-")+m[2];else if(!calcEntry&&CALC.value!=null)calcEntry="× -1"}
  else if(/[+−×÷%]/.test(k)){if(k!=="%"&&!calcEntry&&CALC.value==null)return;calcEntry+=(k==="%"?"%":` ${k} `)}
  else calcEntry+=k;
  calcEntry=calcEntry.replace(/\s+/g," ").replace(/^ /,"");paintCalc()});
return {isOpen:()=>calcOpen,close:closeCalc,run:calcDo,now:calcNow,wants:t=>!!calcIntent(t,{open:calcOpen,value:CALC.value})}}
