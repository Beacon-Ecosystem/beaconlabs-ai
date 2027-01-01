import Footer from "@/components/Footer";
import Navbar from "@/components/Navbar";

/**
 * Beacon Labs Terms of Use (DRAFT — pending Bob Burr review).
 * Items marked [CONFIRM] require Bob Burr's confirmation before live publication.
 */
export default function Terms() {
  return (
    <div className="min-h-screen bg-[#0a0a0a] text-white">
      <Navbar />
      <main className="px-6 py-28">
        <article className="mx-auto max-w-3xl rounded-2xl border border-white/10 bg-white/[0.03] p-7 sm:p-10">
          <p className="mb-3 font-mono text-xs uppercase tracking-[0.18em] text-[#00d4ff]">Beacon Labs · Legal</p>
          <h1 className="mb-4 text-4xl font-bold">Terms of Use</h1>
          <p className="mb-10 text-sm text-gray-400">
            Last updated: [CONFIRM — publication date] · Effective: [CONFIRM — publication date]
          </p>

          <div className="space-y-8 text-gray-300 leading-relaxed">
            <section>
              <h2 className="mb-2 text-xl font-semibold text-white">1. Agreement &amp; Eligibility</h2>
              <p>
                These Terms of Use govern your access to <strong>beaconlabs.ai</strong> and all Beacon Labs services
                provided by <strong>Beacon Momentum LLC</strong>, a Wyoming limited liability company. You must be at
                least 18 years old and authorized to bind any organization on whose behalf you purchase or request
                services.
              </p>
            </section>

            <section>
              <h2 className="mb-2 text-xl font-semibold text-white">2. Offers &amp; Scope (USD)</h2>
              <ul className="list-disc space-y-2.5 pl-5">
                <li>
                  <strong>Signal Check Preview (Free):</strong> A short written first read of your public website and
                  one question, provided as capacity allows.
                </li>
                <li>
                  <strong>Full Signal Check ($49 one time):</strong> Automated multi-page PDF audit delivered by email
                  within one business day. Credited in full toward a $297 Working Session booked within 14 days.
                </li>
                <li>
                  <strong>Signal Check Working Session ($297 one time):</strong> Up to seven prioritized findings,
                  30/60/90-day action brief, 15-minute recorded walkthrough, and one round of written follow-up
                  questions within 14 days. Confirmed within one business day whether we can help (full refund if we
                  cannot); delivered within seven business days, all in writing, no calls.
                </li>
                <li>
                  <strong>Growth Blueprint ($997 one time):</strong> Custom written growth roadmap, competitive
                  deep-dive, AI-search implementation plan, and 90-day action plan, all in writing, no calls. Full $997
                  is credited toward any later engagement with Beacon Labs. [CONFIRM expiration window, if any.]
                </li>
                <li>
                  <strong>Get Found Fix-It ($1,497 one time):</strong> Done-for-you local search and AI visibility
                  fixes with a written before-and-after record and short recorded walkthrough, delivered within 10
                  business days after required access is provided in writing (never by sending passwords over email).
                </li>
                <li>
                  <strong>Written Operator Retainer ($1,500/month):</strong> Ongoing monthly written reviews, fixes,
                  one-business-day written answers, and quarterly re-checks. Three-month minimum, then month to month.
                  Each month is paid in full; this is not financing.
                </li>
                <li>
                  <strong>Private AI Setup for Business (Custom Scope):</strong> Scoped in writing before work begins
                  under a separate written quote or Statement of Work.
                </li>
                <li>
                  <strong>90-Day Operator Engagement ($15,000):</strong> Takes two engagements at a time; governed by
                  a separate written Statement of Work. [CONFIRM payment schedule summary if desired.]
                </li>
              </ul>
            </section>

            <section>
              <h2 className="mb-2 text-xl font-semibold text-white">3. Payment Terms</h2>
              <p>
                <strong>
                  We take Apple Pay, Google Pay, and all major credit cards. We do not offer financing. We are not a
                  bank.
                </strong>{" "}
                Payments are processed by Stripe; Beacon Labs never sees or stores your payment card details. Refunds,
                cancellations, and credits are governed by our{" "}
                <a className="text-[#00d4ff] underline" href="/refund">Refund and Cancellation Policy</a>.
              </p>
            </section>

            <section>
              <h2 className="mb-2 text-xl font-semibold text-white">4. No Guarantees of Rankings, Traffic, or Revenue</h2>
              <p>
                Search engines, AI systems, and local directories are controlled by third parties and change
                frequently. We do not promise specific rankings, AI citations, traffic, or revenue. Nothing on
                beaconlabs.ai constitutes legal, tax, financial, or investment advice.
              </p>
            </section>

            <section>
              <h2 className="mb-2 text-xl font-semibold text-white">5. Intellectual Property, Liability &amp; Governing Law</h2>
              <p>
                Beacon Momentum LLC retains ownership of all Beacon Labs frameworks, templates, software, and site
                content. Upon full payment, you receive a perpetual license to use deliverables prepared specifically
                for your business for your own business operations. You retain ownership of your own business content.
              </p>
              <p className="mt-3">
                To the maximum extent permitted by law, Beacon Momentum LLC&apos;s total liability for any claim
                relating to the Services will not exceed the amount you paid for the specific Service giving rise to
                the claim in the preceding 12 months. These Terms are governed by the laws of the State of Wyoming.
                {" "}[CONFIRM standard liability and venue language.]
              </p>
            </section>

            <section>
              <h2 className="mb-2 text-xl font-semibold text-white">6. Contact</h2>
              <p>
                Questions:{" "}
                <a className="text-[#00d4ff] underline" href="mailto:hello@beaconlabs.ai">hello@beaconlabs.ai</a>{" "}
                or{" "}
                <a className="text-[#00d4ff] underline" href="mailto:support@beaconmomentum.com">support@beaconmomentum.com</a>{" "}
                · Beacon Momentum LLC, PO Box 244, Cheshire, MA 01225.
              </p>
            </section>
          </div>
        </article>
      </main>
      <Footer />
    </div>
  );
}
