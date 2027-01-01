// BO-101 (Dec 31, 2026): Beacon Labs business offers, checked out on beaconlabs.ai itself.
// Get Found Fix-It ($1,497 one time), Growth Blueprint ($997 one time), and the Written Operator
// Retainer ($1,500 a month, a Stripe subscription). Stripe's Payment Element runs on our own pages.
// Card only (Apple Pay and Google Pay ride on card): no Klarna, Afterpay or other pay-over-time.
// Amounts and price IDs are fixed here or in env, never taken from the browser.
// Fulfilment is driven by the signed webhook on /api/signal-check/stripe-webhook (same Stripe endpoint).
import express, { type Express, type Request, type Response } from "express";
import fs from "fs/promises";
import path from "path";
import Stripe from "stripe";
import { loadOptionalEnvFile } from "./fullSignalCheck/config";

export const PAYMENT_WORDING =
  "We take Apple Pay, Google Pay, and all major credit cards. We do not offer financing. We are not a bank.";

type OfferId = "labs-get-found-fix-it" | "labs-growth-blueprint" | "labs-operator-retainer";
type Offer = {
  id: OfferId;
  label: string;
  amount: number;
  kind: "one_time" | "subscription";
  priceEnv: string;
  livePrice: string;
  descriptor: string;
};

const OFFERS: Record<OfferId, Offer> = {
  "labs-get-found-fix-it": {
    id: "labs-get-found-fix-it", label: "Beacon Labs Get Found Fix-It", amount: 149700, kind: "one_time",
    priceEnv: "LABS_FIXIT_PRICE_ID", livePrice: "price_1UsrUME69P40ey9pyumJqFuy", descriptor: "BEACON LABS",
  },
  "labs-growth-blueprint": {
    id: "labs-growth-blueprint", label: "Beacon Labs Growth Blueprint", amount: 99700, kind: "one_time",
    priceEnv: "LABS_BLUEPRINT_PRICE_ID", livePrice: "price_1UsrUOE69P40ey9pm0H7Fp4K", descriptor: "BEACON LABS",
  },
  "labs-operator-retainer": {
    id: "labs-operator-retainer", label: "Beacon Labs Written Operator Retainer", amount: 150000, kind: "subscription",
    priceEnv: "LABS_RETAINER_PRICE_ID", livePrice: "price_1UsrUNE69P40ey9pRRqBmh1E", descriptor: "BEACON LABS",
  },
};

function priceId(o: Offer) { return (process.env[o.priceEnv] || "").trim() || o.livePrice; }
function dataDir() {
  const d = process.env.LABS_OFFERS_DATA_DIR?.trim();
  if (d) return path.resolve(d);
  return process.env.NODE_ENV === "production" ? "/var/lib/beaconlabs-ai/offers" : path.join(process.cwd(), ".labs-offers-dev");
}
let stripeClient: Stripe | null = null;
let stripeKeyUsed = "";
function stripe(): Stripe {
  const key = process.env.STRIPE_SECRET_KEY || "";
  if (!key) throw new Error("stripe_not_configured");
  if (!stripeClient || stripeKeyUsed !== key) { stripeClient = new Stripe(key, { apiVersion: Stripe.API_VERSION }); stripeKeyUsed = key; }
  return stripeClient;
}
const clean = (v: unknown, max: number) => (typeof v === "string" ? v.replace(/[\u0000-\u001f\u007f]/g, " ").trim().slice(0, max) : "");
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const hits = new Map<string, number[]>();
function limited(ip: string, max = 20) {
  const now = Date.now();
  const list = (hits.get(ip) || []).filter((t) => now - t < 10 * 60 * 1000);
  list.push(now); hits.set(ip, list);
  if (hits.size > 5000) hits.clear();
  return list.length > max;
}
function ipOf(req: Request) { return String(req.headers["cf-connecting-ip"] || req.headers["x-real-ip"] || req.socket.remoteAddress || ""); }
function noStore(res: Response) { res.setHeader("Cache-Control", "private, no-store"); res.setHeader("X-Robots-Tag", "noindex, nofollow"); }

async function appendJsonl(file: string, entry: Record<string, unknown>) {
  await fs.mkdir(path.dirname(file), { recursive: true, mode: 0o700 });
  await fs.appendFile(file, JSON.stringify(entry) + "\n", { mode: 0o600 });
}

