import fs from "fs";
import os from "os";
import path from "path";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

const base = fs.mkdtempSync(path.join(os.tmpdir(), "signal-recovery-"));
process.env.SIGNAL_CHECK_DATA_DIR = path.join(base, "signal-check");
process.env.SIGNAL_CHECK_FREE_QUEUE_DIR = path.join(base, "free");
process.env.SIGNAL_ALERT_STATE_DIR = path.join(base, "alerts");
process.env.SLACK_BOT_TOKEN = "test-token";

const processMock = vi.hoisted(() => vi.fn());
vi.mock("./signalCheckReply", () => ({ processSignalCheck: processMock }));

import { recoverFreeSignalChecks, checkOverdueFreeSignalChecks } from "./signalCheckQueue";
import { startSignalAlerts, checkOverdueSignalOrders, signalAlert } from "./signalCheckAlerts";

function put(file: string, value: unknown) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, JSON.stringify(value));
}
const sent: any[] = [];
describe("durable free replies and alerts", () => {
  beforeAll(() => {
    vi.useFakeTimers({ toFake: ["setTimeout", "setInterval"] });
    vi.stubGlobal("fetch", vi.fn(async (_url: any, init: any) => {
      sent.push(JSON.parse(init.body));
      return new Response(JSON.stringify({ ok: true, ts: "1" }), { status: 200 });
    }));
  });
  afterAll(() => { vi.unstubAllGlobals(); vi.useRealTimers(); });

  it("recovers an interrupted free request once", async () => {
    processMock.mockResolvedValue({ stored: true, sent: true, mode: "first_read" });
    const now = new Date().toISOString();
    const file = path.join(base, "free", "interrupted.json");
    put(file, { id: "interrupted", submission: { website: "https://example.com" }, context: {}, createdAt: now, updatedAt: now, status: "processing", attempts: 1 });
    await recoverFreeSignalChecks();
    for (let i = 0; i < 20; i++) await new Promise(r => setImmediate(r));
    expect(JSON.parse(fs.readFileSync(file, "utf8")).status).toBe("done");
    await recoverFreeSignalChecks();
    expect(processMock).toHaveBeenCalledTimes(1);
  });

  it("alerts once for paid orders overdue by two hours and ignores unpaid or delivered orders", async () => {
    startSignalAlerts();
    const old = new Date(Date.now() - 3 * 3600 * 1000).toISOString();
    put(path.join(base, "signal-check", "orders", "late.json"), { orderId: "late", status: "paid", paidAt: old });
    put(path.join(base, "signal-check", "orders", "unpaid.json"), { orderId: "unpaid", status: "pending", createdAt: old });
    put(path.join(base, "signal-check", "orders", "sent.json"), { orderId: "sent", status: "fulfilled", paidAt: old, emailSentAt: old });
    put(path.join(base, "signal-check", "orders", "new.json"), { orderId: "new", status: "paid", paidAt: new Date().toISOString() });
    await checkOverdueSignalOrders();
    await checkOverdueSignalOrders();
    expect(sent).toHaveLength(1);
    expect(sent[0].channel).toBe("C0BNYDB7VQD");
    expect(sent[0].text).toContain("late");
    await checkOverdueFreeSignalChecks();
    expect(sent).toHaveLength(1);
    await signalAlert("x", "x");
    await signalAlert("x", "x");
    expect(sent).toHaveLength(2);
  });
});
