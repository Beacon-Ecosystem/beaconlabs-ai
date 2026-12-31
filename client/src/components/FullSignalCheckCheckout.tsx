import { FormEvent, useEffect, useRef, useState } from "react";
import { trackEvent } from "@/lib/analytics";
import { Elements, PaymentElement, useElements, useStripe } from "@stripe/react-stripe-js";
import { loadStripe, type Stripe } from "@stripe/stripe-js";
import { ArrowRight, Check, FileText, Lock } from "lucide-react";
import { Checkbox } from "@/components/ui/checkbox";
import { FULL_SIGNAL_CHECK_CENTS, FULL_SIGNAL_CHECK_CREDIT_NOTE, FULL_SIGNAL_CHECK_LABEL } from "@/lib/offers";

const industries = [
  "E-Commerce / DTC Brand",
  "Coach / Consultant",
  "Course Creator",
  "SaaS / Software",
  "Local Service Business",
  "Restaurant / Food & Beverage",
  "Health & Wellness",
  "Real Estate",
  "Professional Services",
  "Nonprofit",
  "Other",
];

const included = [
  "A multi-page site and technical audit of the public pages we can fetch",
  "AI and search readability, including structured data, robots.txt, and crawler access",
  "Trust, authority, and conversion checks, with the evidence next to each finding",
  "A prioritized 30/60/90-day action plan",
  "Delivered by email within one business day, with a private report link and a PDF",
];

const fieldClass =
  "w-full px-4 py-3 bg-white/5 border border-white/10 rounded-lg text-white placeholder-gray-500 focus:outline-none focus:border-[#00d4ff]/50 transition-colors";

function apiBase() {
  const configured = import.meta.env.VITE_API_BASE_URL;
  if (configured) return configured;
  if (typeof window !== "undefined" && window.location.hostname === "localhost") return "http://localhost:3005";
  return "";
}

const stripeCache = new Map<string, Promise<Stripe | null>>();
function stripeFor(publishableKey: string) {
  let cached = stripeCache.get(publishableKey);
  if (!cached) {
    cached = loadStripe(publishableKey);
    stripeCache.set(publishableKey, cached);
  }
  return cached;
}

function money(cents: number) {
  return `$${(cents / 100).toFixed(2)}`;
}

export function ReportDeliveryStatus({ paymentIntent, clientSecret }: { paymentIntent: string; clientSecret: string }) {
  const [phase, setPhase] = useState<"waiting" | "fulfilled" | "delayed">("waiting");
  const [links, setLinks] = useState<{ reportUrl?: string; pdfUrl?: string }>({});

  useEffect(() => {
    if (!paymentIntent || !clientSecret) return;
    let stopped = false;
    let tries = 0;
    let timer = 0;
    const tick = async () => {
      try {
        const res = await fetch(
          `${apiBase()}/api/signal-check/full/status?payment_intent=${encodeURIComponent(paymentIntent)}&client_secret=${encodeURIComponent(clientSecret)}`,
        );
        const json = await res.json().catch(() => ({}));
        if (stopped) return;
        if (json.status === "fulfilled") {
          setPhase("fulfilled");
          setLinks({ reportUrl: json.reportUrl, pdfUrl: json.pdfUrl });
          return;
        }
      } catch { /* the email is the durable copy */ }
      tries += 1;
      if (tries >= 8) {
        if (!stopped) setPhase("delayed");
        return;
      }
      timer = window.setTimeout(() => void tick(), 3000);
    };
    void tick();
    return () => {
      stopped = true;
      window.clearTimeout(timer);
    };
  }, [paymentIntent, clientSecret]);

  if (phase === "fulfilled") {
    return (
      <div className="mt-6 space-y-3 text-left">
        <p className="text-gray-300">Your report is ready. The same links are in your email.</p>
        {links.reportUrl && (
          <a className="inline-flex items-center gap-2 text-[#00d4ff] font-semibold" href={links.reportUrl}>
            Read the report <ArrowRight className="w-4 h-4" />
          </a>
        )}
        {links.pdfUrl && (
          <a className="block text-[#00d4ff] font-semibold" href={links.pdfUrl}>
            Download the PDF
          </a>
        )}
      </div>
    );
  }
  return (
    <p className="mt-6 text-gray-400">
      {phase === "delayed"
        ? "Your payment is in. The report is still being prepared, and we will email it to you within one business day. If you don't see it within one business day, write to admin@beaconlabs.ai with the email you paid with."
        : "Your payment is in. We're preparing the report from the public pages on your site and will email it to you within one business day."}
    </p>
  );
}

