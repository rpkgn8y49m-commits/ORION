/* The weather on screen: the Weather card's forecast and symbol, Settings → General → Weather (find your town, use
 * where you are, forget it), and the get_weather tool's answer. The forecast itself comes from platform/weather.js.
 *
 * createWeatherView({ $, esc, config, settings, save, defaults }) → { WX, paintWeather(date), paintForecast(data),
 * wxUI(message), weatherFor(place) }. settings() gives the live settings; save() keeps them. */
import { createWeather, hereNow, roundPlace, hasPlace } from "../platform/weather.js";
import { conditionOf, isNight, weatherIcon } from "./weather-icons.js";
export function createWeatherView({$,esc,config,settings,save,defaults}){
/* the weather symbol beside the temperature: from the description, with the moon at night */
const paintWeather=d=>{const el=$("wxi"),live=WX.last&&hasPlace(settings().wx);if(el)el.innerHTML=weatherIcon(conditionOf(live?WX.last.cond:$("wxd").textContent),live?!WX.last.day:isNight(d,{from:config.ui.nightFromHour,to:config.ui.nightToHour}))};
const WX=createWeather({config}),WX_SAMPLE={t:$("wxt").textContent,d:$("wxd").textContent};
const WX_NOTE={"no-server":"The weather needs the Orion server on your Mac (npm run dev)",busy:"The weather service is busy. Try again in a little while",denied:"Location was turned down. Type your town instead",
  "no-location":"Your Mac didn't give a location. In System Settings → Privacy & Security → Location Services, turn on Google Chrome, then quit Chrome and open it again. Or just type your town","not-found":"No town by that name. Try adding the county or country",default:"Couldn't reach the weather service. Try again in a little while"};
function paintForecast(d){if(d){$("wxt").textContent=`${d.temp}°`;$("wxd").textContent=d.line}else{$("wxt").textContent=WX_SAMPLE.t;$("wxd").textContent=WX_SAMPLE.d}
  $("wxh").textContent=d&&settings().wx.name&&settings().wx.name!=="Your location"?`Weather · ${settings().wx.name}`:"Weather";paintWeather(new Date())}
async function refreshWeather(force){if(!hasPlace(settings().wx))return;const r=await WX.forecast(settings().wx,{force});if(r.ok)paintForecast(r.data);return r}
let wxPicks=[];
function wxUI(msg){const on=hasPlace(settings().wx);$("wxforget").hidden=!on;if(on&&document.activeElement!==$("wxtown"))$("wxtown").value=settings().wx.name!=="Your location"?settings().wx.name:"";
  $("wxnote").textContent=msg||(on?`Showing ${settings().wx.name==="Your location"?"where you are":settings().wx.name}. Only a rough location (about 1 km) is sent, to Open-Meteo`:"Your town, for the weather card and questions about the weather. Only a rough location (about 1 km) is sent, to Open-Meteo")}
async function setPlace(p){settings().wx=roundPlace(p);save();$("wxpick").hidden=true;wxUI();const r=await refreshWeather(true);if(r&&!r.ok)wxUI(WX_NOTE[r.reason]||WX_NOTE.default)}
async function findTown(){const q=$("wxtown").value.trim();if(!q)return;$("wxfind").disabled=true;wxUI("Looking…");const r=await WX.find(q);$("wxfind").disabled=false;
  if(!r.ok)return wxUI(WX_NOTE[r.reason]||WX_NOTE.default);if(!r.places.length)return wxUI(WX_NOTE["not-found"]);
  if(r.places.length===1)return setPlace(r.places[0]);wxPicks=r.places;
  $("wxsel").innerHTML=`<option value="">Pick one</option>`+r.places.map((p,i)=>`<option value="${i}">${esc(p.name)}${p.area?", "+esc(p.area):""}</option>`).join("");$("wxpick").hidden=false;wxUI("Several places match. Pick yours below")}
$("wxfind").onclick=findTown;$("wxtown").onkeydown=e=>{if(e.key==="Enter"){e.preventDefault();findTown()}};
$("wxsel").onchange=e=>{const p=wxPicks[+e.target.value];if(e.target.value!==""&&p)setPlace(p)};
$("wxhere").onclick=async()=>{wxUI("Asking your browser…");const r=await hereNow();if(r.ok)setPlace(r.place);else wxUI(WX_NOTE[r.reason]||WX_NOTE.default)};
$("wxforget").onclick=()=>{settings().wx={...defaults};save();$("wxtown").value="";wxUI();paintForecast(null)};
/* for the get_weather tool: your town, or a named place (looked up, not saved) */
const HERE=/^(here|home|my (town|place|location|area)|(my |the )?(current|own) (location|town|place)|where i am|where i live|local|nearby|me|user'?s? (town|location))$/i;
async function weatherFor(place){let p=settings().wx;place=String(place||"").trim().replace(/[.?!]+$/,"");
  if(place&&(HERE.test(place)||(hasPlace(settings().wx)&&settings().wx.name&&place.toLowerCase()===settings().wx.name.toLowerCase())))place="";
  if(place){const f=await WX.find(place);if(!f.ok)return{available:false,reason:f.reason};if(!f.places.length)return{available:false,reason:"not-found",place};p=f.places[0]}
  else if(!hasPlace(p))return{available:false,reason:"no-place",fix:"Control Centre → General → Weather"};
  const r=place?await createWeather({config}).forecast(p):await WX.forecast(p);if(!r.ok)return{available:false,reason:r.reason};
  if(p===settings().wx)paintForecast(r.data);const{temp,cond,wind,low,high,rainIn,line,next}=r.data;
  return{available:true,place:p.name==="Your location"?"where you are":p.name,temp,cond,wind,low,high,rainIn,line,next}}
refreshWeather();setInterval(()=>refreshWeather(),config.weather.refreshMin*60000);
return {WX,paintWeather,paintForecast,wxUI,weatherFor}}
