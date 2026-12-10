/* The cloud brain, page side: sends the conversation to the Orion server (config.ai.endpoints.cloud),
 * which holds the key and asks Claude, and reads back Orion events, one JSON object per line.
 * The page never sees a key and never talks to Claude directly. */

export function createCloudBackend({ fetchImpl = (...a) => globalThis.fetch(...a) } = {}) {
  return {
    name: "cloud",
    needsNetwork: true,
    async *ask({ system, messages, depth, tools = [], web = false, models = {}, signal, config }) {
      let res;
      try {
        res = await fetchImpl(config.ai.endpoints.cloud, {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ system, messages, depth, tools, ...(models.cloud ? { model: models.cloud } : {}), ...(web ? { web: true } : {}) }),
          signal,
        });
      } catch (e) {
        if (signal?.aborted) throw e;
        yield { type: "error", reason: "no-server" }; // the Orion server is not running
        return;
      }
      if (!res.ok) {
        let body = {};
        try { body = await res.json(); } catch { /* not JSON */ }
        yield { type: "error", reason: body.reason || (res.status === 404 ? "no-server" : "default") };
        return;
      }
      const reader = res.body.getReader(), dec = new TextDecoder();
      let buf = "";
      for (;;) {
        const { value, done } = await reader.read();
        buf += dec.decode(value || new Uint8Array(), { stream: !done });
        let nl;
        while ((nl = buf.indexOf("\n")) >= 0) {
          const line = buf.slice(0, nl).trim();
          buf = buf.slice(nl + 1);
          if (!line) continue;
          let ev;
          try { ev = JSON.parse(line); } catch { continue; }
          yield ev;
          if (ev.type === "done" || ev.type === "error") return;
        }
        if (done) break;
      }
      yield { type: "error", reason: "default", message: "The server stopped before the answer finished" };
    },
  };
}
