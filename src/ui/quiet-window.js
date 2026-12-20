/* The Quiet window (20 Dec, the user's wish): with Quiet on, the conversation is written in a frosted window above the
 * message box, Orion's answers staying there and the window scrolling as it goes, until Quiet is turned off (the button
 * again, ✕, Escape, "talk to me again" or "close it"). Each time Quiet is turned on the window starts clean: only what is
 * said from then on shows (the whole history is still in the conversation drawer).
 *
 * createQuietWindow({ el, esc, onClose }) → { open(from), close(), isOpen(), render(msgs) }
 *   from: the index in msgs the window starts at; render(msgs) redraws from there (renders only, no logic). */
export function createQuietWindow({ el, esc, onClose = () => {} }) {
  let from = -1;
  const list = () => el.querySelector(".qlist");
  el.addEventListener("click", (e) => { if (e.target.closest("[data-qw=close]")) onClose(); });

  function render(msgs) {
    if (from < 0) return;
    const items = msgs.slice(from).map((m) => {
      if (m.w === "me" && m.t) return `<div class="qm me">${esc(m.t)}</div>`;
      if (m.w === "or" && (m.t || m.done === false)) return `<div class="qm or">${esc(m.t)}${m.done === false ? '<i class="qdots" aria-hidden="true"></i>' : ""}${m.stopped ? "<em> Stopped</em>" : ""}</div>`;
      if (m.w === "ask") return `<div class="qm ask"><b>Needs your OK</b> ${esc(m.t)}${m.res ? ` <em>${esc(m.res)}</em>` : " <em>Type yes or no.</em>"}</div>`;
      return "";
    }).join("");
    const box = list(), atEnd = box.scrollHeight - box.scrollTop - box.clientHeight < 40;
    box.innerHTML = items || `<p class="qempty">Quiet: Orion answers here in text, without speaking.</p>`;
    if (atEnd) box.scrollTop = box.scrollHeight; // follows the conversation unless you have scrolled back to read
  }
  return {
    open(start, msgs = []) { from = start; el.hidden = false; list().scrollTop = 0; render(msgs); },
    close() { from = -1; el.hidden = true; list().innerHTML = ""; },
    isOpen: () => from >= 0,
    render,
  };
}
