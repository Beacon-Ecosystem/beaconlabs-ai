import http from "node:http";
import os from "node:os";
import path from "node:path";
import fs from "node:fs";
import type { AddressInfo } from "node:net";
import express from "express";
import Stripe from "stripe";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { addressesArePublic, assessPublicUrl, fetchPublic, isPrivateAddress, type Fetched } from "../signalCheckReply";
import { auditSite, clipComplete, collectCtaLabels, crawlerAccess, decodeHtmlEntities, discoverKeyPages } from "./audit";
import { resetEnvFileCache } from "./config";
import { deliverEmail } from "./email";
import { fulfillPaidOrder } from "./fulfill";
import { buildDeterministicReport, wrapWords } from "./report";
import { renderPlainPdf, renderReportHtml, renderReportPdf } from "./render";
import { mountFullSignalRoutes, mountFullSignalWebhook, resetFullSignalLimits } from "./routes";
import { applySynthesis } from "./synthesize";
import { readOrderByPaymentIntent } from "./store";

const SECRET = "whsec_test_secret_value";
const stripe = new Stripe("sk_test_51FullSignalCheck");

function buyer(extra: Record<string, unknown> = {}) {
  return {
    name: "Ada Lovelace",
    email: "ada@example.com",
    businessName: "Analytical Engines",
    website: "https://example.com",
    industry: "SaaS / Software",
    question: "How should the homepage explain the offer?",
    consentToContact: true,
    attemptId: "11111111-1111-4111-8111-111111111111",
    ...extra,
  };
}

function htmlPage(title: string, body: string) {
  return `<!doctype html><html lang="en"><head><title>${title}</title></head><body>${body}</body></html>`;
}

const homeHtml = `<!doctype html><html lang="en"><head><title>Hi</title>
<meta name="viewport" content="width=device-width, initial-scale=1">
</head><body>
<h1>Widgets for workshops</h1>
<p>We make widgets for small workshops. Contact us to get started and schedule a visit. The work is explained on this page in plain words for owners who want a clearer site.</p>
<img src="/a.png">
<a href="/about">About</a>
<a href="/services">Services</a>
<a href="/pricing">Pricing</a>
<a href="/contact">Contact</a>
<a href="mailto:hello@example.com">Email</a>
</body></html>`;

function fixtureFetch(url: string): Promise<Fetched> {
  const u = new URL(url);
  const respond = (status: number, body: string, type = "text/html"): Fetched => ({
    ok: status >= 200 && status < 400, status, finalUrl: url, body, ms: 4, contentType: type,
  });
  if (u.pathname === "/robots.txt") {
    return Promise.resolve(respond(200, "User-agent: GPTBot\nDisallow: /\n\nUser-agent: *\nAllow: /\n", "text/plain"));
  }
  if (u.pathname === "/sitemap.xml") return Promise.resolve(respond(200, "<urlset><url><loc>https://example.com/</loc></url></urlset>", "application/xml"));
  if (u.pathname === "/llms.txt") return Promise.resolve(respond(404, "", "text/plain"));
  if (u.pathname === "/about") return Promise.resolve(respond(200, htmlPage("About Analytical Engines", "<h1>About</h1><p>Analytical Engines is a workshop founded by Ada. We build small tools and we say who does the work. The page names the person responsible and how long the shop has been open to visitors who want to see the bench.</p>")));
  if (u.pathname === "/services") return Promise.resolve(respond(200, htmlPage("Services", "<h1>Services</h1><p>Widget repair and setup.</p>")));
  if (u.pathname === "/pricing") return Promise.resolve(respond(200, htmlPage("Pricing", "<h1>Pricing</h1><p>A workshop visit is $120.</p>")));
  if (u.pathname === "/contact") return Promise.resolve(respond(200, htmlPage("Contact", "<h1>Contact</h1><p>Contact us</p><a href=\"mailto:hello@example.com\">Email</a>")));
  return Promise.resolve(respond(200, homeHtml));
}

