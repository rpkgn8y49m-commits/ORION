/* The floating O (the Desktop view): puts it in the chosen corner at the chosen size, with its status chip and
 * the little message bubble beside it.
 *
 * placeFloatingO($, { corner, wsize }): corner is "br", "bl", "tr" or "tl"; wsize is the size setting. */
export function placeFloatingO($,{corner:c,wsize}){const fl=$("fl"),s=wsize*2.2,m=Math.max(8,22-wsize*.2);
  fl.style.cssText="";fl.style[c[0]==="b"?"bottom":"top"]=m+"px";fl.style[c[1]==="r"?"right":"left"]=m+"px";
  $("orbbtn").style.width=$("orbbtn").style.height=s+"px";
  const ch=$("chip");ch.style.left=ch.style.right="";ch.style[c[1]==="r"?"right":"left"]=(s-4)+"px";
  const b=$("bub");b.style.cssText="";b.style[c[0]==="b"?"bottom":"top"]=(s-6)+"px";b.style[c[1]==="r"?"right":"left"]=(s*.2)+"px"}
