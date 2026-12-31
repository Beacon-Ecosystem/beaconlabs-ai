import crypto from "crypto";
import type Stripe from "stripe";
import { assessPublicUrl } from "../signalCheckReply";
import {
  FULL_SIGNAL_CHECK_CENTS, FULL_SIGNAL_CHECK_CURRENCY, FULL_SIGNAL_OFFER, loadOptionalEnvFile, publishableKey, reportLinks, stripeClient,
} from "./config";
import { fulfillPaidOrder, type FulfillDeps, type FulfillOutcome } from "./fulfill";
import {
  newOrderId, newReportToken, readOrderByAttempt, readOrderByPaymentIntent, saveOrder, updateOrder, type FullOrder,
} from "./store";

export type CreateIntentResult =
  | { status: 200 | 201; body: { clientSecret: string; publishableKey: string; orderId: string; amount: number; currency: string; payment_method_types: string[] } }
  | { status: 400 | 429 | 500 | 502 | 503; body: { error: string } };

const hits = new Map<string, number[]>();
export function resetFullSignalLimits() { hits.clear(); }
export function fullSignalLimited(ip: string) {
  if (process.env.NODE_ENV === "test" && process.env.SIGNAL_CHECK_FULL_RATE_LIMIT === "off") return false;
  const now = Date.now();
  const mine = (hits.get(ip) || []).filter((t) => now - t < 10 * 60 * 1000);
  mine.push(now);
  hits.set(ip, mine);
  if (hits.size > 5000) for (const [key, times] of hits) if (!times.some((t) => now - t < 10 * 60 * 1000)) hits.delete(key);
  return mine.length > 12;
}

const clean = (value: unknown, max: number) => typeof value === "string" ? value.replace(/[\u0000-\u001f\u007f]/g, " ").trim().slice(0, max) : "";
const ATTEMPT = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export type PaymentIntentCreator = (args: {
  amount: number;
  currency: "usd";
  receiptEmail: string;
  description: string;
  metadata: Record<string, string>;
  idempotencyKey: string;
}) => Promise<{ id: string; clientSecret: string | null; amount: number; currency: string; paymentMethodTypes?: string[] }>;

function meta(value: string) {
  return value.slice(0, 500);
}

export async function defaultCreatePaymentIntent(args: Parameters<PaymentIntentCreator>[0]) {
  const stripe = stripeClient();
  const intent = await stripe.paymentIntents.create({
    amount: args.amount,
    currency: args.currency,
    receipt_email: args.receiptEmail,
    description: args.description,
    // The current Stripe API uses allowed_payment_method_types. Cards include Apple Pay and Google Pay.
    allowed_payment_method_types: ["card"],
    metadata: args.metadata,
  }, { idempotencyKey: args.idempotencyKey });
  return { id: intent.id, clientSecret: intent.client_secret, amount: intent.amount, currency: intent.currency, paymentMethodTypes: intent.payment_method_types };
}

