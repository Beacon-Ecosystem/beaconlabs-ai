import type { OfferFaqItem } from "@/lib/offerFaqs";

export default function OfferFacts({
  plain,
  faqs,
  heading = "Plain answer",
}: {
  plain: string;
  faqs: OfferFaqItem[];
  heading?: string;
}) {
  const faqJson = {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: faqs.map((item) => ({
      "@type": "Question",
      name: item.question,
      acceptedAnswer: { "@type": "Answer", text: item.answer },
    })),
  };

  return (
    <section className="py-16 px-6" aria-labelledby="plain-answer-heading">
      <div className="max-w-3xl mx-auto">
        <h2 id="plain-answer-heading" className="text-3xl font-bold mb-4">
          {heading}
        </h2>
        <p className="text-gray-300 leading-relaxed mb-12">{plain}</p>
        <h2 className="text-3xl font-bold mb-6">Questions people ask</h2>
        <dl className="space-y-6">
          {faqs.map((item) => (
            <div key={item.question} className="border-b border-white/10 pb-6">
              <dt className="text-lg font-semibold mb-2">{item.question}</dt>
              <dd className="text-gray-400 leading-relaxed">{item.answer}</dd>
            </div>
          ))}
        </dl>
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(faqJson) }} />
      </div>
    </section>
  );
}