async function sendMail(msg: { to: string[]; subject: string; text: string; replyTo?: string }) {
  const key = process.env.SENDGRID_API_KEY || "";
  if (!key || msg.to.length === 0) return false;
  try {
    const res = await fetch("https://api.sendgrid.com/v3/mail/send", {
      method: "POST",
      headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        personalizations: [{ to: msg.to.map((email) => ({ email })) }],
        from: { email: "hello@beaconlabs.ai", name: "Beacon Labs" },
        ...(msg.replyTo && EMAIL_RE.test(msg.replyTo) ? { reply_to: { email: msg.replyTo } } : {}),
        subject: msg.subject,
        content: [{ type: "text/plain", value: msg.text }],
      }),
    });
    if (!res.ok) console.error("[LabsOffers] SendGrid error", res.status);
    return res.ok;
  } catch (e) {
    console.error("[LabsOffers] SendGrid request failed", e instanceof Error ? e.message : "unknown");
    return false;
  }
}
const notifyTo = () => (process.env.LABS_INTAKE_TO || "hello@beaconlabs.ai,admin@beaconmomentum.com").split(",").map((e) => e.trim()).filter(Boolean);

// ───────────────────────── checkout API ─────────────────────────
export function mountLabsOfferRoutes(app: Express) {
  app.get("/api/labs-offers/config", async (req, res) => {
    noStore(res);
    await loadOptionalEnvFile();
    const o = OFFERS[String(req.query.offer || "") as OfferId];
    if (!o) { res.status(404).json({ error: "Unknown offer" }); return; }
    res.json({ publishableKey: process.env.STRIPE_PUBLISHABLE_KEY || "", amount: o.amount, currency: "usd", label: o.label, kind: o.kind });
  });

  app.post("/api/labs-offers/intent", express.json({ limit: "16kb" }), async (req, res) => {
    noStore(res);
    await loadOptionalEnvFile();
    const b = (req.body && typeof req.body === "object" ? req.body : {}) as Record<string, unknown>;
    const o = OFFERS[String(b.offer || "") as OfferId];
    if (!o) { res.status(404).json({ error: "Unknown offer" }); return; }
    if (limited("intent:" + ipOf(req))) { res.status(429).json({ error: "Too many attempts. Please wait a few minutes and try again." }); return; }
    const name = clean(b.name, 120);
    const email = clean(b.email, 254).toLowerCase();
    const business = clean(b.business, 180);
    const website = clean(b.website, 300);
    const notes = clean(b.notes, 480);
    const attempt = String(b.attemptId || "");
    if (!name) { res.status(400).json({ error: "Please add your name." }); return; }
    if (!EMAIL_RE.test(email)) { res.status(400).json({ error: "Please check your email address." }); return; }
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(attempt)) { res.status(400).json({ error: "Please refresh the page and try again." }); return; }
    if (o.id === "labs-operator-retainer" && b.terms !== "yes") { res.status(400).json({ error: "Please confirm the retainer terms." }); return; }
    const metadata: Record<string, string> = {
      beacon_labs_offer: o.id, buyer_name: name, buyer_email: email, business_name: business, business_website: website, notes, price_id: priceId(o),
    };
    try {
      const s = stripe();
      const pk = process.env.STRIPE_PUBLISHABLE_KEY || "";
      if (o.kind === "one_time") {
        const pi = await s.paymentIntents.create({
          amount: o.amount, currency: "usd", description: o.label, receipt_email: email, metadata,
          allowed_payment_method_types: ["card"], statement_descriptor_suffix: o.descriptor,
        }, { idempotencyKey: `labs-${o.id}-${attempt.toLowerCase()}-${email}` });
        res.json({ clientSecret: pi.client_secret, amount: pi.amount, publishableKey: pk });
        return;
      }
      // Subscription: confirm the price on Stripe before charging anything.
      const price = await s.prices.retrieve(priceId(o));
      if (!price.active || price.unit_amount !== o.amount || price.currency !== "usd" || price.recurring?.interval !== "month") {
        console.error("[LabsOffers] retainer price mismatch", price.id);
        res.status(503).json({ error: "Checkout is not available right now. Nothing was charged." });
        return;
      }
      const customer = await s.customers.create({ email, name, metadata: { business_name: business, source: "beaconlabs.ai/operator-retainer/" } },
        { idempotencyKey: `labs-cust-${attempt.toLowerCase()}-${email}` });
      const sub = await s.subscriptions.create({
        customer: customer.id,
        items: [{ price: price.id }],
        payment_behavior: "default_incomplete",
        payment_settings: { save_default_payment_method: "on_subscription", payment_method_types: ["card"] },
        metadata: { ...metadata, retainer_terms: "Three-month minimum, then month to month. Either side can cancel with 30 days' written notice. The retainer does not auto-renew into another full term. The current month is non-refundable once its billing period starts. Accepted on the checkout page." },
        expand: ["latest_invoice.confirmation_secret"],
      }, { idempotencyKey: `labs-sub-${attempt.toLowerCase()}-${email}` });
      const inv = sub.latest_invoice as Stripe.Invoice | null;
      const secret = inv?.confirmation_secret?.client_secret || "";
      if (!secret) throw new Error("no_confirmation_secret");
      const piId = secret.split("_secret_")[0];
      await s.paymentIntents.update(piId, { metadata: { ...metadata, subscription_id: sub.id }, description: o.label });
      res.json({ clientSecret: secret, amount: o.amount, publishableKey: pk, subscriptionId: sub.id });
    } catch (e) {
      console.error("[LabsOffers] intent failed", e instanceof Error ? e.message : "unknown");
      res.status(502).json({ error: "We couldn't start the secure payment form. Please try again, or write to hello@beaconlabs.ai." });
    }
  });

  app.get("/api/labs-offers/status", async (req, res) => {
    noStore(res);
    await loadOptionalEnvFile();
    const id = String(req.query.payment_intent || "");
    const secret = String(req.query.client_secret || "");
    const offer = String(req.query.offer || "");
    if (!/^pi_[A-Za-z0-9]{10,100}$/.test(id) || !secret.startsWith(id + "_secret_")) { res.status(404).json({ status: "unknown" }); return; }
    try {
      const pi = await stripe().paymentIntents.retrieve(id);
      if (pi.client_secret !== secret || !pi.metadata?.beacon_labs_offer || (offer && pi.metadata.beacon_labs_offer !== offer)) { res.status(404).json({ status: "unknown" }); return; }
      res.json({ status: pi.status, offer: pi.metadata.beacon_labs_offer, amount: pi.amount, email: pi.metadata.buyer_email || "" });
    } catch { res.status(404).json({ status: "unknown" }); }
  });

  // Private AI Setup for Business: written scoping request (no payment). Same delivery path as the
  // Signal Check intake: saved to the local intake log and emailed to Bob.
  app.post("/api/labs-offers/private-ai-scoping", express.json({ limit: "16kb" }), async (req, res) => {
    noStore(res);
    try {
      const b = (req.body && typeof req.body === "object" ? req.body : {}) as Record<string, unknown>;
      if (limited("scope:" + ipOf(req), 8)) { res.status(429).json({ error: "Too many attempts. Please wait a few minutes and try again." }); return; }
      if (clean(b.company_url, 200)) { res.status(201).json({ success: true }); return; } // honeypot
      const f = {
        firstName: clean(b.firstName, 100), lastName: clean(b.lastName, 100), email: clean(b.email, 254).toLowerCase(),
        businessName: clean(b.businessName, 180), website: clean(b.website, 500), staff: clean(b.staff, 60),
        equipment: clean(b.equipment, 300), workflows: clean(b.workflows, 2000), consentToContact: b.consent === true,
      };
      if (!f.firstName || !f.lastName || !f.email || !f.businessName || !f.workflows) { res.status(400).json({ error: "Please add your name, email, business name, and what you'd like the setup to do." }); return; }
      if (!EMAIL_RE.test(f.email)) { res.status(400).json({ error: "Please provide a valid email address." }); return; }
      if (!f.consentToContact) { res.status(400).json({ error: "Please confirm Beacon Labs may use these details to reply to your request." }); return; }
      const log = process.env.LABS_INTAKE_LOG || path.join(process.cwd(), "intake", "labs-intake.jsonl");
      const entry = { kind: "Private AI Setup for Business scoping request", receivedAt: new Date().toISOString(), ...f, source: "beaconlabs.ai/private-ai-setup/" };
      let saved = false;
      try { await appendJsonl(log, entry); saved = true; } catch (e) { console.error("[LabsOffers] scoping save failed"); }
      const lines = Object.entries(f).map(([k, v]) => `${k}: ${String(v)}`).join("\n");
      const emailed = await sendMail({
        to: notifyTo(), replyTo: f.email,
        subject: `[Beacon Labs] Private AI Setup for Business scoping request: ${f.firstName} ${f.lastName} — ${f.businessName}`,
        text: `${entry.kind} received ${entry.receivedAt}\n\n${lines}\n\nReply to this email to answer the requester directly. Nothing has been charged; the scope and price are agreed in writing first.`,
      });
      if (!saved && !emailed) { res.status(502).json({ error: "We could not send your request. Please write to hello@beaconlabs.ai." }); return; }
      res.status(201).json({ success: true, emailed });
    } catch (e) {
      console.error("[LabsOffers] scoping error", e instanceof Error ? e.message : "unknown");
      res.status(500).json({ error: "We could not send your request. Please write to hello@beaconlabs.ai." });
    }
  });
}

