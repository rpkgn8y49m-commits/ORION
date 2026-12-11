/* "Show me the last message" (agreed from the mock-up 11 Dec): a box under Orion with its last answer, Again and Copy.
 * Minimal no longer leaves the whole answer on screen after Orion speaks; this is how to see it.
 * createLastMessage({ el, onAgain, onShow }) → { show(text), close(), isOpen() }. Drawing only. */
export function createLastMessage({ el, onAgain = () => {}, onShow = () => {} }) {
  const p = el.querySelector("p"), copy = el.querySelector('[data-lb="copy"]');
  let text = "", copied = 0;
  const close = () => { el.hidden = true; };
  el.addEventListener("click", (e) => {
    const b = e.target.closest("[data-lb]"); if (!b) return;
    if (b.dataset.lb === "close") close();
    else if (b.dataset.lb === "again") onAgain(text);
    else if (b.dataset.lb === "copy") {
      navigator.clipboard?.writeText(text).then(() => {
        copy.textContent = "Copied"; clearTimeout(copied); copied = setTimeout(() => { copy.textContent = "Copy"; }, 1500);
      }, () => {});
    }
  });
  return {
    show(t) { text = String(t || ""); p.textContent = text; onShow(); el.hidden = false; },
    close,
    isOpen: () => !el.hidden,
  };
}
