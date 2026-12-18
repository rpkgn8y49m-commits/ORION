/* The backdrop renderer: two WebGL1 passes.
 *   1. soft pass: gas, cloud and satin, drawn at reduced scale into a texture
 *   2. sharp pass: stars, edges and detail at full resolution, sampling the soft layer
 * Rendering only: it is told what to draw and never reads settings or state itself. */
import SHADER_COMMON from "./shaders/common.js";
import SHADER_SOFT from "./shaders/soft.js";
import SHADER_SHARP from "./shaders/sharp.js";
import { THEMES } from "./themes.js";

const UNIFORMS = ["R", "OFF", "M", "T", "E", "TK", "BR", "SL", "KS", "DP", "TH", "ORB", "SC", "G", "FR", "FS", "IN", "MM", "MT", "MO", "AMB"];
/* Inside the O: how the backdrop looks within the ring. */
export const INSIDE = { shadow: 0, clear: 1, glow: 2, lens: 3, react: 4 };
const VERTEX = "attribute vec2 p;void main(){gl_Position=vec4(p,0.,1.);}";

/* Returns { draw(frame), lost }, or null when WebGL is not available.
 * 18 Dec: on the mini PC the graphics chip (shared with the model in LM Studio) can reset, and the browser then takes the
 * backdrop's WebGL away: every theme showed only the rings until Orion restarted. Now the page asks for it back
 * (preventDefault on webglcontextlost), draws nothing while it is gone (lost is true, so the page can show a plain
 * backdrop) and builds everything again when it returns. */
export function createBackdropRenderer(canvas, { onChange } = {}) {
  const gl = canvas.getContext("webgl", { antialias: false, alpha: false, powerPreference: "high-performance" });
  if (!gl) return null;
  let current = build(gl, canvas), lost = false;
  if (!current) return null;
  canvas.addEventListener("webglcontextlost", (e) => { e.preventDefault(); lost = true; console.warn("Orion: the backdrop's graphics were lost; asking for them back"); onChange?.(true); });
  canvas.addEventListener("webglcontextrestored", () => { current = build(gl, canvas); lost = !current; if (current) console.warn("Orion: the backdrop's graphics are back"); onChange?.(lost); });
  return {
    draw(o) { if (lost || !current || gl.isContextLost()) return; current(o); },
    get lost() { return lost || gl.isContextLost(); },
  };
}

function build(gl, canvas) {
  let ok = true;
  const program = (src) => {
    const shader = (type, text) => {
      const o = gl.createShader(type);
      gl.shaderSource(o, text); gl.compileShader(o);
      if (!gl.getShaderParameter(o, gl.COMPILE_STATUS)) { console.error(gl.getShaderInfoLog(o)); ok = false; }
      return o;
    };
    const p = gl.createProgram();
    gl.attachShader(p, shader(gl.VERTEX_SHADER, VERTEX));
    gl.attachShader(p, shader(gl.FRAGMENT_SHADER, SHADER_COMMON + src));
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) { console.error(gl.getProgramInfoLog(p)); ok = false; }
    const u = {};
    UNIFORMS.forEach((k) => (u[k] = gl.getUniformLocation(p, k)));
    return { p, u, a: gl.getAttribLocation(p, "p") };
  };
  const soft = program(SHADER_SOFT), sharp = program(SHADER_SHARP);
  if (!ok) return null;

  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  const tex = gl.createTexture(), fbo = gl.createFramebuffer();
  /* NASA's map of the Moon (Scientific Visualization Studio, CGI Moon Kit, from the Lunar Reconnaissance Orbiter; free to use), for the Christmas Eve moon */
  const mtex = gl.createTexture(); let moonOK = 0;
  { const img = new Image(); img.onload = () => { gl.bindTexture(gl.TEXTURE_2D, mtex); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, img);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE); moonOK = 1; };
    img.src = "assets/moon.jpg"; }
  let fw = 0, fh = 0;
  const size = (w, h) => {
    if (w === fw && h === fh) return;
    fw = w; fh = h;
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER].forEach((k) => gl.texParameteri(gl.TEXTURE_2D, k, gl.LINEAR));
    [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T].forEach((k) => gl.texParameteri(gl.TEXTURE_2D, k, gl.CLAMP_TO_EDGE));
    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
  };
  const use = (Q, o) => {
    gl.useProgram(Q.p); gl.enableVertexAttribArray(Q.a); gl.vertexAttribPointer(Q.a, 2, gl.FLOAT, false, 0, 0);
    const u = Q.u;
    gl.uniform1f(u.T, o.t); gl.uniform1f(u.E, o.e); gl.uniform1f(u.TK, o.tk); gl.uniform1f(u.BR, o.br || 0); gl.uniform1f(u.SL, o.sl); gl.uniform1f(u.IN, INSIDE[o.inside] ?? INSIDE.shadow);
    gl.uniform3f(u.SC, o.c[0] / 255, o.c[1] / 255, o.c[2] / 255); gl.uniform2f(u.M, o.mx, o.my);
    const mm = o.mm || [0, 0, 0, 0]; gl.uniform4f(u.MM, mm[0], mm[1], mm[2], mm[3]); gl.uniform1f(u.AMB, o.amb || 0);
    return u;
  };

  /* o: { W, H (CSS px), dq (screen scale), sq (soft scale), th (theme key), cx, cy, R (orb, CSS px),
   *      inside (a key of INSIDE), amb (little touches, 0..1), mm (dated moments, ui/moments.js), t (time), e (energy), tk (talk level), br (talk level, followed slowly: the scene brightens gently), sl (sleep), c (state colour), mx, my (pointer) } */
  function draw(o) {
    const T = THEMES[o.th], bw = Math.round(o.W * o.dq), bh = Math.round(o.H * o.dq);
    if (canvas.width !== bw || canvas.height !== bh) { canvas.width = bw; canvas.height = bh; }
    size(Math.max(1, Math.ceil(o.W)), Math.max(1, Math.ceil(o.H)));
    const sc = (T.soft || 0.5) * o.sq, fr = [0, 0, Math.max(1, Math.round(o.W * sc)), Math.max(1, Math.round(o.H * sc))];
    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo); gl.viewport(0, 0, fw, fh); gl.clearColor(0, 0, 0, 1); gl.clear(gl.COLOR_BUFFER_BIT);
    if (T.soft) {
      const u = use(soft, o);
      gl.viewport(0, 0, fr[2], fr[3]); gl.uniform2f(u.R, fr[2], fr[3]); gl.uniform2f(u.OFF, 0, 0);
      gl.uniform3f(u.ORB, o.cx * sc, (o.H - o.cy) * sc, o.R * sc);
      gl.uniform1i(u.TH, T.id); gl.uniform1f(u.KS, T.range); gl.uniform1f(u.DP, sc);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, bw, bh);
    const u = use(sharp, o);
    gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, mtex); gl.uniform1i(u.MT, 1); gl.uniform1f(u.MO, moonOK);
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, tex); gl.uniform1i(u.G, 0);
    gl.uniform2f(u.FS, fw, fh); gl.uniform1f(u.DP, o.dq);
    gl.uniform2f(u.R, bw, bh); gl.uniform2f(u.OFF, 0, 0); gl.uniform3f(u.ORB, o.cx * o.dq, (o.H - o.cy) * o.dq, o.R * o.dq);
    gl.uniform1i(u.TH, T.id); gl.uniform1f(u.KS, T.range);
    gl.uniform4f(u.FR, fr[0], fr[1], fr[2], fr[3]);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }
  return draw;
}
