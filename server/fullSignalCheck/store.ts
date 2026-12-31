import fs from "fs/promises";
import path from "path";
import crypto from "crypto";
import { dataDir, FULL_SIGNAL_CHECK_CENTS, FULL_SIGNAL_CHECK_CURRENCY, FULL_SIGNAL_OFFER } from "./config";

export type OrderStatus = "pending" | "paid" | "fulfilling" | "fulfilled" | "rejected";

export type FullOrder = {
  orderId: string;
  attemptId: string;
  token: string;
  status: OrderStatus;
  offer: typeof FULL_SIGNAL_OFFER;
  amount: typeof FULL_SIGNAL_CHECK_CENTS;
  currency: typeof FULL_SIGNAL_CHECK_CURRENCY;
  name: string;
  email: string;
  businessName: string;
  website: string;
  industry: string;
  question: string;
  paymentIntentId: string;
  paymentMethodTypes?: string[];
  clientSecret: string;
  createdAt: string;
  updatedAt: string;
  paidAt?: string;
  emailSentAt?: string;
  emailMessageId?: string;
  synthesisMode?: "ollama" | "deterministic_fallback";
  ollamaRetryable?: boolean;
  ollamaError?: string;
  pdfSource?: "pdf-service" | "chromium" | "local";
  fulfillmentError?: string;
  rejectedReason?: string;
};

const ORDER_ID = /^sc_[a-f0-9]{24}$/;
const TOKEN = /^[A-Za-z0-9_-]{20,128}$/;
const PI = /^pi_[A-Za-z0-9_]+$/;
const ATTEMPT = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function newOrderId() {
  return "sc_" + crypto.randomBytes(12).toString("hex");
}
export function newReportToken() {
  return crypto.randomBytes(32).toString("base64url");
}

function root() {
  return dataDir();
}
function orderPath(orderId: string) {
  if (!ORDER_ID.test(orderId)) throw new Error("bad_order_id");
  return path.join(root(), "orders", `${orderId}.json`);
}
function indexPath(kind: "by-payment-intent" | "by-token" | "by-attempt", id: string) {
  return path.join(root(), kind, id);
}

async function writeAtomic(file: string, data: unknown) {
  await fs.mkdir(path.dirname(file), { recursive: true, mode: 0o700 });
  const tmp = `${file}.${process.pid}.${crypto.randomBytes(4).toString("hex")}.tmp`;
  await fs.writeFile(tmp, JSON.stringify(data), { mode: 0o600 });
  await fs.rename(tmp, file);
}

export async function saveOrder(order: FullOrder): Promise<void> {
  if (!PI.test(order.paymentIntentId)) throw new Error("bad_payment_intent");
  if (!TOKEN.test(order.token)) throw new Error("bad_token");
  await writeAtomic(orderPath(order.orderId), order);
  await fs.mkdir(path.join(root(), "by-payment-intent"), { recursive: true, mode: 0o700 });
  await fs.mkdir(path.join(root(), "by-token"), { recursive: true, mode: 0o700 });
  await fs.writeFile(indexPath("by-payment-intent", order.paymentIntentId), order.orderId, { mode: 0o600 });
  await fs.writeFile(indexPath("by-token", order.token), order.orderId, { mode: 0o600 });
  if (ATTEMPT.test(order.attemptId)) {
    await fs.mkdir(path.join(root(), "by-attempt"), { recursive: true, mode: 0o700 });
    await fs.writeFile(indexPath("by-attempt", order.attemptId), order.orderId, { mode: 0o600 });
  }
}

export async function readOrder(orderId: string): Promise<FullOrder | null> {
  try {
    const raw = await fs.readFile(orderPath(orderId), "utf8");
    const order = JSON.parse(raw) as FullOrder;
    if (order.orderId !== orderId || order.offer !== FULL_SIGNAL_OFFER) return null;
    return order;
  } catch { return null; }
}

