import { spawn, type ChildProcess } from "child_process";
import fs from "fs/promises";
import os from "os";
import path from "path";
import zlib from "zlib";

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Detect a large, featureless trailing area using Chrome's 8-bit PNG output. */
export function screenshotLayout(png: Buffer): { action: "keep" | "crop" | "drop"; height: number } {
  try {
    if (png.length < 24 || png.toString("hex", 0, 8) !== "89504e470d0a1a0a") return { action: "drop", height: 0 };
    let width = 0, height = 0, depth = 0, type = 0, interlace = 0;
    const parts: Buffer[] = [];
    for (let off = 8; off + 12 <= png.length;) {
      const len = png.readUInt32BE(off);
      const name = png.toString("ascii", off + 4, off + 8);
      const data = png.subarray(off + 8, off + 8 + len);
      if (name === "IHDR") {
        width = data.readUInt32BE(0); height = data.readUInt32BE(4);
        depth = data[8]; type = data[9]; interlace = data[12];
      } else if (name === "IDAT") parts.push(data);
      else if (name === "IEND") break;
      off += len + 12;
    }
    if (!width || !height || depth !== 8 || interlace !== 0 || (type !== 2 && type !== 6 && type !== 0 && type !== 4)) {
      return { action: "drop", height: 0 };
    }
    const bpp = type === 6 ? 4 : type === 2 ? 3 : type === 4 ? 2 : 1;
    const raw = zlib.inflateSync(Buffer.concat(parts));
    const stride = width * bpp;
    let prev = Buffer.alloc(stride);
    let cur = Buffer.alloc(stride);
    const bandSize = 30;
    const bands = Math.ceil(height / bandSize);
    const detail = new Array<number>(bands).fill(0);
    const sampled = new Array<number>(bands).fill(0);
    for (let y = 0; y < height; y++) {
      const start = y * (stride + 1);
      const filter = raw[start];
      for (let x = 0; x < stride; x++) {
        const v = raw[start + 1 + x];
        const a = x >= bpp ? cur[x - bpp] : 0;
        const b = prev[x];
        const c = x >= bpp ? prev[x - bpp] : 0;
        let value = v;
        if (filter === 1) value += a;
        else if (filter === 2) value += b;
        else if (filter === 3) value += Math.floor((a + b) / 2);
        else if (filter === 4) {
          const p = a + b - c;
          const pa = Math.abs(p - a), pb = Math.abs(p - b), pc = Math.abs(p - c);
          value += pa <= pb && pa <= pc ? a : pb <= pc ? b : c;
        }
        cur[x] = value & 255;
      }
      if (y % 3 === 0) {
        const band = Math.floor(y / bandSize);
        for (let x = 4; x < width - 4; x += 4) {
          const i = x * bpp;
          let d = 0;
          for (let k = 0; k < Math.min(bpp, 3); k++) {
            d = Math.max(d, Math.abs(cur[i + k] - cur[i - 4 * bpp + k]), Math.abs(cur[i + k] - prev[i + k]));
          }
          sampled[band]++;
          if (d > 24) detail[band]++;
        }
      }
      const swap = prev; prev = cur; cur = swap;
    }
    const active = detail.map((d, i) => d >= Math.max(8, sampled[i] * 0.006));
    // Ignore a lone bottom border or cookie-banner edge when finding the main content area.
    let last = -1;
    for (let i = 0; i < bands; i++) {
      if (active[i]) last = i;
    }
    const activeCount = active.filter(Boolean).length;
    if (activeCount <= 2) return { action: "drop", height: 0 };
    const filled = Math.min(height, (last + 1) * bandSize);
    // Also handle a trailing area with only a tiny amount of incidental detail.
    let meaningfulLast = last;
    for (let i = 0; i < bands; i++) {
      if (!active[i]) continue;
      if (active.slice(i).filter(Boolean).length <= 1 && i > 0 && !active[i - 1]) {
        meaningfulLast = -1;
        for (let j = i - 1; j >= 0; j--) if (active[j]) { meaningfulLast = j; break; }
        break;
      }
    }
    const end = Math.min(height, (meaningfulLast + 1) * bandSize);
    if (height - end < height * 0.4) return { action: "keep", height: height || filled };
    if (end < height * 0.35 || active.slice(0, meaningfulLast + 1).filter(Boolean).length < 5) {
      return { action: "drop", height: 0 };
    }
    return { action: "crop", height: Math.min(height, end + 12) };
  } catch {
    return { action: "drop", height: 0 };
  }
}