function PayBox({ amount, name, email, onPaid }: { amount: number; name: string; email: string; onPaid: (paymentIntentId: string) => void }) {
  const stripe = useStripe();
  const elements = useElements();
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const pay = async (event: FormEvent) => {
    event.preventDefault();
    if (!stripe || !elements) {
      setError("The secure payment form is still loading. Please wait a moment and try again.");
      return;
    }
    setBusy(true);
    setError(null);
    const returnUrl = `${window.location.origin}/signal-check/full/confirmation`;
    const result = await stripe.confirmPayment({
      elements,
      redirect: "if_required",
      confirmParams: {
        return_url: returnUrl,
        receipt_email: email,
        payment_method_data: { billing_details: { name, email } },
      },
    });
    if (result.error) {
      setBusy(false);
      setError(result.error.message || "The payment didn't go through. Nothing was charged if you see this message.");
      return;
    }
    if (result.paymentIntent?.status === "succeeded" && result.paymentIntent.id) {
      onPaid(result.paymentIntent.id);
      return;
    }
    setBusy(false);
    setError("The payment is still processing. Once it is confirmed, the report will arrive by email within one business day.");
  };

  return (
    <form onSubmit={pay} className="space-y-4">
      <div className="rounded-lg border border-white/10 bg-[#141414] p-4">
        <PaymentElement options={{ wallets: { applePay: "auto", googlePay: "auto", link: "never" } }} />
      </div>
      {error && <div role="alert" className="p-4 rounded-lg bg-red-500/10 border border-red-500/20 text-red-400 text-sm">{error}</div>}
      <button
        type="submit"
        disabled={busy || !stripe}
        className="w-full flex items-center justify-center gap-2 px-8 py-4 bg-[#00d4ff] text-black font-bold rounded-lg hover:bg-[#00b8d9] transition-colors disabled:opacity-60 disabled:cursor-not-allowed text-lg"
      >
        {busy ? "Confirming with Stripe…" : `Pay ${money(amount)}`}
      </button>
        <p className="text-center text-sm text-gray-300">We take Apple Pay, Google Pay, and all major credit cards. We do not offer financing. We are not a bank.</p>
    </form>
  );
}

