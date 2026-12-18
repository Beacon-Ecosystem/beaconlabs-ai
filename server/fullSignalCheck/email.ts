import { adminEmails, fromEmail, replyToEmail, reportLinks } from "./config";
import type { FullOrder } from "./store";
import type { FullReport } from "./report";

export type OutboundMail = {
  to: string;
  toName: string;
  bcc: string[];
  from: string;
  replyTo: string;
  subject: string;
  text: string;
  html: string;
};

export type SendResult = { ok: boolean; status: number; messageId: string; error?: string };

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

export function buildFullReportEmail(order: FullOrder, report: FullReport): OutboundMail {
  const links = reportLinks(order.token);
  const highlights = report.findings.filter((f) => f.severity !== "strength").slice(0, 5);
  const scores = report.scores.map((s) => `${s.label}: ${s.score}/100`).join("\n");
  const subject = `Your Full Signal Check for ${order.businessName}`;
  const text = [
    `Hello ${order.name.split(" ")[0] || "there"},`,
    "",
    `This is your receipt and your Full Signal Check for ${order.businessName}.`,
    `Amount paid: $49.00 USD`,
    `Order: ${order.orderId}`,
    `Website: ${order.website}`,
    "",
    "Signal scorecard",
    scores,
    "",
    report.executiveSummary,
    "",
    highlights.length ? "Where to look first" : "",
    ...highlights.map((h) => `- ${h.title}`),
    "",
    `Read the report: ${links.html}`,
    `Download the PDF: ${links.pdf}`,
    "",
    report.workingSessionNote,
    "",
    "Beacon Labs",
    "This message was sent because you bought a Full Signal Check at beaconlabs.ai/signal-check.",
  ].filter((line) => line !== undefined).join("\n");
  const html = `<div style="font-family:Georgia,serif;font-size:16px;line-height:1.55;color:#142027;max-width:560px">
    <p>Hello ${esc(order.name.split(" ")[0] || "there")},</p>
    <p>This is your receipt and your Full Signal Check for <strong>${esc(order.businessName)}</strong>.</p>
    <p>Amount paid: <strong>$49.00 USD</strong><br>Order: ${esc(order.orderId)}<br>Website: ${esc(order.website)}</p>
    <p>${esc(scores).replace(/\n/g, "<br>")}</p>
    <p>${esc(report.executiveSummary)}</p>
    ${highlights.length ? `<p><strong>Where to look first</strong></p><ul>${highlights.map((h) => `<li>${esc(h.title)}</li>`).join("")}</ul>` : ""}
    <p><a href="${esc(links.html)}">Read the report</a><br><a href="${esc(links.pdf)}">Download the PDF</a></p>
    <p>${esc(report.workingSessionNote)}</p>
    <p>Beacon Labs</p>
    <p style="font-size:12px;color:#4d5d66">This message was sent because you bought a Full Signal Check at beaconlabs.ai/signal-check.</p>
  </div>`;
  const buyer = order.email.toLowerCase();
  return {
    to: order.email,
    toName: order.name,
    bcc: adminEmails().filter((email) => email !== buyer),
    from: fromEmail(),
    replyTo: replyToEmail(),
    subject,
    text,
    html,
  };
}

export async function deliverEmail(mail: OutboundMail, fetchImpl: typeof fetch = fetch): Promise<SendResult> {
  const key = process.env.SENDGRID_API_KEY || "";
  if (!key) return { ok: false, status: 0, messageId: "", error: "no_sendgrid_key" };
  try {
    const res = await fetchImpl("https://api.sendgrid.com/v3/mail/send", {
      method: "POST",
      headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        personalizations: [{
          to: [{ email: mail.to, name: mail.toName || undefined }],
          ...(mail.bcc.length ? { bcc: mail.bcc.map((email) => ({ email })) } : {}),
        }],
        from: { email: mail.from, name: "Beacon Labs" },
        reply_to: { email: mail.replyTo, name: "Beacon Labs" },
        subject: mail.subject,
        content: [{ type: "text/plain", value: mail.text }, { type: "text/html", value: mail.html }],
        categories: ["signal-check", "full-report"],
        tracking_settings: { click_tracking: { enable: false }, open_tracking: { enable: false } },
      }),
    });
    return {
      ok: res.ok,
      status: res.status,
      messageId: res.headers.get("x-message-id") || "",
      error: res.ok ? undefined : (await res.text()).slice(0, 180),
    };
  } catch {
    return { ok: false, status: 0, messageId: "", error: "sendgrid_unreachable" };
  }
}
