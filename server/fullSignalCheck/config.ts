// Full Signal Check ($49) configuration.
// Durable orders and PDFs live OUTSIDE the repo. A cron job resets /var/www/beaconlabs-ai
// to main every few minutes, so the default production directory is /var/lib/beaconlabs-ai/signal-check.
import fs from "fs/promises";
import os from "os";
import path from "path";
import Stripe from "stripe";

export const FULL_SIGNAL_CHECK_CENTS = 4900;
export const FULL_SIGNAL_CHECK_CURRENCY = "usd" as const;
export const FULL_SIGNAL_OFFER = "signal-check-full";
export const CREDIT_WINDOW_DAYS = 14;
export const WORKING_SESSION_LABEL = "$297";

const ENV_KEYS = /^(?:STRIPE_|SIGNAL_CHECK_|PDF_SERVICE_|SENDGRID_)/;

let envLoaded = false;
/** Fill unset process env vars from the Signal Check env file. Never overrides values already set. Never logs values. */
export async function loadOptionalEnvFile() {
  if (envLoaded) return;
  envLoaded = true;
  const file = process.env.SIGNAL_CHECK_ENV_FILE || "/etc/beaconlabs-ai/signal-check.env";
  try {
    const text = await fs.readFile(file, "utf8");
    for (const line of text.split("\n")) {
      const m = line.match(/^([A-Z0-9_]+)=(.*)$/);
      if (!m || !ENV_KEYS.test(m[1]) || process.env[m[1]]) continue;
      process.env[m[1]] = m[2];
    }
  } catch { /* optional in dev and tests */ }
}

export function resetEnvFileCache() {
  envLoaded = false;
}

export function dataDir(): string {
  const fromEnv = process.env.SIGNAL_CHECK_DATA_DIR?.trim();
  if (fromEnv) return path.resolve(fromEnv);
  if (process.env.NODE_ENV === "production") return "/var/lib/beaconlabs-ai/signal-check";
  return path.join(os.tmpdir(), "beaconlabs-ai-signal-check");
}

export function publicBaseUrl(): string {
  return (process.env.SIGNAL_CHECK_PUBLIC_BASE_URL || "https://beaconlabs.ai").replace(/\/$/, "");
}

export function reportLinks(token: string) {
  const base = publicBaseUrl();
  return {
    html: `${base}/api/signal-check/reports/${token}`,
    pdf: `${base}/api/signal-check/reports/${token}/pdf`,
  };
}

export function adminEmails(): string[] {
  return (process.env.SIGNAL_CHECK_ADMIN_EMAIL || "admin@beaconlabs.ai")
    .split(",")
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean);
}

export function replyToEmail(): string {
  return (process.env.SIGNAL_CHECK_REPLY_TO || "admin@beaconlabs.ai").trim();
}

export function fromEmail(): string {
  return (process.env.SIGNAL_CHECK_FROM || process.env.LABS_INTAKE_FROM || "hello@beaconlabs.ai").trim();
}

export function ollamaUrl(): string {
  return (process.env.SIGNAL_CHECK_OLLAMA_URL || "http://127.0.0.1:8080").replace(/\/$/, "");
}

export function ollamaModel(): string {
  return process.env.SIGNAL_CHECK_MODEL || "llama3.1:8b";
}

export function fullModelTimeoutMs(): number {
  const n = Number(process.env.SIGNAL_CHECK_FULL_MODEL_TIMEOUT_MS || 8_000);
  return Number.isFinite(n) && n > 0 ? n : 8_000;
}

export function pdfServiceUrl(): string {
  return (process.env.PDF_SERVICE_URL || "http://127.0.0.1:3099").replace(/\/$/, "");
}

export function pdfServiceTimeoutMs(): number {
  const n = Number(process.env.PDF_SERVICE_TIMEOUT_MS || 4_000);
  return Number.isFinite(n) && n > 0 ? n : 4_000;
}

export function stripeClient(): Stripe {
  const key = process.env.STRIPE_SECRET_KEY;
  if (!key) throw Object.assign(new Error("stripe_not_configured"), { code: "stripe_not_configured" });
  return new Stripe(key, { apiVersion: Stripe.API_VERSION });
}

export function publishableKey(): string {
  return process.env.STRIPE_PUBLISHABLE_KEY || "";
}
