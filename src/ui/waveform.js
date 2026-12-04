/* The waveform in the lower third of the O while Orion listens and speaks: five styles, or off. */
import { rgba } from "./draw.js";
export const WAVES={bars:{n:"Mirrored bars",d:"Clean bars that open from the centre line"},silk:{n:"Silk lines",d:"Three soft lines weaving together"},stars:{n:"Star dots",d:"A row of stars that brighten with the voice"},spark:{n:"Spark burst",d:"A flat line that bursts in the middle"},spec:{n:"Spectrum",d:"Equaliser bars rising from a baseline"},off:{n:"Off",d:"No waveform"}};
export function drawWave(o,style,t,amp,c){const x=o.ctx,W=o.W,H=o.H,m=H/2;x.clearRect(0,0,W,H);if(style==="off"||!W)return;
  const lv=.07+amp*.93,env=u=>Math.sin(Math.PI*u)**1.3,nz=(i,k)=>Math.abs(Math.sin(i*.7+t*9)*.5+Math.sin(i*1.3-t*6.3)*.3+Math.sin(i*.23+t*3.1+k)*.2);
  if(style==="bars"){const N=Math.max(16,Math.floor(W/9)),w=W/N;x.lineCap="round";x.lineWidth=Math.max(2,w*.45);
    for(let i=0;i<N;i++){const u=(i+.5)/N,h=Math.max(1,env(u)*nz(i,0)*lv*m*.95);x.strokeStyle=rgba(c,.35+.65*env(u));x.beginPath();x.moveTo(u*W,m-h);x.lineTo(u*W,m+h);x.stroke()}}
  else if(style==="silk"){x.shadowColor=rgba(c,.8);x.shadowBlur=8;for(let k=0;k<3;k++){x.strokeStyle=k?rgba(c,.55-k*.15):"rgba(255,255,255,.9)";x.lineWidth=k?1.2:1.6;x.beginPath();
    for(let i=0;i<=80;i++){const u=i/80,y=m+Math.sin(u*(6+k*2)*Math.PI+t*(3+k*1.7)+k)*env(u)*lv*m*(.9-k*.2);i?x.lineTo(u*W,y):x.moveTo(u*W,y)}x.stroke()}x.shadowBlur=0}
  else if(style==="stars"){const N=Math.max(14,Math.floor(W/14));for(let i=0;i<N;i++){const u=(i+.5)/N,b=env(u)*nz(i,1)*lv,y=m+Math.sin(i*.8+t*4)*b*m*.5;
    x.fillStyle=rgba(c,.25+.75*b);x.beginPath();x.arc(u*W,y,1+b*3.2,0,6.283);x.fill();if(b>.35){x.fillStyle="rgba(255,255,255,.9)";x.beginPath();x.arc(u*W,y,1,0,6.283);x.fill()}}}
  else if(style==="spark"){x.shadowColor=rgba(c,.9);x.shadowBlur=6;x.strokeStyle="rgba(255,255,255,.9)";x.lineWidth=1.3;x.beginPath();
    for(let i=0;i<=160;i++){const u=i/160,bu=Math.exp(-(((u-.5)/.14)**2))+.45*Math.exp(-(((u-.24)/.06)**2))+.45*Math.exp(-(((u-.76)/.06)**2)),y=m+Math.sin(i*1.9+t*17)*Math.sin(i*.37-t*5)*bu*lv*m*.95;i?x.lineTo(u*W,y):x.moveTo(u*W,y)}x.stroke();x.shadowBlur=0;
    x.strokeStyle=rgba(c,.35);x.beginPath();x.moveTo(0,m);x.lineTo(W,m);x.stroke()}
  else if(style==="spec"){const N=Math.max(16,Math.floor(W/10)),w=W/N;for(let i=0;i<N;i++){const h=Math.max(2,(.2+.8*nz(i,2))*lv*H*.95),lg=x.createLinearGradient(0,H-h,0,H);lg.addColorStop(0,"rgba(255,255,255,.95)");lg.addColorStop(1,rgba(c,.25));x.fillStyle=lg;x.fillRect(i*w+w*.2,H-h,w*.6,h)}}
}