beforeEach(() => {
  process.env.NODE_ENV = "test";
  process.env.SIGNAL_CHECK_DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), "sc-full-"));
  process.env.STRIPE_SECRET_KEY = "sk_test_51FullSignalCheck";
  process.env.STRIPE_PUBLISHABLE_KEY = "pk_test_51FullSignalCheck";
  process.env.STRIPE_WEBHOOK_SECRET = SECRET;
  process.env.SIGNAL_CHECK_PUBLIC_BASE_URL = "https://beaconlabs.ai";
  process.env.SIGNAL_CHECK_ADMIN_EMAIL = "admin@beaconlabs.ai";
  process.env.SIGNAL_CHECK_REPLY_TO = "admin@beaconlabs.ai";
  process.env.SIGNAL_CHECK_FROM = "hello@beaconlabs.ai";
  process.env.SENDGRID_API_KEY = "SG.test";
  process.env.SIGNAL_CHECK_FULL_RATE_LIMIT = "off";
  resetFullSignalLimits();
  resetEnvFileCache();
});

afterEach(() => {
  fs.rmSync(process.env.SIGNAL_CHECK_DATA_DIR || "", { recursive: true, force: true });
});

function testApp(deps: Parameters<typeof mountFullSignalRoutes>[1]) {
  const app = express();
  mountFullSignalWebhook(app, deps);
  app.use(express.json());
  mountFullSignalRoutes(app, deps);
  return app;
}

async function listen(app: express.Express, run: (base: string) => Promise<void>) {
  const server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", () => resolve()));
  try {
    const { port } = server.address() as AddressInfo;
    await run(`http://127.0.0.1:${port}`);
  } finally {
    await new Promise((resolve) => server.close(() => resolve(null)));
  }
}

describe("SSRF protection", () => {
  it("refuses private, loopback, metadata, and non-public targets before connecting", async () => {
    expect(assessPublicUrl("http://127.0.0.1/").ok).toBe(false);
    expect(assessPublicUrl("http://10.0.0.5/secret")).toMatchObject({ ok: false, reason: "blocked_host" });
    expect(assessPublicUrl("http://192.168.1.9/")).toMatchObject({ ok: false, reason: "blocked_host" });
    expect(assessPublicUrl("http://169.254.169.254/latest/meta-data")).toMatchObject({ ok: false, reason: "blocked_host" });
    expect(assessPublicUrl("http://localhost/admin")).toMatchObject({ ok: false, reason: "blocked_host" });
    expect(assessPublicUrl("http://example.com:22/")).toMatchObject({ ok: false, reason: "bad_port" });
    expect(assessPublicUrl("file:///etc/passwd")).toMatchObject({ ok: false, reason: "bad_scheme" });
    expect(assessPublicUrl("http://user:pass@example.com/")).toMatchObject({ ok: false, reason: "blocked_host" });
    expect(isPrivateAddress("::1")).toBe(true);
    expect(isPrivateAddress("::ffff:10.1.2.3")).toBe(true);
    expect(isPrivateAddress("8.8.8.8")).toBe(false);
    expect(addressesArePublic(["1.1.1.1", "10.0.0.1"])).toBe(false);
    expect(addressesArePublic(["8.8.8.8"])).toBe(true);

    let hits = 0;
    const server = http.createServer((_req, res) => { hits += 1; res.end("no"); });
    await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", () => resolve()));
    const { port } = server.address() as AddressInfo;
    const fetched = await fetchPublic(`http://127.0.0.1:${port}/`);
    server.close();
    expect(hits).toBe(0);
    expect(fetched.ok).toBe(false);
    expect(["bad_port", "blocked_host"]).toContain(fetched.error);
  });
});

