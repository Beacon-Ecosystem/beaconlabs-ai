import Navbar from "@/components/Navbar";
import Footer from "@/components/Footer";
import FullSignalCheckCheckout from "@/components/FullSignalCheckCheckout";
import { FULL_SIGNAL_CHECK_CREDIT_NOTE, FULL_SIGNAL_CHECK_LABEL, workingSessionHref } from "@/lib/offers";
import { ArrowRight } from "lucide-react";
import OfferFacts from "@/components/OfferFacts";
import { FULL_SIGNAL_CHECK_PLAIN, fullSignalCheckFaqs } from "@/lib/offerFaqs";

export default function SignalCheckFull() {
  return (
    <div className="min-h-screen bg-[#0a0a0a] text-white">
      <Navbar />
      <main className="px-6 pt-28 pb-20">
        <div className="max-w-3xl mx-auto">
          <p className="text-sm font-medium uppercase tracking-widest text-[#00d4ff]">Automated PDF report</p>
          <h1 className="mt-3 text-4xl md:text-5xl font-bold leading-tight">Full Signal Check. {FULL_SIGNAL_CHECK_LABEL}.</h1>
          <p className="mt-4 text-lg text-gray-400">
            A multi-page read of the public site, prepared automatically and emailed to you within one business day with a private PDF link.
            The free first read is still there if you want a person to look before you pay.
          </p>
          <p className="mt-4 text-gray-300">{FULL_SIGNAL_CHECK_CREDIT_NOTE}</p>
          <div className="mt-8" id="full-signal-check">
            <FullSignalCheckCheckout />
          </div>
          <div className="mt-8 flex flex-wrap gap-4 text-sm">
            <a href="/signal-check#signal-check-form" className="text-[#00d4ff] font-semibold">Start with the free first read</a>
            <a href={workingSessionHref()} className="inline-flex items-center gap-1 text-gray-300 font-semibold">
              Or book the $297 Working Session <ArrowRight className="w-4 h-4" />
            </a>
          </div>
        </div>
        <OfferFacts plain={FULL_SIGNAL_CHECK_PLAIN} faqs={fullSignalCheckFaqs} />
      </main>
      <Footer />
    </div>
  );
}
