/* Small drawing helpers shared by the O, the waveform and the previews. */
export const rgba=(c,a)=>`rgba(${c[0]|0},${c[1]|0},${c[2]|0},${a})`;
export const rnd=(a,b)=>a+Math.random()*(b-a);
export const lerp=(a,b,k)=>a+(b-a)*k;
/* A 2D canvas that keeps its pixels matched to its size on screen (up to 2× for sharp screens, or o.max if set).
 * o.fit() re-measures it, e.g. after o.max changes. */
export function fitCanvas(cv){const o={cv,ctx:cv.getContext("2d"),W:0,H:0,max:2};const fit=()=>{const d=Math.min(devicePixelRatio||1,o.max);o.W=cv.clientWidth;o.H=cv.clientHeight;const w=Math.max(1,Math.round(o.W*d)),h=Math.max(1,Math.round(o.H*d));if(cv.width===w&&cv.height===h)return;/* unchanged: resetting would blank it */cv.width=w;cv.height=h;o.ctx.setTransform(d,0,0,d,0,0)};o.fit=fit;o.ro=new ResizeObserver(fit);o.ro.observe(cv);fit();return o}