export default function FullSignalCheckCheckout() {
  const attemptId = useRef(typeof crypto !== "undefined" && crypto.randomUUID ? crypto.randomUUID() : "");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [businessName, setBusinessName] = useState("");
  const [website, setWebsite] = useState("");
  const [industry, setIndustry] = useState("");
  const [question, setQuestion] = useState("");
  const [companyUrl, setCompanyUrl] = useState("");
  const [consent, setConsent] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [clientSecret, setClientSecret] = useState<string | null>(null);
  const [publishableKey, setPublishableKey] = useState<string | null>(null);
  const [amount, setAmount] = useState(FULL_SIGNAL_CHECK_CENTS);
  const [paidId, setPaidId] = useState<string | null>(null);

  const start = async (event: FormEvent) => {
    event.preventDefault();
    if (!name.trim() || !email.trim() || !businessName.trim() || !website.trim() || !industry) {
      setError("Name, email, business name, website, and industry are required.");
      return;
    }
    if (!consent) {
      setError("Please confirm consent so Beacon Labs can prepare this report and email it to you.");
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(`${apiBase()}/api/signal-check/full/create-intent`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name, email, businessName, website, industry, question, attemptId: attemptId.current, consentToContact: consent, company_url: companyUrl,
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.error || "The payment could not be started. Nothing was charged.");
      if (json.amount !== FULL_SIGNAL_CHECK_CENTS || json.currency !== "usd" || !json.clientSecret || !json.publishableKey) {
        throw new Error("The payment amount didn't match the $49 Full Signal Check. Nothing was charged.");
      }
      setAmount(json.amount);
      setClientSecret(json.clientSecret);
      setPublishableKey(json.publishableKey);
      trackEvent("checkout_start", { offer: "labs-full-signal-check", page: "/signal-check/full", amount: json.amount, currency: "usd" });
    } catch (err) {
      setError(err instanceof Error ? err.message : "The payment could not be started. Nothing was charged.");
    } finally {
      setBusy(false);
    }
  };

  if (paidId && clientSecret) {
    return (
      <div className="rounded-2xl border border-[#00d4ff]/30 bg-[#00d4ff]/5 p-8 text-center">
        <div className="w-16 h-16 rounded-full bg-[#00d4ff]/10 border border-[#00d4ff]/30 flex items-center justify-center mx-auto mb-5">
          <Check className="w-8 h-8 text-[#00d4ff]" />
        </div>
        <h3 className="text-2xl font-bold">Payment received</h3>
        <ReportDeliveryStatus paymentIntent={paidId} clientSecret={clientSecret} />
      </div>
    );
  }

  return (
    <div className="rounded-2xl border border-white/10 bg-white/5 p-6 md:p-8">
      <div className="flex items-start gap-3 mb-6">
        <FileText className="w-6 h-6 text-[#00d4ff] mt-1" />
        <div>
          <h3 className="text-2xl font-bold">Full Signal Check</h3>
          <p className="text-[#00d4ff] font-semibold">{FULL_SIGNAL_CHECK_LABEL} · automated PDF report</p>
        </div>
      </div>
      <ul className="mb-6 space-y-2 text-sm text-gray-300">
        {included.map((item) => (
          <li key={item} className="flex gap-2"><Check className="w-4 h-4 text-[#00d4ff] mt-0.5 shrink-0" />{item}</li>
        ))}
      </ul>
      <p className="mb-6 text-sm text-gray-400">{FULL_SIGNAL_CHECK_CREDIT_NOTE}</p>
      {!clientSecret && (
        <form onSubmit={start} className="space-y-4" noValidate>
          <label className="block text-sm font-medium text-gray-300">Your name <span className="text-[#00d4ff]">*</span>
            <input className={`${fieldClass} mt-1.5`} value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" required maxLength={120} />
          </label>
          <label className="block text-sm font-medium text-gray-300">Email <span className="text-[#00d4ff]">*</span>
            <input className={`${fieldClass} mt-1.5`} type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" required maxLength={254} placeholder="you@yourbusiness.com" />
          </label>
          <label className="block text-sm font-medium text-gray-300">Business name <span className="text-[#00d4ff]">*</span>
            <input className={`${fieldClass} mt-1.5`} value={businessName} onChange={(e) => setBusinessName(e.target.value)} required maxLength={180} />
          </label>
          <label className="block text-sm font-medium text-gray-300">Website <span className="text-[#00d4ff]">*</span>
            <input className={`${fieldClass} mt-1.5`} value={website} onChange={(e) => setWebsite(e.target.value)} inputMode="url" autoComplete="url" required maxLength={500} placeholder="https://yourbusiness.com" />
          </label>
          <label className="block text-sm font-medium text-gray-300">Industry <span className="text-[#00d4ff]">*</span>
            <select className={`${fieldClass} mt-1.5 appearance-none`} value={industry} onChange={(e) => setIndustry(e.target.value)} required>
              <option value="" className="bg-[#1a1a1a]">Select your industry</option>
              {industries.map((item) => <option key={item} value={item} className="bg-[#1a1a1a]">{item}</option>)}
            </select>
          </label>
          <label className="block text-sm font-medium text-gray-300">One question <span className="text-gray-500">(optional)</span>
            <textarea className={`${fieldClass} mt-1.5 resize-none`} rows={3} value={question} onChange={(e) => setQuestion(e.target.value)} maxLength={2000} placeholder="What do you most want the report to answer?" />
          </label>
          <div aria-hidden="true" style={{ position: "absolute", left: "-10000px", width: 1, height: 1, overflow: "hidden" }}>
            <label>Leave this field empty
              <input name="company_url" tabIndex={-1} autoComplete="off" value={companyUrl} onChange={(e) => setCompanyUrl(e.target.value)} />
            </label>
          </div>
          <div className="flex items-start gap-3 rounded-lg border border-white/10 bg-black/10 p-4">
            <Checkbox id="full-signal-consent" checked={consent} onCheckedChange={(checked) => setConsent(checked === true)} className="mt-0.5 border-[#00d4ff]/60 data-[state=checked]:bg-[#00d4ff] data-[state=checked]:text-black" />
            <label htmlFor="full-signal-consent" className="cursor-pointer text-sm leading-relaxed text-gray-300">
              I agree that Beacon Labs may use this information to prepare the Full Signal Check and email it to me. I have read the{" "}
              <a href="/privacy" className="text-[#00d4ff] underline underline-offset-2 hover:text-white">Privacy Notice</a>.
            </label>
          </div>
          {error && <div role="alert" className="p-4 rounded-lg bg-red-500/10 border border-red-500/20 text-red-400 text-sm">{error}</div>}
          <button type="submit" disabled={busy} className="w-full flex items-center justify-center gap-2 px-8 py-4 bg-[#00d4ff] text-black font-bold rounded-lg hover:bg-[#00b8d9] transition-colors disabled:opacity-60 disabled:cursor-not-allowed text-lg">
            {busy ? "Opening the secure payment form…" : "Continue to secure payment"}
          </button>
          <p className="text-center text-sm text-gray-300">We take Apple Pay, Google Pay, and all major credit cards. We do not offer financing. We are not a bank.</p>
          <p className="text-center text-xs text-gray-500 flex items-center justify-center gap-2">
            <Lock className="w-3.5 h-3.5" /> The price is {money(FULL_SIGNAL_CHECK_CENTS)}, set on our server. Card details go to Stripe. Beacon Labs does not store them.
          </p>
        </form>
      )}
      {clientSecret && publishableKey && (
        <div className="space-y-4">
          <p className="text-sm text-gray-400">Paying as {name} · {email}. The report goes to that inbox within one business day.</p>
          <Elements stripe={stripeFor(publishableKey)} options={{ clientSecret, appearance: { theme: "night", variables: { colorPrimary: "#00d4ff", borderRadius: "8px" } } }}>
            <PayBox amount={amount} name={name} email={email} onPaid={setPaidId} />
          </Elements>
          {error && <div role="alert" className="p-4 rounded-lg bg-red-500/10 border border-red-500/20 text-red-400 text-sm">{error}</div>}
        </div>
      )}
    </div>
  );
}
