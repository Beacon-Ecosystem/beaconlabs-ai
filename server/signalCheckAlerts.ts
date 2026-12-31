
import fs from "fs";
import path from "path";
import os from "os";
import crypto from "crypto";
import { dataDir } from "./fullSignalCheck/config";
import type { FullOrder } from "./fullSignalCheck/store";

export const SIGNAL_ALERT_CHANNEL = "C0BNYDB7VQD";
const OVERDUE_MS = 2 * 60 * 60 * 1000;
let enabled = false;

function stateDir() {
  if (process.env.SIGNAL_ALERT_STATE_DIR) return path.resolve(process.env.SIGNAL_ALERT_STATE_DIR);
  return path.join(path.dirname(dataDir()), "signal-alerts");
}

function token(): string {
  if (process.env.SLACK_BOT_TOKEN) return process.env.SLACK_BOT_TOKEN;
  const file = process.env.SIGNAL_SLACK_ENV_FILE || "/root/phoenix/phoenix.env";
  try {
    for (const line of fs.readFileSync(file, "utf8").split("\n")) {
      const m = line.match(/^\s*(?:export\s+)?SLACK_BOT_TOKEN\s*=\s*(.*?)\s*$/);
      if (m) return m[1].replace(/^(['"])(.*)\1$/, "$2");
    }
  } catch { /* reported by caller without exposing secrets */ }
  return "";
}

export type AlertResult = { ok: boolean; duplicate?: boolean; ts?: string; error?: string };

export async function sendSignalAlert(text: string): Promise<AlertResult> {
  const t = token();
  if (!t) return { ok: false, error: "slack_token_missing" };
  try {
    const res = await fetch("https://slack.com/api/chat.postMessage", {
      method: "POST",
      headers: { Authorization: "Bearer " + t, "Content-Type": "application/json; charset=utf-8" },
      body: JSON.stringify({ channel: SIGNAL_ALERT_CHANNEL, text, unfurl_links: false, unfurl_media: false }),
      signal: AbortSignal.timeout(10_000),
    });
    const j = await res.json() as { ok?: boolean; ts?: string; error?: string };
    return { ok: res.ok && j.ok === true, ts: j.ts, error: j.ok ? undefined : (j.error || "slack_http_" + res.status) };
  } catch {
    return { ok: false, error: "slack_unreachable" };
  }
}

type PendingAlert = { key: string; text: string; createdAt: string; sentAt?: string; ts?: string; lastError?: string };

function alertFile(key: string) {
  return path.join(stateDir(), crypto.createHash("sha256").update(key).digest("hex") + ".json");
}
export function writeJsonAtomic(file: string, value: unknown) {
  fs.mkdirSync(path.dirname(file), { recursive: true, mode: 0o700 });
  const tmp = file + "." + process.pid + "." + crypto.randomBytes(4).toString("hex") + ".tmp";
  fs.writeFileSync(tmp, JSON.stringify(value), { mode: 0o600 });
  fs.renameSync(tmp, file);
}

const inFlight = new Set<string>();
async function flushAlert(file: string): Promise<void> {
  if (inFlight.has(file)) return;
  inFlight.add(file);
  try {
    const a = JSON.parse(fs.readFileSync(file, "utf8")) as PendingAlert;
    if (a.sentAt) return;
    const r = await sendSignalAlert(a.text);
    if (r.ok) { a.sentAt = new Date().toISOString(); a.ts = r.ts; delete a.lastError; }
    else { a.lastError = r.error; }
    writeJsonAtomic(file, a);
    if (!r.ok) console.error("[SignalCheck] Slack alert failed:", r.error);
  } catch {
    console.error("[SignalCheck] Could not process Slack alert");
  } finally {
    inFlight.delete(file);
  }
}

/** One alert per key. Never throws, and never includes customer email addresses or private report links. */
export async function signalAlert(key: string, text: string): Promise<void> {
  if (!enabled) return;
  try {
    const file = alertFile(key);
    if (fs.existsSync(file)) {
      await flushAlert(file);
      return;
    }
    writeJsonAtomic(file, { key, text, createdAt: new Date().toISOString() } satisfies PendingAlert);
    await flushAlert(file);
  } catch {
    console.error("[SignalCheck] Could not save Slack alert");
  }
}

let running = false;
export async function checkOverdueSignalOrders(now = Date.now()): Promise<void> {
  const dir = path.join(dataDir(), "orders");
  let files: string[] = [];
  try { files = fs.readdirSync(dir); } catch { return; }
  for (const f of files) {
    if (!f.endsWith(".json")) continue;
    try {
      const o = JSON.parse(fs.readFileSync(path.join(dir, f), "utf8")) as FullOrder;
      if (o.emailSentAt || !o.paidAt) continue;
      if (!["paid", "fulfilling"].includes(o.status)) continue;
      if (now - Date.parse(o.paidAt) >= OVERDUE_MS) {
        await signalAlert("full:" + o.orderId + ":overdue",
          "Beacon Labs Signal Check alert: paid $49 Full Signal Check order " + o.orderId +
          " has not been delivered within 2 hours (status: " + o.status + "). It must be delivered within one business day.");
      }
    } catch { /* ignore unreadable records; other records are still checked */ }
  }
}

export function startSignalAlerts(extraChecks: (() => Promise<void>)[] = []) {
  enabled = true;
  const tick = async () => {
    if (running) return;
    running = true;
    try {
      await checkOverdueSignalOrders();
      for (const check of extraChecks) {
        try { await check(); } catch { console.error("[SignalCheck] monitoring check failed"); }
      }
      const dir = stateDir();
      if (fs.existsSync(dir)) {
        for (const f of fs.readdirSync(dir)) {
          if (f.endsWith(".json")) await flushAlert(path.join(dir, f));
        }
      }
    } finally { running = false; }
  };
  setTimeout(() => void tick(), 5_000).unref();
  setInterval(() => void tick(), 5 * 60 * 1000).unref();
}

export function freeQueueDir() {
  if (process.env.SIGNAL_CHECK_FREE_QUEUE_DIR) return path.resolve(process.env.SIGNAL_CHECK_FREE_QUEUE_DIR);
  if (process.env.NODE_ENV === "production") return "/var/lib/beaconlabs-ai/free-signal-check";
  return path.join(os.tmpdir(), "beaconlabs-ai-free-signal-check");
}
