/* Reading a photo or file you chose, in the browser. Photos are redrawn as JPEG no larger than
 * config.files.maxImageEdgePx on the long side (this also turns iPhone HEIC photos into JPEG where
 * the browser can open them, and keeps requests small); PDFs are read as they are; text as text.
 * Every file also gets a small thumbnail or none, for the screen and saved history.
 *
 * readFile(file, kind, config) → { name, kind, type, data? (base64), text?, thumb? }
 * Throws if the browser can't open the file. */

const asDataURL = (blob) => new Promise((ok, fail) => { const r = new FileReader(); r.onload = () => ok(r.result); r.onerror = () => fail(r.error); r.readAsDataURL(blob); });
const base64 = (url) => url.slice(url.indexOf(",") + 1);

async function openImage(file) {
  if (globalThis.createImageBitmap) { try { return await createImageBitmap(file); } catch { /* try an <img> instead */ } }
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    return img;
  } finally { setTimeout(() => URL.revokeObjectURL(url), 0); }
}

function draw(img, edge, quality) {
  const w = img.width, h = img.height, k = Math.min(1, edge / Math.max(w, h));
  const cv = document.createElement("canvas");
  cv.width = Math.max(1, Math.round(w * k)); cv.height = Math.max(1, Math.round(h * k));
  const x = cv.getContext("2d");
  x.fillStyle = "#fff"; x.fillRect(0, 0, cv.width, cv.height); // transparent PNGs on white, not black
  x.drawImage(img, 0, 0, cv.width, cv.height);
  return cv.toDataURL("image/jpeg", quality);
}

export async function readFile(file, kind, config) {
  const name = file.name || (kind === "image" ? "Photo" : "File");
  if (kind === "image") {
    const img = await openImage(file);
    const out = { name, kind, type: "image/jpeg", data: base64(draw(img, config.files.maxImageEdgePx, .86)), thumb: draw(img, config.files.thumbPx, .7) };
    img.close?.();
    return out;
  }
  if (kind === "pdf") return { name, kind, type: "application/pdf", data: base64(await asDataURL(file)) };
  return { name, kind, type: "text/plain", text: await file.text() };
}