export async function createFullSignalIntent(body: Record<string, unknown>, ip: string, createPaymentIntent: PaymentIntentCreator = defaultCreatePaymentIntent): Promise<CreateIntentResult> {
  await loadOptionalEnvFile();
  if (fullSignalLimited(ip || "unknown")) return { status: 429, body: { error: "Too many attempts. Please wait a few minutes and try again." } };
  if (clean(body.company_url, 200)) return { status: 400, body: { error: "We couldn't start checkout from this submission." } };
  const name = clean(body.name, 120);
  const email = clean(body.email, 254).toLowerCase();
  const businessName = clean(body.businessName, 180);
  const websiteInput = clean(body.website, 500);
  const industry = clean(body.industry, 120);
  const question = clean(body.question, 2_000) || clean(body.description, 2_000);
  const attemptId = clean(body.attemptId, 80);
  if (!name || !email || !businessName || !websiteInput || !industry) {
    return { status: 400, body: { error: "Name, email, business name, website, and industry are required." } };
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return { status: 400, body: { error: "Please provide a valid email address." } };
  if (body.consentToContact !== true) {
    return { status: 400, body: { error: "Please confirm consent so Beacon Labs can prepare this report and email it to you." } };
  }
  const assessed = assessPublicUrl(websiteInput);
  if (!assessed.ok) return { status: 400, body: { error: "That website address can't be read as a public site." } };
  const website = assessed.url.toString();
  const pk = publishableKey();
  if (!pk || !process.env.STRIPE_SECRET_KEY) return { status: 503, body: { error: "Payments are not configured yet. Nothing was charged." } };
  if (ATTEMPT.test(attemptId)) {
    const existing = await readOrderByAttempt(attemptId);
    if (existing && existing.email === email && existing.clientSecret && existing.amount === FULL_SIGNAL_CHECK_CENTS) {
      let methods = existing.paymentMethodTypes || ["card"];
      let reusable = Boolean(existing.paymentMethodTypes && existing.paymentMethodTypes.length === 1 && existing.paymentMethodTypes[0] === "card");
      if (createPaymentIntent === defaultCreatePaymentIntent && !reusable) {
        // Older orders may still allow Klarna, Affirm, or Cash App Pay. Do not hand those out again.
        try {
          const intent = await stripeClient().paymentIntents.retrieve(existing.paymentIntentId);
          methods = intent.payment_method_types;
          reusable = methods.length === 1 && methods[0] === "card";
          if (!reusable && ["processing", "succeeded", "requires_capture"].includes(intent.status)) {
            return { status: 400, body: { error: "This payment is already being processed. Please check your email or contact Beacon Labs." } };
          }
        } catch (err) {
          console.error("[FullSignalCheck] PaymentIntent retrieve failed:", err instanceof Error ? err.message : "error");
          return { status: 502, body: { error: "The payment could not be started. Nothing was charged." } };
        }
      }
      if (reusable) {
        return { status: 200, body: { clientSecret: existing.clientSecret, publishableKey: pk, orderId: existing.orderId, amount: existing.amount, currency: existing.currency, payment_method_types: methods } };
      }
    }
  }
  const orderId = newOrderId();
  const token = newReportToken();
  let created: Awaited<ReturnType<PaymentIntentCreator>>;
  try {
    created = await createPaymentIntent({
      amount: FULL_SIGNAL_CHECK_CENTS,
      currency: FULL_SIGNAL_CHECK_CURRENCY,
      receiptEmail: email,
      description: "Beacon Labs Full Signal Check",
      idempotencyKey: `signal-check-full:${orderId}`,
      metadata: {
        offer: FULL_SIGNAL_OFFER,
        orderId,
        website: meta(website),
        email: meta(email),
        businessName: meta(businessName),
        industry: meta(industry),
      },
    });
  } catch (err) {
    console.error("[FullSignalCheck] PaymentIntent create failed:", err instanceof Error ? err.message : "error");
    return { status: 502, body: { error: "The payment could not be started. Nothing was charged." } };
  }
  if (created.amount !== FULL_SIGNAL_CHECK_CENTS || created.currency !== FULL_SIGNAL_CHECK_CURRENCY || !created.clientSecret || !created.id.startsWith("pi_")) {
    console.error("[FullSignalCheck] PaymentIntent did not match the locked price.");
    return { status: 502, body: { error: "The payment could not be started. Nothing was charged." } };
  }
  const methods = created.paymentMethodTypes ?? [];
  if (methods.length !== 1 || methods[0] !== "card") {
    console.error("[FullSignalCheck] PaymentIntent did not match the allowed payment methods.");
    return { status: 502, body: { error: "The payment could not be started. Nothing was charged." } };
  }
  const now = new Date().toISOString();
  const order: FullOrder = {
    orderId, attemptId: ATTEMPT.test(attemptId) ? attemptId : "", token, status: "pending", offer: FULL_SIGNAL_OFFER,
    amount: FULL_SIGNAL_CHECK_CENTS, currency: FULL_SIGNAL_CHECK_CURRENCY,
    name, email, businessName, website, industry, question,
    paymentIntentId: created.id, clientSecret: created.clientSecret, paymentMethodTypes: methods, createdAt: now, updatedAt: now,
  };
  await saveOrder(order);
  return {
    status: 201,
    body: { clientSecret: created.clientSecret, publishableKey: pk, orderId, amount: FULL_SIGNAL_CHECK_CENTS, currency: FULL_SIGNAL_CHECK_CURRENCY, payment_method_types: methods },
  };
}

function safeEqual(a: string, b: string) {
  const left = Buffer.from(a);
  const right = Buffer.from(b);
  if (left.length !== right.length) return false;
  return crypto.timingSafeEqual(left, right);
}

export async function readFullSignalStatus(paymentIntentId: string, clientSecret: string) {
  const order = await readOrderByPaymentIntent(paymentIntentId);
  if (!order || !clientSecret || !safeEqual(order.clientSecret, clientSecret)) return { status: 404, body: { error: "unknown_payment" } };
  const links = order.emailSentAt ? { reportUrl: reportLinks(order.token).html, pdfUrl: reportLinks(order.token).pdf } : {};
  return {
    status: 200,
    body: {
      status: order.emailSentAt ? "fulfilled" : order.status,
      orderId: order.orderId,
      ...links,
    },
  };
}

export async function handleFullSignalWebhook(raw: Buffer, signature: string | undefined, deps: FulfillDeps = {}): Promise<{ status: number; body: Record<string, unknown> }> {
  await loadOptionalEnvFile();
  const secret = process.env.STRIPE_WEBHOOK_SECRET || "";
  if (!secret) return { status: 500, body: { error: "webhook_not_configured" } };
  let stripe: ReturnType<typeof stripeClient>;
  try { stripe = stripeClient(); } catch { return { status: 500, body: { error: "webhook_not_configured" } }; }
  let event: Stripe.Event;
  try {
    event = stripe.webhooks.constructEvent(raw, signature || "", secret);
  } catch {
    return { status: 400, body: { error: "invalid_signature" } };
  }
  if (event.type !== "payment_intent.succeeded") return { status: 200, body: { received: true, ignored: event.type } };
  const pi = event.data.object as Stripe.PaymentIntent;
  if (pi.metadata?.offer !== FULL_SIGNAL_OFFER) return { status: 200, body: { received: true, ignored: "offer" } };
  const order = await readOrderByPaymentIntent(pi.id);
  if (!order || (pi.metadata.orderId && pi.metadata.orderId !== order.orderId)) {
    return { status: 200, body: { received: true, ignored: "unknown_order" } };
  }
  const amountReceived = typeof pi.amount_received === "number" ? pi.amount_received : pi.amount;
  if (pi.amount !== FULL_SIGNAL_CHECK_CENTS || pi.currency !== FULL_SIGNAL_CHECK_CURRENCY || amountReceived !== FULL_SIGNAL_CHECK_CENTS) {
    if (!order.emailSentAt) await updateOrder(order.orderId, { status: "rejected", rejectedReason: "amount" });
    console.error("[FullSignalCheck] Refused payment that was not $49.00 USD.", pi.id);
    return { status: 200, body: { received: true, rejected: "amount" } };
  }
  if (!order.emailSentAt) await updateOrder(order.orderId, { status: "paid", paidAt: order.paidAt || new Date().toISOString() });
  const result: FulfillOutcome = await fulfillPaidOrder(order.orderId, deps);
  return { status: result.status, body: { received: true, duplicate: result.duplicate, reason: result.reason } };
}