// ───────────────────────── webhook fulfilment ─────────────────────────
async function claimOnce(key: string) {
  const file = path.join(dataDir(), "fulfilled", key.replace(/[^A-Za-z0-9_-]/g, "_") + ".json");
  await fs.mkdir(path.dirname(file), { recursive: true, mode: 0o700 });
  try { const fh = await fs.open(file, "wx", 0o600); await fh.writeFile(JSON.stringify({ at: new Date().toISOString() })); await fh.close(); return true; }
  catch (e) { if ((e as NodeJS.ErrnoException).code === "EEXIST") return false; throw e; }
}

const NEXT_STEP: Record<string, string[]> = {
  "labs-get-found-fix-it": [
    "I'll email you within one business day to confirm the scope in writing and agree how access to your site or profiles is granted. I won't ask you to send passwords by email.",
    "The fixes are delivered within 10 business days, all in writing, with a short recorded walkthrough and a written before-and-after record.",
    "I don't promise rankings, traffic or revenue.",
  ],
  "labs-growth-blueprint": [
    "I'll email you within one business day with the written intake for your Blueprint.",
    "Your Blueprint includes a 1-on-1 review of every Signal Check finding, a custom growth roadmap, a competitive deep-dive, an AI-search implementation plan, and a 90-day action plan.",
    "The full $997 is credited toward any later engagement.",
  ],
  "labs-operator-retainer": [
    "I'll email you within one business day to confirm this month's written scope.",
    "Each month you get a written review of your site, search and AI visibility, a set amount of fixes or updates, written answers within one business day, and a quarterly re-check.",
    "Three-month minimum, then month to month. Either side can cancel with 30 days' written notice. The retainer does not auto-renew into another full term. The current month is non-refundable once its billing period starts. Each month is paid in full; this is not financing.",
  ],
};

