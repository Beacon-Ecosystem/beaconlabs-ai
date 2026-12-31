import fs from "fs/promises";
import path from "path";
import { auditSite, type AuditDeps } from "./audit";
import { signalAlert } from "../signalCheckAlerts";
import { deliverEmail, buildFullReportEmail, type OutboundMail, type SendResult } from "./email";
import { buildDeterministicReport, type FullReport } from "./report";
import { composeReportHtml, renderReportHtml, renderReportPdf } from "./render";
import { applySynthesis } from "./synthesize";
import {
  claimFulfillmentLock, readOrder, readReportFiles, releaseFulfillmentLock, sentMarkerPath, updateOrder, writeReportFiles,
} from "./store";
import { FULL_SIGNAL_CHECK_CENTS, FULL_SIGNAL_OFFER } from "./config";

export type FulfillDeps = {
  fetchPage?: AuditDeps["fetchPage"];
  synthesize?: (report: FullReport) => Promise<FullReport>;
  renderPdf?: (report: FullReport, html: string) => Promise<{ pdf: Buffer; source: "pdf-service" | "local" }>;
  sendMail?: (mail: OutboundMail) => Promise<SendResult>;
  now?: () => Date;
};

export type FulfillOutcome = { ok: boolean; status: number; duplicate: boolean; reason: string };

async function readSent(paymentIntentId: string): Promise<{ at: string; messageId: string } | null> {
  try { return JSON.parse(await fs.readFile(sentMarkerPath(paymentIntentId), "utf8")) as { at: string; messageId: string }; }
  catch { return null; }
}

async function markSent(paymentIntentId: string, messageId: string) {
  const file = sentMarkerPath(paymentIntentId);
  await fs.mkdir(path.dirname(file), { recursive: true, mode: 0o700 });
  const body = JSON.stringify({ at: new Date().toISOString(), messageId });
  try {
    const fh = await fs.open(file, "wx", 0o600);
    await fh.writeFile(body);
    await fh.close();
    return JSON.parse(body) as { at: string; messageId: string };
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code === "EEXIST") return readSent(paymentIntentId);
    throw err;
  }
}

export async function fulfillPaidOrder(orderId: string, deps: FulfillDeps = {}): Promise<FulfillOutcome> {
  const existing = await readOrder(orderId);
  if (!existing) return { ok: false, status: 404, duplicate: false, reason: "missing_order" };
  if (existing.emailSentAt) return { ok: true, status: 200, duplicate: true, reason: "already_sent" };
  if (existing.amount !== FULL_SIGNAL_CHECK_CENTS || existing.currency !== "usd" || existing.offer !== FULL_SIGNAL_OFFER) {
    await updateOrder(orderId, { status: "rejected", rejectedReason: "amount" });
    return { ok: true, status: 200, duplicate: false, reason: "rejected_order" };
  }
  const already = await readSent(existing.paymentIntentId);
  if (already) {
    await updateOrder(orderId, { status: "fulfilled", emailSentAt: already.at, emailMessageId: already.messageId });
    return { ok: true, status: 200, duplicate: true, reason: "already_sent" };
  }
  const claim = await claimFulfillmentLock(existing.paymentIntentId);
  if (claim === "busy") {
    const again = await readOrder(orderId);
    if (again?.emailSentAt) return { ok: true, status: 200, duplicate: true, reason: "already_sent" };
    return { ok: false, status: 500, duplicate: false, reason: "in_progress" };
  }
  let stage: "scan" | "send" = "scan";
  try {
    const fresh = await readOrder(orderId);
    if (!fresh) return { ok: false, status: 404, duplicate: false, reason: "missing_order" };
    if (fresh.emailSentAt) return { ok: true, status: 200, duplicate: true, reason: "already_sent" };
    const sentDuringWait = await readSent(fresh.paymentIntentId);
    if (sentDuringWait) {
      await updateOrder(orderId, { status: "fulfilled", emailSentAt: sentDuringWait.at, emailMessageId: sentDuringWait.messageId });
      return { ok: true, status: 200, duplicate: true, reason: "already_sent" };
    }
    await updateOrder(orderId, { status: "fulfilling", paidAt: fresh.paidAt || new Date().toISOString() });
    const stored = await readReportFiles(fresh.token);
    let report: FullReport;
    let pdfSource: "pdf-service" | "chromium" | "local";
    if (stored) {
      report = stored.json as FullReport;
      pdfSource = report.pdfSource || "local";
    } else {
      const now = deps.now || (() => new Date());
      const audit = await auditSite(fresh.website, { fetchPage: deps.fetchPage, now });
      if (!audit.homepage?.ok) {
        await signalAlert("full:" + orderId + ":scan", "Beacon Labs Signal Check alert: the website scan failed for paid $49 Full Signal Check order " + orderId + ". The report may be incomplete.");
      }
      const draft = buildDeterministicReport(audit, {
        name: fresh.name, businessName: fresh.businessName, website: fresh.website, industry: fresh.industry, question: fresh.question,
      }, now().toISOString());
      report = deps.synthesize ? await deps.synthesize(draft) : await applySynthesis(draft);
      const html = deps.renderPdf ? renderReportHtml(report) : await composeReportHtml(report);
      const rendered = deps.renderPdf ? await deps.renderPdf(report, html) : await renderReportPdf(report, html);
      pdfSource = rendered.source;
      report = { ...report, pdfSource };
      await writeReportFiles(fresh.token, { html, pdf: rendered.pdf, json: report });
    }
    await updateOrder(orderId, {
      synthesisMode: report.synthesisMode,
      ollamaRetryable: report.ollamaRetryable,
      ollamaError: report.ollamaError,
      pdfSource,
    });
    stage = "send";
    const mail = buildFullReportEmail(await readOrder(orderId).then((o) => o || fresh), report);
    const send = deps.sendMail ? await deps.sendMail(mail) : await deliverEmail(mail);
    if (!send.ok) {
      await updateOrder(orderId, { status: "paid", fulfillmentError: send.error || "email_failed" });
      await signalAlert("full:" + orderId + ":send", "Beacon Labs Signal Check alert: sending the paid $49 Full Signal Check email failed for order " + orderId + ".");
      return { ok: false, status: 500, duplicate: false, reason: "email_failed" };
    }
    const marker = await markSent(fresh.paymentIntentId, send.messageId);
    await updateOrder(orderId, {
      status: "fulfilled",
      emailSentAt: marker?.at || new Date().toISOString(),
      emailMessageId: marker?.messageId || send.messageId,
      fulfillmentError: undefined,
    });
    return { ok: true, status: 200, duplicate: false, reason: "fulfilled" };
  } catch (err) {
    console.error("[FullSignalCheck] fulfill failed:", err instanceof Error ? err.message : "error");
    await updateOrder(orderId, { status: "paid", fulfillmentError: "fulfillment_error" }).catch(() => undefined);
    await signalAlert("full:" + orderId + ":" + stage,
      "Beacon Labs Signal Check alert: " + (stage === "scan" ? "scanning or generating the report" : "sending the email") +
      " failed for paid $49 Full Signal Check order " + orderId + ".");
    return { ok: false, status: 500, duplicate: false, reason: "fulfillment_error" };
  } finally {
    await releaseFulfillmentLock(existing.paymentIntentId);
  }
}