async function readIndex(kind: "by-payment-intent" | "by-token" | "by-attempt", id: string, pattern: RegExp) {
  if (!pattern.test(id)) return null;
  try {
    const orderId = (await fs.readFile(indexPath(kind, id), "utf8")).trim();
    return readOrder(orderId);
  } catch { return null; }
}

export function readOrderByPaymentIntent(paymentIntentId: string) {
  return readIndex("by-payment-intent", paymentIntentId, PI);
}
export function readOrderByToken(token: string) {
  return readIndex("by-token", token, TOKEN);
}
export function readOrderByAttempt(attemptId: string) {
  return readIndex("by-attempt", attemptId, ATTEMPT);
}

export async function updateOrder(orderId: string, patch: Partial<FullOrder>): Promise<FullOrder> {
  const current = await readOrder(orderId);
  if (!current) throw new Error("missing_order");
  const next: FullOrder = { ...current, updatedAt: new Date().toISOString() };
  for (const [key, value] of Object.entries(patch)) {
    if (value !== undefined) (next as Record<string, unknown>)[key] = value;
  }
  await writeAtomic(orderPath(orderId), next);
  return next;
}

export function reportDirectory(token: string) {
  if (!TOKEN.test(token)) throw new Error("bad_token");
  const rootDir = path.resolve(root(), "reports");
  const dir = path.resolve(rootDir, token);
  if (dir !== rootDir && !dir.startsWith(rootDir + path.sep)) throw new Error("bad_token");
  return dir;
}

export async function writeReportFiles(token: string, files: { html: string; pdf: Buffer; json: unknown }) {
  const dir = reportDirectory(token);
  await fs.mkdir(dir, { recursive: true, mode: 0o700 });
  await fs.writeFile(path.join(dir, "report.html"), files.html, { mode: 0o600 });
  await fs.writeFile(path.join(dir, "report.pdf"), files.pdf, { mode: 0o600 });
  await writeAtomic(path.join(dir, "report.json"), files.json);
}

export async function readReportFiles(token: string): Promise<{ html: string; pdf: Buffer; json: unknown } | null> {
  try {
    const dir = reportDirectory(token);
    const [html, pdf, jsonRaw] = await Promise.all([
      fs.readFile(path.join(dir, "report.html"), "utf8"),
      fs.readFile(path.join(dir, "report.pdf")),
      fs.readFile(path.join(dir, "report.json"), "utf8"),
    ]);
    return { html, pdf, json: JSON.parse(jsonRaw) };
  } catch { return null; }
}

export function sentMarkerPath(paymentIntentId: string) {
  if (!PI.test(paymentIntentId)) throw new Error("bad_payment_intent");
  return path.join(root(), "sent", `${paymentIntentId}.json`);
}

export function lockPath(paymentIntentId: string) {
  if (!PI.test(paymentIntentId)) throw new Error("bad_payment_intent");
  return path.join(root(), "locks", `${paymentIntentId}.lock`);
}

async function exclusiveCreate(file: string, body: string): Promise<boolean> {
  await fs.mkdir(path.dirname(file), { recursive: true, mode: 0o700 });
  try {
    const fh = await fs.open(file, "wx", 0o600);
    await fh.writeFile(body);
    await fh.close();
    return true;
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code === "EEXIST") return false;
    throw err;
  }
}

export async function claimFulfillmentLock(paymentIntentId: string, staleMs = 3 * 60 * 1000): Promise<"claimed" | "busy"> {
  const file = lockPath(paymentIntentId);
  if (await exclusiveCreate(file, JSON.stringify({ at: Date.now(), pid: process.pid }))) return "claimed";
  try {
    const st = await fs.stat(file);
    if (Date.now() - st.mtimeMs > staleMs) {
      await fs.rm(file, { force: true });
      if (await exclusiveCreate(file, JSON.stringify({ at: Date.now(), pid: process.pid, stolen: true }))) return "claimed";
    }
  } catch { /* stay busy */ }
  return "busy";
}

export async function releaseFulfillmentLock(paymentIntentId: string) {
  await fs.rm(lockPath(paymentIntentId), { force: true }).catch(() => undefined);
}