async function fulfilOffer(o: Offer, pi: Stripe.PaymentIntent, eventId: string, dedupeKey: string, extra: Record<string, unknown> = {}) {
  if (!(await claimOnce(dedupeKey))) { console.log("[LabsOffers] already fulfilled " + dedupeKey); return; }
  const m = pi.metadata || {};
  const entry = {
    at: new Date().toISOString(), eventId, paymentIntent: pi.id, offer: o.id, amount: pi.amount, currency: pi.currency, livemode: pi.livemode,
    name: m.buyer_name || "", email: m.buyer_email || pi.receipt_email || "", business: m.business_name || "", website: m.business_website || "",
    notes: m.notes || "", status: "paid_awaiting_bob", ...extra,
  };
  await appendJsonl(path.join(dataDir(), "orders.jsonl"), entry);
  console.log(`[LabsOffers] fulfilled ${o.id} ${pi.id} livemode=${pi.livemode}`);
  const amountText = "$" + (pi.amount / 100).toLocaleString("en-US") + (o.kind === "subscription" ? " a month" : "");
  await sendMail({
    to: notifyTo(), replyTo: entry.email,
    subject: `[Paid${pi.livemode ? "" : " TEST MODE"}] ${o.label} - ${entry.name || entry.email}`,
    text: [o.label, "Amount: " + amountText, "Name: " + entry.name, "Email: " + entry.email, entry.business ? "Business: " + entry.business : "",
      entry.website ? "Website: " + entry.website : "", entry.notes ? "Notes: " + entry.notes : "", "PaymentIntent: " + pi.id,
      extra.subscription ? "Subscription: " + String(extra.subscription) : "", pi.livemode ? "" : "Stripe TEST MODE payment.",
      "Next step: email the buyer within one business day."].filter(Boolean).join("\n"),
  });
  if (entry.email) {
    const first = (entry.name || "").trim().split(/\s+/)[0] || "there";
    await sendMail({
      to: [entry.email], replyTo: "hello@beaconlabs.ai",
      subject: `Your ${o.label.replace("Beacon Labs ", "Beacon Labs ")} is confirmed`,
      text: [`Hi ${first},`, "", `We received your payment of ${amountText} for the ${o.label.replace("Beacon Labs ", "")}.`, "", "What happens next:",
        ...(NEXT_STEP[o.id] || []).map((l) => "- " + l), "", "Questions? Reply to this email or write to hello@beaconlabs.ai.", "", "— Bob Burr, Beacon Labs", "https://beaconlabs.ai"].join("\n"),
    });
  }
}

