import Footer from "@/components/Footer";
import Navbar from "@/components/Navbar";

/**
 * Beacon Labs Privacy Policy (DRAFT — pending Bob Burr review).
 * Items marked [CONFIRM] require Bob Burr's confirmation before live publication.
 */
export default function Privacy() {
  return (
    <div className="min-h-screen bg-[#0a0a0a] text-white">
      <Navbar />
      <main className="px-6 py-28">
        <article className="mx-auto max-w-3xl rounded-2xl border border-white/10 bg-white/[0.03] p-7 sm:p-10">
          <p className="mb-3 font-mono text-xs uppercase tracking-[0.18em] text-[#00d4ff]">Beacon Labs · Legal</p>
          <h1 className="mb-4 text-4xl font-bold">Privacy Policy</h1>
          <p className="mb-10 text-sm text-gray-400">
            Last updated: [CONFIRM — publication date] · Effective: [CONFIRM — publication date]
          </p>

          <div className="space-y-8 text-gray-300 leading-relaxed">
            <section>
              <h2 className="mb-2 text-xl font-semibold text-white">1. Who We Are</h2>
              <p>
                Beacon Labs is a service of <strong>Beacon Momentum LLC</strong>, a Wyoming limited liability company
                (registered office: 1309 Coffeen Avenue, Suite 19387, Sheridan, Wyoming 82801; mailing address:
                PO Box 244, Cheshire, Massachusetts 01225). Although Beacon Momentum LLC is a United States company
                that does not actively market outside the United States, we extend GDPR-equivalent rights to all
                visitors and clients regardless of location.
              </p>
              <p className="mt-3">
                Privacy contact:{" "}
                <a className="text-[#00d4ff] underline" href="mailto:hello@beaconlabs.ai">hello@beaconlabs.ai</a>{" "}
                or{" "}
                <a className="text-[#00d4ff] underline" href="mailto:support@beaconmomentum.com">support@beaconmomentum.com</a>{" "}
                · (888) 437-7657.
              </p>
            </section>

            <section>
              <h2 className="mb-2 text-xl font-semibold text-white">2. Information We Collect</h2>
              <p>
                <strong>Information you provide directly:</strong> When you request a Free Signal Check preview,
                purchase a paid offer (Full Signal Check, Working Session, Growth Blueprint, Get Found Fix-It,
                Written Operator Retainer, Private AI Setup scoping, or 90-Day Operator Engagement), or email us,
                we collect your name, email address, business name, website URL, industry, project notes, and
                billing/payment information handled directly by Stripe. Please do not send sensitive personal data
                or account passwords by form or email; where site or profile access is needed for implementation, we
                agree in writing on how access is granted.
              </p>
              <p className="mt-3">
                <strong>Information collected automatically:</strong> We collect limited, aggregate usage metrics
                (such as page views, referring URLs, general device category, and country-level region) through{" "}
                <strong>Umami</strong>, our self-hosted, cookie-free analytics platform. We do not use advertising
                cookies, cross-site tracking pixels, or individual ad profiles.
              </p>
            </section>

            <section>
              <h2 className="mb-2 text-xl font-semibold text-white">3. How We Use Information</h2>
              <p>
                We use your information to review your public website, deliver Signal Check previews and paid reports,
                confirm fit, deliver written briefs and Fix-It work, process payments, honor credits and cancellations,
                maintain accounting and tax records, and protect site security. We do not sell your personal
                information to third parties and we do not use your data for third-party advertising.
              </p>
            </section>

            <section>
              <h2 className="mb-2 text-xl font-semibold text-white">4. Service Providers &amp; Processing Systems</h2>
              <ul className="list-disc space-y-2 pl-5">
                <li>
                  <strong>Stripe:</strong> Payment processing (Apple Pay, Google Pay, and major credit cards). Card
                  and wallet details go straight to Stripe; Beacon Labs never sees or stores them.
                </li>
                <li>
                  <strong>SendGrid (Twilio):</strong> Transactional email delivery for receipts, Signal Check reports,
                  and written client notices.
                </li>
                <li>
                  <strong>Umami Analytics (self-hosted):</strong> Cookie-free, aggregate website traffic analytics.
                </li>
                <li>
                  <strong>Local Ollama Processing (Beacon self-hosted hardware):</strong> Public website text and
                  business context submitted for Signal Check analysis may be processed on Beacon Momentum LLC&apos;s
                  private local hardware in Cheshire, Massachusetts, rather than sent to third-party AI training pools.
                  {" "}[CONFIRM whether any cloud LLM fallback should be noted here.]
                </li>
                <li>
                  <strong>DigitalOcean &amp; Cloudflare:</strong> Self-hosted application hosting, intake/order
                  records, security, and content delivery.
                </li>
              </ul>
            </section>

            <section>
              <h2 className="mb-2 text-xl font-semibold text-white">5. Retention &amp; Your Rights</h2>
              <p>
                We retain intake submissions, reports, and business records only as long as reasonably needed to
                deliver services, honor credits, respond to inquiries, and meet legal and tax obligations.
                {" "}[CONFIRM concrete retention window for free Signal Check logs if desired.]
              </p>
              <p className="mt-3">
                You may request access to, correction of, or deletion of your personal information (subject to legal
                and accounting recordkeeping needs) by emailing{" "}
                <a className="text-[#00d4ff] underline" href="mailto:hello@beaconlabs.ai">hello@beaconlabs.ai</a>{" "}
                from the email address used for your submission or order.
              </p>
            </section>
          </div>
        </article>
      </main>
      <Footer />
    </div>
  );
}
