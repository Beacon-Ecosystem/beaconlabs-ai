export type OfferFaqItem = { question: string; answer: string };

export const SIGNAL_CHECK_PLAIN =
  "The free Signal Check is a written first look at how your organization shows up on your own site, in search, and when someone asks an AI tool who to trust. You send your website and the one question on your mind. If I can help, you get a short written snapshot within five business days. It is free, with no credit card. It is for founders, small teams, and nonprofits. Nothing is charged. I, Bob Burr, run it myself from Beacon Labs.";

export const FULL_SIGNAL_CHECK_PLAIN =
  "The Full Signal Check is an automated multi-page PDF audit of your public website: visibility, trust signals, crawler access, and AI readiness. It is $49 one time, paid on this site through Stripe. It is for organizations that want the written PDF report. After payment, the report is emailed within one business day with a private PDF link. The $49 is credited toward a $297 Working Session booked within 14 days. Bob Burr runs Beacon Labs; the report itself is prepared automatically.";

export const WORKING_SESSION_PLAIN =
  "The Signal Check Working Session is a written review and a plan you can act on. It is $297 one time. It is for founders, small teams, and nonprofits that want the full picture. I confirm within one business day whether I can help. If I can't, you get a full refund. Delivery is within seven business days. I, Bob Burr, run it. All in writing, no calls.";

export const signalCheckFaqs: OfferFaqItem[] = [
  {
    question: "What is the Signal Check?",
    answer:
      "A free written look at how your organization shows up on your own site, in search, and when someone asks an AI tool who to trust. You send your website and the one question on your mind.",
  },
  {
    question: "What does it cost?",
    answer: "It is free. No credit card.",
  },
  {
    question: "Who is it for?",
    answer: "Founders, small teams, and nonprofits that want a written read before they choose a next step.",
  },
  {
    question: "When do I hear back?",
    answer:
      "A short first read usually arrives within a few minutes. If I can help, the fuller written snapshot follows within five business days.",
  },
  {
    question: "Is there a refund?",
    answer: "Nothing is charged for the free Signal Check.",
  },
  {
    question: "Who runs it?",
    answer: "I do. Bob Burr, from Beacon Labs.",
  },
];

export const fullSignalCheckFaqs: OfferFaqItem[] = [
  {
    question: "What is the Full Signal Check?",
    answer:
      "An automated multi-page PDF audit of your public website, covering visibility, trust signals, crawler access, and AI readiness. It is emailed to you within one business day with a private PDF link.",
  },
  {
    question: "What does it cost?",
    answer: "$49 one time, paid on this site through Stripe.",
  },
  {
    question: "Who is it for?",
    answer:
      "Organizations that want the written PDF report. If you want a person to look before you pay, start with the free Signal Check.",
  },
  {
    question: "When do I get the report?",
    answer: "After payment, the report is emailed within one business day with a private PDF link.",
  },
  {
    question: "Is there a refund?",
    answer:
      "The $49 is a one-time charge. If the payment does not go through, nothing is charged. The $49 can be credited toward a $297 Working Session booked within 14 days. If the report does not arrive, write to hello@beaconlabs.ai with the email you paid with.",
  },
  {
    question: "Who runs it?",
    answer: "Bob Burr runs Beacon Labs. The Full Signal Check report is prepared automatically.",
  },
];

export const workingSessionFaqs: OfferFaqItem[] = [
  {
    question: "What is the Working Session?",
    answer:
      "A written review: up to seven findings in order of what to fix first, a 30/60/90-day action brief, a 15-minute recorded walkthrough, and one round of written follow-up questions within 14 days.",
  },
  {
    question: "What does it cost?",
    answer: "$297 one time, paid on this site through Stripe.",
  },
  {
    question: "Who is it for?",
    answer: "Founders, small teams, and nonprofits that want the full picture and a plan they can act on.",
  },
  {
    question: "When does the work happen?",
    answer:
      "I confirm within one business day whether I can help. Delivery is within seven business days. Follow-up questions are within 14 days.",
  },
  {
    question: "Is there a refund?",
    answer: "If I can't help, you get a full refund.",
  },
  {
    question: "Who runs it?",
    answer: "I do. Bob Burr, from Beacon Labs. Every brief is reviewed by me personally. All in writing, no calls.",
  },
];
