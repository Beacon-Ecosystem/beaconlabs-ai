import Footer from "@/components/Footer";
import Navbar from "@/components/Navbar";

/**
 * Beacon Labs Refund and Cancellation Policy (DRAFT — pending Bob Burr review).
 * Items marked [CONFIRM] require Bob Burr's confirmation before live publication.
 */
export default function Refund() {
  return (
    <div className="min-h-screen bg-[#0a0a0a] text-white">
      <Navbar />
      <main className="px-6 py-28">
        <article className="mx-auto max-w-3xl rounded-2xl border border-white/10 bg-white/[0.03] p-7 sm:p-10">
          <p className="mb-3 font-mono text-xs uppercase tracking-[0.18em] text-[#00d4ff]">Beacon Labs · Legal</p>
          <h1 className="mb-4 text-4xl font-bold">Refund and Cancellation Policy</h1>
          <p className="mb-10 text-sm text-gray-400">
            Last updated: [CONFIRM — publication date] · Effective: [CONFIRM — publication date]
          </p>

          <div className="space-y-8 text-gray-300 leading-relaxed">
            <section>
              <p>
                This policy applies to purchases made directly from <strong>Beacon Momentum LLC</strong> through{" "}
                <strong>beaconlabs.ai</strong>. Our{" "}
                <a className="text-[#00d4ff] underline" href="/terms">Terms of Use</a> remain part of this policy and
                control if there is a conflict.{" "}
                <strong>
                  We take Apple Pay, Google Pay, and all major credit cards. We do not offer financing. We are not a
                  bank.
                </strong>
              </p>
            </section>

            <section>
              <h2 className="mb-2 text-xl font-semibold text-white">1. Full Signal Check ($49 one time)</h2>
              <p>
                The Full Signal Check is an automated PDF report delivered within one business day. Payments are
                non-refundable once the report is generated and emailed, except where required by law [CONFIRM]. Your
                $49 fee is credited in full toward a $297 Signal Check Working Session booked within 14 days.
              </p>
            </section>

            <section>
              <h2 className="mb-2 text-xl font-semibold text-white">2. Signal Check Working Session ($297 one time)</h2>
              <p>
                Within one business day of purchase, we confirm whether we can help. <strong>If we cannot help, you
                get a full refund.</strong> Once fit is confirmed and preparation begins (delivered within seven
                business days), the payment is non-refundable except where required by law [CONFIRM].
              </p>
            </section>

            <section>
              <h2 className="mb-2 text-xl font-semibold text-white">3. Growth Blueprint ($997 one time)</h2>
              <p>
                Your full $997 payment is credited toward any later engagement with Beacon Labs [CONFIRM credit
                expiration window, if any]. If we determine within one business day that we cannot help, you receive a
                full refund; once custom research and writing begin, the fee is non-refundable except where required
                by law [CONFIRM].
              </p>
            </section>

            <section>
              <h2 className="mb-2 text-xl font-semibold text-white">4. Get Found Fix-It ($1,497 one time)</h2>
              <p>
                Full refund if cancelled in writing before implementation work or access onboarding begins, or if we
                determine we cannot complete the scope [CONFIRM]. Once implementation begins, payments are
                non-refundable for work performed, except where required by law [CONFIRM].
              </p>
            </section>

            <section>
              <h2 className="mb-2 text-xl font-semibold text-white">5. Written Operator Retainer ($1,500/month)</h2>
              <p>
                Requires a <strong>three-month minimum</strong>, then continues <strong>month to month</strong>. Each
                month is paid in full; this is not financing. After the three-month minimum, write to{" "}
                <a className="text-[#00d4ff] underline" href="mailto:hello@beaconlabs.ai">hello@beaconlabs.ai</a> to
                stop future monthly billing [CONFIRM notice window before next billing date]. Cancellation stops
                future charges and does not refund the current paid month.
              </p>
            </section>

            <section>
              <h2 className="mb-2 text-xl font-semibold text-white">
                6. Private AI Setup for Business &amp; 90-Day Operator Engagement ($15,000)
              </h2>
              <p>
                Both engagements are scoped in writing first and governed by a separate Statement of Work (SOW), which
                specifies deposit, milestone, cancellation, and refund terms before payment [CONFIRM].
              </p>
            </section>

            <section>
              <h2 className="mb-2 text-xl font-semibold text-white">7. Payment Problems &amp; Duplicate Charges</h2>
              <p>
                If you believe a charge was made in error or duplicated, email{" "}
                <a className="text-[#00d4ff] underline" href="mailto:hello@beaconlabs.ai">hello@beaconlabs.ai</a> or{" "}
                <a className="text-[#00d4ff] underline" href="mailto:support@beaconmomentum.com">support@beaconmomentum.com</a>{" "}
                before initiating a chargeback, including your checkout email, charge date, and last four digits of
                the payment method. Initiating a chargeback without contacting us first may pause active deliverables
                while the matter is reviewed, without limiting any non-waivable legal rights.
              </p>
            </section>
          </div>
        </article>
      </main>
      <Footer />
    </div>
  );
}
