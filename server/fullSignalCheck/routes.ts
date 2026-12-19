import express, { type Express, type Request, type Response } from "express";
import type { FulfillDeps } from "./fulfill";
import { readReportFiles, readOrderByToken } from "./store";
import {
  createFullSignalIntent, fullSignalLimited, handleFullSignalWebhook, readFullSignalStatus, resetFullSignalLimits, type PaymentIntentCreator,
} from "./stripeFlow";

export { resetFullSignalLimits };

export type RouteDeps = FulfillDeps & { createPaymentIntent?: PaymentIntentCreator };

function clientIp(req: Request) {
  return String(req.headers["cf-connecting-ip"] || req.headers["x-real-ip"] || req.socket.remoteAddress || "");
}

function privateHeaders(res: Response) {
  res.setHeader("Cache-Control", "private, no-store");
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("X-Robots-Tag", "noindex, nofollow");
  res.setHeader("Referrer-Policy", "no-referrer");
  res.setHeader("Content-Security-Policy", "default-src 'none'; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'");
}

export function mountFullSignalWebhook(app: Express, deps: RouteDeps = {}) {
  // Raw body, registered before express.json(), so Stripe's signature can be checked.
  app.post("/api/signal-check/stripe-webhook", express.raw({ type: "application/json", limit: "1mb" }), async (req, res) => {
    const raw = Buffer.isBuffer(req.body) ? req.body : Buffer.from("");
    const result = await handleFullSignalWebhook(raw, req.header("stripe-signature") || undefined, deps);
    res.status(result.status).json(result.body);
  });
}

export function mountFullSignalRoutes(app: Express, deps: RouteDeps = {}) {
  app.post("/api/signal-check/full/create-intent", async (req, res) => {
    res.setHeader("Cache-Control", "no-store");
    const body = (req.body && typeof req.body === "object" ? req.body : {}) as Record<string, unknown>;
    const result = await createFullSignalIntent(body, clientIp(req), deps.createPaymentIntent);
    res.status(result.status).json(result.body);
  });

  app.get("/api/signal-check/full/status", async (req, res) => {
    res.setHeader("Cache-Control", "no-store");
    if (fullSignalLimited(clientIp(req))) {
      res.status(429).json({ error: "Too many attempts. Please wait a few minutes and try again." });
      return;
    }
    const paymentIntent = typeof req.query.payment_intent === "string" ? req.query.payment_intent : "";
    const clientSecret = typeof req.query.client_secret === "string" ? req.query.client_secret : "";
    const result = await readFullSignalStatus(paymentIntent, clientSecret);
    res.status(result.status).json(result.body);
  });

  app.get("/api/signal-check/reports/:token", async (req, res) => {
    if (fullSignalLimited(`report:${clientIp(req)}`)) {
      res.status(429).json({ error: "Too many attempts." });
      return;
    }
    const order = await readOrderByToken(req.params.token);
    const files = order ? await readReportFiles(order.token) : null;
    if (!order || !files) {
      res.status(404).json({ error: "Report not found." });
      return;
    }
    privateHeaders(res);
    res.type("html").send(files.html);
  });

  app.get("/api/signal-check/reports/:token/pdf", async (req, res) => {
    if (fullSignalLimited(`report:${clientIp(req)}`)) {
      res.status(429).json({ error: "Too many attempts." });
      return;
    }
    const order = await readOrderByToken(req.params.token);
    const files = order ? await readReportFiles(order.token) : null;
    if (!order || !files) {
      res.status(404).json({ error: "Report not found." });
      return;
    }
    privateHeaders(res);
    res.setHeader("Content-Type", "application/pdf");
    res.setHeader("Content-Disposition", "attachment; filename=\"beacon-labs-full-signal-check.pdf\"");
    res.send(files.pdf);
  });
}