const REVEAL = [
  "(async () => {",
  "const css = document.createElement('style');",
  "css.textContent = '*,*::before,*::after{animation-delay:0s!important;animation-duration:0s!important;animation-iteration-count:1!important;transition:none!important;scroll-behavior:auto!important}html{scroll-behavior:auto!important}';",
  "(document.head || document.documentElement).appendChild(css);",
  "for (const img of Array.from(document.images)) { if (img.loading === 'lazy') img.loading = 'eager'; }",
  "return true; })()",
].join("\n");

const FORCE_VISIBLE = [
  "(() => {",
  "const animated = new Set();",
  "try { for (const a of document.getAnimations()) { const t = a.effect && a.effect.target; if (t instanceof HTMLElement) animated.add(t); } } catch {}",
  "const all = Array.from(document.querySelectorAll('body *'));",
  "for (const el of all) {",
  " if (!(el instanceof HTMLElement || el instanceof SVGElement)) continue;",
  " const cs = getComputedStyle(el);",
  " if (cs.display === 'none') continue;",
  " if (el.hidden || el.matches('[aria-hidden=\"true\"],[role=\"dialog\"],[role=\"menu\"],dialog,[hidden]')) continue;",
  " const rect = el.getBoundingClientRect();",
  " if (rect.bottom < -100 || rect.top > window.innerHeight + 100) { if (!el.style.opacity && !el.style.transform) continue; }",
  " const inline = el.getAttribute('style') || '';",
  " const cls = typeof el.className === 'string' ? el.className : '';",
  " const marked = el.hasAttribute('data-aos') || el.hasAttribute('data-animate') || el.hasAttribute('data-animation') || el.hasAttribute('data-scroll') || el.hasAttribute('data-reveal') || /(^|[\\s_-])(animate|animation|animated|reveal|fade|fadein|fade-in|fade-up|wow|aos|motion|scroll-reveal)([\\s_-]|$)/i.test(cls) || /opacity|transform|translate/.test(inline) || (cs.animationName && cs.animationName !== 'none');",
  " if (!marked && !animated.has(el)) continue;",
  " el.style.setProperty('opacity','1','important');",
  " el.style.setProperty('transform','none','important');",
  " if (cs.visibility === 'hidden' && marked) el.style.setProperty('visibility','visible','important');",
  " if (cs.clipPath && cs.clipPath !== 'none' && marked) el.style.setProperty('clip-path','none','important');",
  "}",
  "return true; })()",
].join("\n");