describe("Full Signal Check audit and report", () => {
  it("grounds findings in fetched pages and covers both synthesis modes", async () => {
    const audit = await auditSite("https://example.com", { fetchPage: fixtureFetch, now: () => new Date("2026-12-18T12:00:00.000Z") });
    expect(audit.discoveredLinks.map((u) => new URL(u).pathname).sort()).toEqual(["/about", "/contact", "/pricing", "/services"]);
    expect(crawlerAccess("User-agent: GPTBot\nDisallow: /\n", "GPTBot")).toBe("disallowed");
    expect(discoverKeyPages(homeHtml, "https://example.com/").some((p) => p.kind === "about")).toBe(true);

    const report = buildDeterministicReport(audit, buyer());
    expect(report.scores.map((s) => s.id)).toEqual(["technical", "message", "trust", "conversion"]);
    for (const score of report.scores) expect(score.score).toBeGreaterThanOrEqual(0);
    for (const score of report.scores) expect(score.score).toBeLessThanOrEqual(100);
    expect(report.findings.some((f) => f.id === "meta-description" && f.severity !== "strength")).toBe(true);
    expect(report.findings.some((f) => f.id === "ai-crawlers" && f.evidence[0].observation.includes("GPTBot: disallowed"))).toBe(true);
    expect(report.plan.map((p) => p.horizon)).toEqual(["30", "60", "90"]);
    expect(report.workingSessionNote).toContain("credited toward a $297 Working Session booked within 14 days");
    expect(report.executiveSummary).toContain("Analytical Engines");
    expect(JSON.stringify(report)).not.toContain("555-0199");
    const allowed = new Set([audit.homepage?.finalUrl, ...audit.pages.map((p) => p.finalUrl), audit.robots.url, audit.sitemap.url, audit.llms.url, "https://example.com/"]);
    for (const finding of report.findings) {
      expect(finding.evidence.length).toBeGreaterThan(0);
      for (const evidence of finding.evidence) expect(allowed.has(evidence.url)).toBe(true);
    }

    const html = renderReportHtml({ ...report, businessName: `<script>alert(1)</script>` });
    expect(html).not.toContain("<script>alert");
    expect(html).toContain("&lt;script&gt;alert(1)&lt;/script&gt;");
    expect(html).toContain("<svg");
    expect(html).toContain("Executive verdict");
    expect(html).toContain("AI crawler access");
    expect(html).toContain("7-day quick wins");
    expect(html).toContain("December 18, 2026");
    expect(html).not.toContain("2026-12-18T");
    expect(decodeHtmlEntities("it&rsquo;s a &mdash; line &#39;ok&#39;")).toBe("it\u2019s a \u2014 line 'ok'");
    expect(collectCtaLabels("<h2>Explore.</h2><p>A quiet page.</p>", "A quiet page.")).toContain("explore");
    const robotsExcerpt = clipComplete("User-agent: *\nAllow: /\n# you may not collect content for the corresponding use", 48);
    expect(robotsExcerpt.endsWith("con")).toBe(false);
    expect(robotsExcerpt.split("\n").every((line) => line.trim().length > 0)).toBe(true);
    const wrapped = wrapWords("The local model was unreachable. This report is still complete, and a later rerun can refresh the narrative.", 36);
    expect(wrapped.join(" ")).toContain("refresh the narrative");
    expect(wrapped.some((line) => /refres$/.test(line) || /^h the/.test(line))).toBe(false);

    const pdf = renderPlainPdf(["Analytical Engines", "Evidence line"]);
    expect(pdf.subarray(0, 5).toString("latin1")).toBe("%PDF-");
    expect(pdf.toString("latin1")).toContain("Analytical Engines");

    const fallen = await applySynthesis(report, { fetchImpl: (async () => { throw new Error("tunnel down"); }) as typeof fetch });
    expect(fallen.synthesisMode).toBe("deterministic_fallback");
    expect(fallen.ollamaRetryable).toBe(true);
    expect(fallen.executiveSummary).toContain("Scores, counted only from those checks");
    const narrated = await applySynthesis(report, {
      fetchImpl: (async () => new Response(JSON.stringify({
        message: { content: "SUMMARY: The fetched homepage is short on its meta description and GPTBot is blocked in robots.txt. The scorecard is built only from those pages.\nNEXT: Write the missing meta description." },
      }), { status: 200, headers: { "content-type": "application/json" } })) as typeof fetch,
    });
    expect(narrated.synthesisMode).toBe("ollama");
    expect(narrated.ollamaRetryable).toBe(false);
    expect(narrated.executiveSummary.toLowerCase()).toContain("meta description");

    const localPdf = await renderReportPdf(report, html, { allowBrowser: false, fetchImpl: (async () => { throw new Error("pdf down"); }) as typeof fetch });
    expect(localPdf.source).toBe("local");
    expect(localPdf.pdf.subarray(0, 4).toString("latin1")).toBe("%PDF");
    const remote = Buffer.from("%PDF-1.4\nremote");
    const servicePdf = await renderReportPdf(report, html, {
      fetchImpl: (async () => new Response(JSON.stringify({ pdfBase64: remote.toString("base64") }), { status: 200, headers: { "content-type": "application/json" } })) as typeof fetch,
    });
    expect(servicePdf.source).toBe("pdf-service");
    expect(servicePdf.pdf.subarray(0, 8).toString("latin1")).toBe("%PDF-1.4");
  });
});

