import { useMemo } from "react";
import Navbar from "@/components/Navbar";
import Footer from "@/components/Footer";
import { ReportDeliveryStatus } from "@/components/FullSignalCheckCheckout";

export default function SignalCheckFullConfirmation() {
  const query = useMemo(() => new URLSearchParams(window.location.search), []);
  const paymentIntent = query.get("payment_intent") || "";
  const clientSecret = query.get("payment_intent_client_secret") || "";
  const redirectStatus = query.get("redirect_status") || "";
  const failed = redirectStatus === "failed";

  return (
    <div className="min-h-screen bg-[#0a0a0a] text-white flex flex-col">
      <Navbar />
      <main className="flex-1 px-6 py-28">
        <div className="max-w-xl mx-auto text-center">
          <p className="text-sm font-medium uppercase tracking-widest text-[#00d4ff]">Full Signal Check</p>
          <h1 className="mt-3 text-3xl font-bold">{failed ? "The payment didn't go through" : "Thanks. We're on it."}</h1>
          {failed ? (
            <p className="mt-4 text-gray-400">
              Nothing is finished until Stripe confirms the payment. You can return to the{" "}
              <a className="text-[#00d4ff]" href="/signal-check/full">Full Signal Check</a> and try again.
            </p>
          ) : paymentIntent && clientSecret ? (
            <ReportDeliveryStatus paymentIntent={paymentIntent} clientSecret={clientSecret} />
          ) : (
            <p className="mt-4 text-gray-400">
              If you just paid, the receipt from Stripe is in your email and the report follows in a separate message within one business day.
              If you don't see it, write to admin@beaconlabs.ai and include the email you paid with.
            </p>
          )}
        </div>
      </main>
      <Footer />
    </div>
  );
}
