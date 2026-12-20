/* Websites by voice (20 Dec, the user's wish): "Orion, take me to BBC News", "open YouTube". The page opens in its own
 * window beside Orion ("orion-web"), and "back to Orion" or "close it" closes it. A browser may refuse to open a window
 * that wasn't asked for with a tap (the hub's Edge is started with that allowed); then a button under the message box
 * opens it with one tap. createWebWindow({ notice, esc }) → { open(site) → { opened, tap }, close() → bool, get isOpen } */
export function createWebWindow({ notice, esc }) {
  let win = null;
  document.addEventListener("click", (e) => {
    const b = e.target.closest?.("[data-weburl]"); if (!b) return;
    win = window.open(b.dataset.weburl, "orion-web"); notice("");
  });
  return {
    open({ name, url }) {
      try { win = window.open(url, "orion-web"); } catch { win = null; }
      if (win) { try { win.focus(); } catch { /* another window */ } return { opened: true }; }
      notice(`Tap to open ${name}.`, ` <button type="button" class="nbtn" data-weburl="${esc(url)}">Open ${esc(name)}</button>`);
      return { opened: false, tap: true };
    },
    close() { if (win && !win.closed) { try { win.close(); } catch { /* not ours any more */ } win = null; return true; } win = null; return false; },
    get isOpen() { return !!win && !win.closed; },
  };
}