export async function captureRenderedHomepage(
  bin: string,
  url: string,
  isPublic: (url: string) => boolean,
): Promise<string | null> {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), "beacon-shot-"));
  let child: ChildProcess | undefined;
  let ws: WebSocket | undefined;
  let timer: NodeJS.Timeout | undefined;
  const pending = new Map<number, { resolve: (v: any) => void; reject: (e: Error) => void }>();
  const rejectAll = () => {
    for (const p of pending.values()) p.reject(new Error("screenshot browser closed"));
    pending.clear();
  };
  try {
    child = spawn(bin, [
      "--headless=new", "--disable-gpu", "--no-sandbox", "--disable-dev-shm-usage", "--hide-scrollbars",
      "--no-first-run", "--no-default-browser-check", "--disable-extensions",
      "--force-prefers-reduced-motion", "--window-size=1280,900",
      "--remote-debugging-address=127.0.0.1", "--remote-debugging-port=0",
      "--user-data-dir=" + path.join(dir, "profile"), "about:blank",
    ], { detached: process.platform !== "win32", stdio: "ignore" });
    let spawnFailed = false;
    child.on("error", () => { spawnFailed = true; rejectAll(); });

    const work = async (): Promise<string | null> => {
      let port = 0;
      for (let i = 0; i < 100 && !spawnFailed; i++) {
        try {
          const active = await fs.readFile(path.join(dir, "profile", "DevToolsActivePort"), "utf8");
          port = Number(active.split("\n")[0]);
          if (port) break;
        } catch { /* browser is starting */ }
        await sleep(100);
      }
      if (!port) return null;
      const targets = await (await fetch("http://127.0.0.1:" + port + "/json/list", { signal: AbortSignal.timeout(3000) })).json() as any[];
      const target = targets.find((t) => t.type === "page");
      if (!target?.webSocketDebuggerUrl) return null;
      ws = new WebSocket(target.webSocketDebuggerUrl);
      await new Promise<void>((resolve, reject) => {
        ws!.addEventListener("open", () => resolve(), { once: true });
        ws!.addEventListener("error", () => reject(new Error("screenshot connection failed")), { once: true });
      });
      let seq = 0;
      let loaded = false;
      let lastActivity = Date.now();
      const inflight = new Set<string>();
      const send = (method: string, params: Record<string, unknown> = {}): Promise<any> => new Promise((resolve, reject) => {
        const id = ++seq;
        pending.set(id, { resolve, reject });
        try { ws!.send(JSON.stringify({ id, method, params })); }
        catch (e) { pending.delete(id); reject(e instanceof Error ? e : new Error("screenshot command failed")); }
      });
      ws.addEventListener("close", rejectAll);
      ws.addEventListener("message", (event) => {
        const m = JSON.parse(String(event.data));
        if (m.id) {
          const p = pending.get(m.id);
          if (p) { pending.delete(m.id); if (m.error) p.reject(new Error(m.error.message)); else p.resolve(m.result); }
          return;
        }
        const p = m.params || {};
        if (m.method === "Page.loadEventFired") { loaded = true; lastActivity = Date.now(); }
        else if (m.method === "Network.requestWillBeSent") {
          if (p.type !== "WebSocket" && p.type !== "EventSource") { inflight.add(p.requestId); lastActivity = Date.now(); }
        } else if (m.method === "Network.loadingFinished" || m.method === "Network.loadingFailed") {
          if (inflight.delete(p.requestId)) lastActivity = Date.now();
        } else if (m.method === "Fetch.requestPaused") {
          const requestUrl = String(p.request?.url || "");
          const allowed = requestUrl.startsWith("data:") || requestUrl.startsWith("blob:") || requestUrl === "about:blank" || isPublic(requestUrl);
          void send(allowed ? "Fetch.continueRequest" : "Fetch.failRequest",
            allowed ? { requestId: p.requestId } : { requestId: p.requestId, errorReason: "BlockedByClient" }).catch(() => undefined);
        } else if (m.method === "Page.javascriptDialogOpening") {
          void send("Page.handleJavaScriptDialog", { accept: false }).catch(() => undefined);
        }
      });
      const evaluate = async (expression: string): Promise<any> => {
        const r = await send("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true });
        if (r.exceptionDetails) throw new Error(r.exceptionDetails.text || "screenshot script failed");
        return r.result?.value;
      };
      const networkIdle = async (maxMs: number) => {
        const start = Date.now();
        while (Date.now() - start < maxMs) {
          if (loaded && Date.now() - start >= 700 && (inflight.size === 0 || Date.now() - start > 3500) && Date.now() - lastActivity >= 600) return;
          await sleep(100);
        }
      };

      await send("Page.enable");
      await send("Network.enable");
      await send("Runtime.enable");
      await send("Fetch.enable", { patterns: [{ urlPattern: "*", resourceType: "Document", requestStage: "Request" }] });
      await send("Emulation.setDeviceMetricsOverride", { width: 1280, height: 900, deviceScaleFactor: 1, mobile: false });
      await send("Emulation.setEmulatedMedia", { features: [{ name: "prefers-reduced-motion", value: "reduce" }] });
      await send("Network.setCacheDisabled", { cacheDisabled: true });
      const nav = await send("Page.navigate", { url });
      if (nav.errorText) return null;
      await networkIdle(9000);
      await evaluate("Promise.race([document.fonts ? document.fonts.ready.then(() => true) : true, new Promise(r => setTimeout(() => r(false), 3000))])");

      // Save CSS animation targets before disabling animations.
      await evaluate("window.__beaconAnimated = []; try { window.__beaconAnimated = document.getAnimations().map(a => a.effect && a.effect.target).filter(Boolean); } catch {} true");
      await evaluate(REVEAL);
      await evaluate([
        "(async () => {",
        "const pause = ms => new Promise(r => setTimeout(r, ms));",
        "for (let y = 0, i = 0; i < 10; i++) {",
        " y += Math.max(450, Math.floor(window.innerHeight * 0.8));",
        " window.scrollTo({top:y,left:0,behavior:'instant'});",
        " window.dispatchEvent(new Event('scroll'));",
        " await pause(120);",
        " if (y >= document.documentElement.scrollHeight) break;",
        "}",
        "window.scrollTo({top:0,left:0,behavior:'instant'});",
        "window.dispatchEvent(new Event('scroll'));",
        "await pause(200);",
        "await Promise.race([",
        " Promise.all(Array.from(document.images).filter(i => { const r=i.getBoundingClientRect(); return r.top < innerHeight && r.bottom > 0; }).map(i => i.complete ? true : new Promise(r => { i.addEventListener('load',r,{once:true}); i.addEventListener('error',r,{once:true}); }))),",
        " pause(2000)]);",
        "return true; })()",
      ].join("\n"));
      await networkIdle(2500);
      await evaluate("for (const el of (window.__beaconAnimated || [])) { if (el instanceof HTMLElement) el.setAttribute('data-beacon-capture-animated',''); } true");
      await evaluate(FORCE_VISIBLE);
      await evaluate([
        "for (const el of (window.__beaconAnimated || [])) { if (el instanceof HTMLElement || el instanceof SVGElement) { el.style.setProperty('opacity','1','important'); el.style.setProperty('transform','none','important'); } }",
        "window.scrollTo({top:0,left:0,behavior:'instant'});",
        "new Promise(r => { requestAnimationFrame(() => requestAnimationFrame(() => r(true))); setTimeout(() => r(true), 500); })",
      ].join("\n"));

      let buf: Buffer | null = null;
      for (let attempt = 0; attempt < 2; attempt++) {
        const shot = await send("Page.captureScreenshot", { format: "png", fromSurface: true, captureBeyondViewport: false });
        buf = Buffer.from(shot.data, "base64");
        if (screenshotLayout(buf).action === "keep") return "data:image/png;base64," + buf.toString("base64");
        if (attempt === 0) {
          await sleep(1000);
          await evaluate(FORCE_VISIBLE);
        }
      }
      if (!buf) return null;
      const layout = screenshotLayout(buf);
      if (layout.action === "crop") {
        const shot = await send("Page.captureScreenshot", {
          format: "png", fromSurface: true,
          clip: { x: 0, y: 0, width: 1280, height: layout.height, scale: 1 },
        });
        return "data:image/png;base64," + shot.data;
      }
      console.warn("[FullSignalCheck] Homepage screenshot omitted because it was mostly blank.");
      return null;
    };
    return await Promise.race([
      work(),
      new Promise<null>((resolve) => { timer = setTimeout(() => resolve(null), 30_000); }),
    ]);
  } catch (err) {
    console.warn("[FullSignalCheck] Homepage screenshot failed:", err instanceof Error ? err.message : "unknown");
    return null;
  } finally {
    if (timer) clearTimeout(timer);
    try { ws?.close(); } catch { /* already closed */ }
    rejectAll();
    if (child?.pid && child.exitCode === null) {
      try {
        if (process.platform !== "win32") process.kill(-child.pid, "SIGKILL");
        else child.kill("SIGKILL");
      } catch { try { child.kill("SIGKILL"); } catch { /* already exited */ } }
      await new Promise<void>((resolve) => {
        const t = setTimeout(resolve, 1000);
        child!.once("exit", () => { clearTimeout(t); resolve(); });
      });
    }
    await fs.rm(dir, { recursive: true, force: true, maxRetries: 3, retryDelay: 100 }).catch(() => undefined);
  }
}