/** Returns true when the event belonged to a BO-101 offer and was handled here. */
export async function handleLabsOfferEvent(event: Stripe.Event): Promise<boolean> {
  if (event.type === "payment_intent.succeeded") {
    const pi = event.data.object as Stripe.PaymentIntent;
    const id = pi.metadata?.beacon_labs_offer as OfferId | undefined;
    if (!id || !OFFERS[id]) return false;
    const o = OFFERS[id];
    if (o.kind === "subscription") return true; // recorded from invoice.paid instead
    if (pi.amount !== o.amount || pi.currency !== "usd") {
      console.error("[LabsOffers] refused payment with wrong amount", pi.id, pi.amount);
      await appendJsonl(path.join(dataDir(), "orders.jsonl"), { at: new Date().toISOString(), paymentIntent: pi.id, offer: id, amount: pi.amount, status: "rejected_amount" });
      return true;
    }
    await fulfilOffer(o, pi, event.id, pi.id);
    return true;
  }
  if (event.type === "invoice.paid") {
    const inv = event.data.object as Stripe.Invoice & { subscription?: string | { id: string } | null; parent?: { subscription_details?: { subscription?: string | { id: string } | null } | null } | null };
    const rawSub = inv.parent?.subscription_details?.subscription ?? inv.subscription ?? null;
    const subId = typeof rawSub === "string" ? rawSub : rawSub?.id;
    if (!subId) return false;
    const sub = await stripe().subscriptions.retrieve(subId);
    const id = sub.metadata?.beacon_labs_offer as OfferId | undefined;
    if (!id || !OFFERS[id] || OFFERS[id].kind !== "subscription") return false;
    const o = OFFERS[id];
    if (inv.amount_paid !== o.amount || inv.currency !== "usd") {
      console.error("[LabsOffers] retainer invoice amount mismatch", inv.id, inv.amount_paid);
      return true;
    }
    let piId = "";
    const full = await stripe().invoices.retrieve(inv.id as string, { expand: ["payments"] });
    for (const p of full.payments?.data || []) {
      const ref = (p as unknown as { payment?: { payment_intent?: string | { id: string } } }).payment?.payment_intent;
      if (ref) { piId = typeof ref === "string" ? ref : ref.id; break; }
    }
    const pi: Stripe.PaymentIntent = piId
      ? await stripe().paymentIntents.retrieve(piId)
      : ({ id: "inv_" + inv.id, amount: inv.amount_paid, currency: inv.currency, livemode: inv.livemode, receipt_email: inv.customer_email, metadata: sub.metadata } as unknown as Stripe.PaymentIntent);
    if (!pi.metadata?.beacon_labs_offer) pi.metadata = { ...(pi.metadata || {}), ...sub.metadata } as Stripe.Metadata;
    await fulfilOffer(o, pi, event.id, "invoice_" + inv.id, { subscription: sub.id, invoice: inv.id, billingReason: inv.billing_reason || "" });
    return true;
  }
  if (event.type === "invoice.payment_failed" || event.type === "customer.subscription.deleted") {
    const obj = event.data.object as { id?: string; metadata?: Record<string, string> | null };
    await appendJsonl(path.join(dataDir(), "subscription-events.jsonl"), { at: new Date().toISOString(), type: event.type, id: obj.id || "", offer: obj.metadata?.beacon_labs_offer || "" });
    return false;
  }
  return false;
}

/** Webhook entry: verifies the signature, handles BO-101 offers, otherwise passes to the $49 handler. */
export function mountLabsAwareWebhook(app: Express, fallback: (raw: Buffer, sig: string | undefined) => Promise<{ status: number; body: Record<string, unknown> }>) {
  app.post("/api/signal-check/stripe-webhook", express.raw({ type: "application/json", limit: "1mb" }), async (req, res) => {
    await loadOptionalEnvFile();
    const raw = Buffer.isBuffer(req.body) ? req.body : Buffer.from("");
    const secret = process.env.STRIPE_WEBHOOK_SECRET || "";
    if (secret) {
      try {
        const event = stripe().webhooks.constructEvent(raw, req.header("stripe-signature") || "", secret);
        if (await handleLabsOfferEvent(event)) { res.status(200).json({ received: true, handled: "labs-offer" }); return; }
      } catch (e) {
        // Invalid signature or a handling error: fall through to the existing handler, which answers 400 for bad signatures.
        if (!(e instanceof Error && /signature/i.test(e.message))) console.error("[LabsOffers] webhook handling error", e instanceof Error ? e.message : "unknown");
      }
    }
    const result = await fallback(raw, req.header("stripe-signature") || undefined);
    res.status(result.status).json(result.body);
  });
}