describe("sitemap fallback", () => {
  it("fetches public sitemap urls when the homepage html has no links and skips private hosts", async () => {
    const shell = `<!doctype html><html><head><title>App</title></head><body><div id="root"></div></body></html>`;
    const sitemap = `<urlset><url><loc>https://example.com/</loc></url><url><loc>https://example.com/about</loc></url><url><loc>http://127.0.0.1/secret</loc></url><url><loc>https://evil.test/about</loc></url></urlset>`;
    const audit = await auditSite("https://example.com", {
      fetchPage: async (url: string) => {
        const pathname = new URL(url).pathname;
        const page = (body: string, status = 200, type = "text/html") => ({ ok: status >= 200 && status < 400, status, finalUrl: url, body, ms: 1, contentType: type });
        if (pathname === "/robots.txt") return page("User-agent: *\nAllow: /\n", 200, "text/plain");
        if (pathname === "/sitemap.xml") return page(sitemap, 200, "application/xml");
        if (pathname === "/llms.txt") return page("", 404, "text/plain");
        if (pathname === "/about") return page("<html><head><title>About</title></head><body><h1>About</h1><p>We are a shop with enough words on the page to count as a real about page for this check.</p></body></html>");
        return page(shell);
      },
    });
    expect(audit.pages.map((page) => new URL(page.finalUrl).pathname)).toContain("/about");
    expect(audit.discoveredLinks.join(" ")).not.toContain("127.0.0.1");
    expect(audit.discoveredLinks.join(" ")).not.toContain("evil.test");
  });
});

