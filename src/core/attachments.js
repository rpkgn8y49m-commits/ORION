/* Photos and files you add to a message: what Orion accepts, and what it says when it can't.
 * Pure rules, no DOM: platform/files.js reads the files, the screen shows them, ai-proxy.mjs turns
 * them into Claude content blocks. Privacy (CLAUDE.md): files go to the model only with the message
 * they were added to, never on Local, and saved history keeps only a name and a small thumbnail. */

const IMAGE = /^image\/(jpeg|png|gif|webp|heic|heif|avif|bmp)$/i;
const IMAGE_EXT = /\.(jpe?g|png|gif|webp|heic|heif|avif|bmp)$/i;
const TEXT_EXT = /\.(txt|md|markdown|csv|tsv|json|log|xml|ya?ml|html?|css|js|ts|py|ini|cfg)$/i;

/* "image", "pdf", "text", or null for a file Orion can't read. */
export function kindOf({ name = "", type = "" } = {}) {
  if (IMAGE.test(type) || (!type && IMAGE_EXT.test(name)) || /\.(heic|heif)$/i.test(name)) return "image";
  if (type === "application/pdf" || /\.pdf$/i.test(name)) return "pdf";
  if (/^text\//i.test(type) || type === "application/json" || TEXT_EXT.test(name)) return "text";
  return null;
}

/* Which of the chosen files can be added, given how many are already waiting, and what to say
 * about the rest. files: [{ name, type, size }]. */
export function checkFiles(files, waiting, config) {
  const { maxCount, maxPdfBytes, maxTextBytes, maxImageBytes } = config.files;
  const accept = [], problems = [];
  let room = maxCount - waiting;
  for (const f of files) {
    const kind = kindOf(f), name = f.name || "That file";
    if (!kind) { problems.push(ATTACH_MESSAGES.type(name)); continue; }
    const limit = kind === "pdf" ? maxPdfBytes : kind === "text" ? maxTextBytes : maxImageBytes;
    if (f.size > limit) { problems.push(ATTACH_MESSAGES.size(name, limit)); continue; }
    if (room <= 0) { problems.push(ATTACH_MESSAGES.count(maxCount)); break; }
    room--;
    accept.push({ file: f, kind });
  }
  return { accept, problems };
}

/* What saved history keeps of a file: its name, kind and a small thumbnail, never the file itself. */
export const historyEntry = (f) => ({ n: f.name, k: f.kind, ...(f.thumb ? { th: f.thumb } : {}) });

const mb = (bytes) => `${Math.round(bytes / 1e6)} MB`;
export const ATTACH_MESSAGES = {
  type: (name) => `${name} can't be read. Photos, PDFs and text files work.`,
  size: (name, limit) => `${name} is too big. The limit is ${mb(limit)}.`,
  count: (n) => `Up to ${n} files with one message.`,
  unreadable: (name) => `${name} couldn't be opened in this browser. Try saving it as a JPEG or PNG.`,
  local: "On Local nothing leaves this machine, and reading photos and files needs Claude for now. Switch the brain to Hybrid or Cloud in the Control Centre, or remove the files. Private reading comes with the mini PC.",
};