describe("Stripe PaymentIntent, webhook, and email", () => {
  it("locks the amount at $49 and ignores a client-supplied price", async () => {
    const created: { amount?: number; metadata?: Record<string, string>; idempotencyKey?: string }[] = [];
    const app = testApp({
      createPaymentIntent: async (args) => {
        created.push({ amount: args.amount, metadata: args.metadata, idempotencyKey: args.idempotencyKey });
        return { id: "pi_test_price_lock", clientSecret: "pi_test_price_lock_secret_abc", amount: args.amount, currency: args.currency, paymentMethodTypes: ["card"] };
      },
    });
    await listen(app, async (base) => {
      const res = await fetch(`${base}/api/signal-check/full/create-intent`, {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify(buyer({ amount: 100, attemptId: "22222222-2222-4222-8222-222222222222" })),
      });
      expect(res.status).toBe(201);
      const json = await res.json() as { amount: number; clientSecret: string };
      expect(json.amount).toBe(4900);
      expect(created[0].amount).toBe(4900);
      expect(created[0].metadata?.offer).toBe("signal-check-full");
      expect(created[0].metadata?.email).toBe("ada@example.com");
      expect(created[0].idempotencyKey).toMatch(/^signal-check-full:sc_/);
      const refused = await fetch(`${base}/api/signal-check/full/create-intent`, {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify(buyer({ website: "http://127.0.0.1/", attemptId: "33333333-3333-4333-8333-333333333333" })),
      });
      expect(refused.status).toBe(400);
      expect(created).toHaveLength(1);
    });
  });

  it("verifies the webhook signature, fulfills once, and emails with an admin copy", async () => {
    let sends = 0;
    let lastMail: { to?: string; bcc?: string[]; replyTo?: string; text?: string } = {};
    const deps = {
      createPaymentIntent: async (args: { amount: number; currency: "usd"; metadata: Record<string, string> }) => ({
        id: "pi_test_full_once", clientSecret: "pi_test_full_once_secret_xyz", amount: args.amount, currency: args.currency, paymentMethodTypes: ["card"],
      }),
      fetchPage: fixtureFetch,
      synthesize: async (report: Awaited<ReturnType<typeof applySynthesis>>) => report,
      renderPdf: async () => ({ pdf: Buffer.from("%PDF-1.4\n1"), source: "local" as const }),
      sendMail: async (mail: { to: string; bcc: string[]; replyTo: string; text: string }) => {
        sends += 1;
        lastMail = mail;
        await new Promise((resolve) => setTimeout(resolve, 30));
        return { ok: true, status: 202, messageId: "msg_full_1" };
      },
    };
    const app = testApp(deps);
    await listen(app, async (base) => {
      const created = await fetch(`${base}/api/signal-check/full/create-intent`, {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify(buyer({ attemptId: "44444444-4444-4444-8444-444444444444" })),
      });
      const order = await created.json() as { orderId: string };
      const bad = await fetch(`${base}/api/signal-check/stripe-webhook`, {
        method: "POST", headers: { "Content-Type": "application/json", "stripe-signature": "t=1,v1=nope" },
        body: "{}",
      });
      expect(bad.status).toBe(400);
      expect(sends).toBe(0);

      const wrongAmount = {
        id: "evt_test_full_wrong", object: "event", type: "payment_intent.succeeded",
        data: { object: { id: "pi_test_full_once", object: "payment_intent", amount: 100, amount_received: 100, currency: "usd", status: "succeeded", metadata: { offer: "signal-check-full", orderId: order.orderId } } },
      };
      const wrongPayload = JSON.stringify(wrongAmount);
      const wrongHeader = stripe.webhooks.generateTestHeaderString({ payload: wrongPayload, secret: SECRET });
      const rejected = await fetch(`${base}/api/signal-check/stripe-webhook`, {
        method: "POST", headers: { "Content-Type": "application/json", "stripe-signature": wrongHeader }, body: wrongPayload,
      });
      expect(rejected.status).toBe(200);
      expect(await rejected.json()).toMatchObject({ rejected: "amount" });
      expect(sends).toBe(0);

      const event = {
        id: "evt_test_full_1", object: "event", type: "payment_intent.succeeded",
        data: { object: { id: "pi_test_full_once", object: "payment_intent", amount: 4900, amount_received: 4900, currency: "usd", status: "succeeded", metadata: { offer: "signal-check-full", orderId: order.orderId } } },
      };
      const payload = JSON.stringify(event);
      const header = stripe.webhooks.generateTestHeaderString({ payload, secret: SECRET });
      const paid = await fetch(`${base}/api/signal-check/stripe-webhook`, {
        method: "POST", headers: { "Content-Type": "application/json", "stripe-signature": header }, body: payload,
      });
      expect(paid.status).toBe(200);
      expect(sends).toBe(1);
      const again = await fetch(`${base}/api/signal-check/stripe-webhook`, {
        method: "POST", headers: { "Content-Type": "application/json", "stripe-signature": header }, body: payload,
      });
      expect(again.status).toBe(200);
      const againBody = await again.json() as { duplicate?: boolean };
      expect(againBody.duplicate).toBe(true);
      expect(sends).toBe(1);
      expect(lastMail.to).toBe("ada@example.com");
      expect(lastMail.bcc).toEqual(["admin@beaconlabs.ai"]);
      expect(lastMail.replyTo).toBe("admin@beaconlabs.ai");
      expect(lastMail.text).toContain("$49.00 USD");
      expect(lastMail.text).toContain("/api/signal-check/reports/");

      const stored = await readOrderByPaymentIntent("pi_test_full_once");
      expect(stored?.emailSentAt).toBeTruthy();
      const report = await fetch(`${base}/api/signal-check/reports/${stored?.token}`);
      expect(report.status).toBe(200);
      expect(report.headers.get("content-type")).toContain("text/html");
      expect(await report.text()).toContain("Analytical Engines");
      const pdf = await fetch(`${base}/api/signal-check/reports/${stored?.token}/pdf`);
      expect(pdf.status).toBe(200);
      expect(pdf.headers.get("content-type")).toContain("application/pdf");
      const missing = await fetch(`${base}/api/signal-check/reports/not-a-real-token-value-here`);
      expect(missing.status).toBe(404);
    });
  });

  it("does not send a second email when fulfillment runs twice at once", async () => {
    let sends = 0;
    const deps = {
      createPaymentIntent: async (args: { amount: number; currency: "usd" }) => ({
        id: "pi_test_parallel", clientSecret: "pi_test_parallel_secret_xyz", amount: args.amount, currency: args.currency, paymentMethodTypes: ["card"],
      }),
      fetchPage: fixtureFetch,
      synthesize: async (report: Awaited<ReturnType<typeof applySynthesis>>) => ({ ...report, synthesisMode: "deterministic_fallback" as const, ollamaRetryable: true }),
      renderPdf: async () => ({ pdf: Buffer.from("%PDF-1.4\n2"), source: "local" as const }),
      sendMail: async () => {
        sends += 1;
        await new Promise((resolve) => setTimeout(resolve, 50));
        return { ok: true, status: 202, messageId: "msg_parallel" };
      },
    };
    const app = testApp(deps);
    await listen(app, async (base) => {
      const created = await fetch(`${base}/api/signal-check/full/create-intent`, {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify(buyer({ attemptId: "55555555-5555-4555-8555-555555555555", email: "parallel@example.com" })),
      });
      const order = await created.json() as { orderId: string };
      const [a, b] = await Promise.all([fulfillPaidOrder(order.orderId, deps), fulfillPaidOrder(order.orderId, deps)]);
      expect(sends).toBe(1);
      const reasons = [a.reason, b.reason].sort();
      expect(reasons).toContain("fulfilled");
      expect(reasons.some((reason) => reason === "in_progress" || reason === "already_sent")).toBe(true);
    });
  });

  it("posts the buyer email, the private links, and an admin BCC through SendGrid", async () => {
    const audit = await auditSite("https://example.com", { fetchPage: fixtureFetch });
    const report = buildDeterministicReport(audit, buyer());
    const order = {
      orderId: "sc_abcdefabcdefabcdefabcdef", token: "a".repeat(40), email: "ada@example.com", name: "Ada Lovelace",
      businessName: "Analytical Engines", website: "https://example.com/", industry: "SaaS / Software", question: "",
    };
    const { buildFullReportEmail } = await import("./email");
    const mail = buildFullReportEmail(order as never, report);
    const calls: { url: string; body: { personalizations: { to: { email: string }[]; bcc?: { email: string }[] }[]; reply_to: { email: string }; content: { value: string }[] } }[] = [];
    const result = await deliverEmail(mail, (async (url: string, init?: RequestInit) => {
      calls.push({ url: String(url), body: JSON.parse(String(init?.body)) });
      return new Response("", { status: 202, headers: { "x-message-id": "msg_sg" } });
    }) as typeof fetch);
    expect(result.ok).toBe(true);
    expect(calls[0].url).toBe("https://api.sendgrid.com/v3/mail/send");
    expect(calls[0].body.personalizations[0].to[0].email).toBe("ada@example.com");
    expect(calls[0].body.personalizations[0].bcc?.[0].email).toBe("admin@beaconlabs.ai");
    expect(calls[0].body.reply_to.email).toBe("admin@beaconlabs.ai");
    expect(calls[0].body.content[0].value).toContain("$49.00 USD");
    expect(calls[0].body.content[0].value).toContain(`https://beaconlabs.ai/api/signal-check/reports/${"a".repeat(40)}`);
  });
});
