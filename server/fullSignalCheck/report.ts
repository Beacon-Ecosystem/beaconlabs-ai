import { CREDIT_WINDOW_DAYS, WORKING_SESSION_LABEL } from "./config";
import type { PageSnapshot, SiteAudit } from "./audit";

export type ScoreId = "technical" | "message" | "trust" | "conversion";
export type Scorecard = { id: ScoreId; label: string; score: number; passed: string[]; missed: string[] };
export type ReportEvidence = { url: string; observation: string };
export type ReportFinding = {
  id: string;
  area: ScoreId;
  severity: "high" | "medium" | "low" | "strength";
  title: string;
  detail: string;
  action: string;
  horizon: "30" | "60" | "90";
  evidence: ReportEvidence[];
};
export type FullReport = {
  generatedAt: string;
  businessName: string;
  buyerName: string;
  website: string;
  industry: string;
  question: string;
  synthesisMode: "ollama" | "deterministic_fallback";
  ollamaRetryable: boolean;
  ollamaError?: string;
  executiveSummary: string;
  scores: Scorecard[];
  findings: ReportFinding[];
  plan: { horizon: "30" | "60" | "90"; items: { title: string; detail: string; evidence: string }[] }[];
  workingSessionNote: string;
  pagesRead: { url: string; status: number; title: string | null; ok: boolean; kind: string }[];
  limitations: string[];
  displayDate: string;
  signalScore: number;
  verdict: string;
  crawlers: { name: string; access: "allowed" | "disallowed" | "unspecified" }[];
  health: {
    pagesRead: number;
    https: boolean;
    canonical: boolean;
    robots: boolean;
    sitemap: boolean;
    llms: boolean;
    schema: boolean;
    contact: boolean;
  };
  pdfSource?: "pdf-service" | "chromium" | "local";
};

export type ReportBuyer = { name: string; businessName: string; website: string; industry: string; question: string };

const LABELS: Record<ScoreId, string> = {
  technical: "Technical / AI Readability",
  message: "Message Clarity",
  trust: "Trust & Authority",
  conversion: "Conversion Readiness",
};

function scoreOf(id: ScoreId, checks: { label: string; pass: boolean }[]): Scorecard {
  const passed = checks.filter((c) => c.pass).map((c) => c.label);
  const missed = checks.filter((c) => !c.pass).map((c) => c.label);
  return { id, label: LABELS[id], score: checks.length ? Math.round((100 * passed.length) / checks.length) : 0, passed, missed };
}

function ev(page: { finalUrl: string } | null, observation: string, fallbackUrl: string): ReportEvidence[] {
  return [{ url: page?.finalUrl || fallbackUrl, observation }];
}

export function formatAuditDate(iso: string) {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "the audit date";
  return new Intl.DateTimeFormat("en-US", { month: "long", day: "numeric", year: "numeric", timeZone: "UTC" }).format(d);
}
function creditDate(iso: string) {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "14 days from this report";
  d.setUTCDate(d.getUTCDate() + CREDIT_WINDOW_DAYS);
  return formatAuditDate(d.toISOString());
}

export function workingSessionNote(generatedAt: string) {
  return `The Signal Check Working Session is ${WORKING_SESSION_LABEL}. It includes up to seven findings in priority order, a 30/60/90-day action brief, a 15-minute recorded walkthrough, and one round of written follow-up questions within 14 days. The $49 Full Signal Check can be credited toward a ${WORKING_SESSION_LABEL} Working Session booked within 14 days (by ${creditDate(generatedAt)}).`;
}

function allPages(audit: SiteAudit): PageSnapshot[] {
  return [audit.homepage, ...audit.pages].filter((p): p is PageSnapshot => Boolean(p));
}

export function buildDeterministicReport(audit: SiteAudit, buyer: ReportBuyer, generatedAt = audit.fetchedAt): FullReport {
  const home = audit.homepage;
  const pages = allPages(audit);
  const siteUrl = home?.finalUrl || buyer.website;
  const findings: ReportFinding[] = [];
  const add = (f: ReportFinding) => findings.push(f);

  if (audit.blockedReason) {
    add({
      id: "blocked-target", area: "technical", severity: "high", horizon: "30",
      title: "The address is not a public website we can read",
      detail: "The Full Signal Check only fetches public http and https pages. This address was refused before any request was sent.",
      action: "Reply with the public https address of the site you want read.",
      evidence: ev(null, `Refused before connecting: ${audit.blockedReason}.`, buyer.website),
    });
  } else if (!home?.ok) {
    add({
      id: "homepage-unread", area: "technical", severity: "high", horizon: "30",
      title: "The homepage did not return a readable document",
      detail: "Search tools, AI assistants, and visitors all start at this address. We recorded the response we actually got.",
      action: "Make the homepage answer a normal browser request over https within a few seconds.",
      evidence: ev(home, home?.error ? `Request failed: ${home.error}. HTTP status ${home.status}.` : `HTTP status ${home?.status ?? 0}.`, siteUrl),
    });
  }

  const httpsOk = Boolean(home?.https);
  if (home) {
    add({
      id: "https", area: "technical", severity: httpsOk ? "strength" : "high", horizon: "30",
      title: httpsOk ? "The homepage final address uses HTTPS" : "The homepage final address does not use HTTPS",
      detail: httpsOk ? "The final address we fetched uses https." : "Browsers warn people away from pages that are not served over https.",
      action: "Serve the public site over https and redirect plain http to it.",
      evidence: ev(home, `Final address: ${home.finalUrl}. HTTP status ${home.status}.${home.ok ? "" : " The document itself was not readable."}`, siteUrl),
    });
  }

  const canonicalOk = Boolean(home?.ok && home.canonical);
  const viewportOk = Boolean(home?.ok && home.hasViewport);
  if (home?.ok) {
    add({
      id: "canonical", area: "technical", severity: canonicalOk ? "strength" : "medium", horizon: "60",
      title: canonicalOk ? "The homepage names a canonical address" : "The homepage does not name a canonical address",
      detail: canonicalOk ? "A canonical link tells search tools which address is the one to keep." : "Without a canonical link, near-copies of the page can be treated as separate pages.",
      action: "Add one rel=canonical link on each public page, pointing at the preferred https address.",
      evidence: ev(home, canonicalOk ? `Canonical href: ${home.canonical}.` : "No rel=canonical link in the homepage HTML.", siteUrl),
    });
    add({
      id: "viewport", area: "technical", severity: viewportOk ? "strength" : "medium", horizon: "30",
      title: viewportOk ? "The homepage declares a mobile viewport" : "The homepage does not declare a mobile viewport",
      detail: viewportOk ? "A viewport tag is present, which is the basic signal that the page expects a phone-sized screen." : "Most visitors arrive on a phone. Without a viewport tag, the page may not fit that screen.",
      action: "Add a viewport meta tag that sets the width to the device width.",
      evidence: ev(home, viewportOk ? "A meta name=viewport tag is present." : "No meta name=viewport tag in the homepage HTML.", siteUrl),
    });
  }

  const altKnown = Boolean(home?.ok);
  const altOk = Boolean(home?.ok && (home.images === 0 || home.imagesMissingAlt === 0));
  add({
    id: "image-alt", area: "technical", severity: altOk ? "strength" : altKnown ? "medium" : "low", horizon: "60",
    title: altOk ? "Homepage images have alt text, or the page has no images" : altKnown ? "Some homepage images have no alt text" : "Image alt text could not be counted",
    detail: altOk ? "Alt text is what screen readers and many crawlers use in place of the picture." : altKnown ? "Images without alt text are invisible to screen readers and to crawlers that do not see the picture." : "The homepage HTML did not come back, so this check was not run.",
    action: "Write alt text for every image that carries meaning, and mark decorative images as empty alt.",
    evidence: ev(home, altKnown ? `Images: ${home?.images}. Missing alt text: ${home?.imagesMissingAlt}.` : "Homepage was not readable, so image alt text was not counted.", siteUrl),
  });

  add({
    id: "robots", area: "technical", severity: audit.robots.found ? "strength" : "medium", horizon: "60",
    title: audit.robots.found ? "robots.txt is published" : "robots.txt was not found",
    detail: audit.robots.found ? "A robots.txt file is how you tell crawlers which paths they may fetch." : "We requested /robots.txt and did not get a usable file.",
    action: "Publish a robots.txt that allows public pages and points at your sitemap.",
    evidence: [{ url: audit.robots.url, observation: audit.robots.found ? `HTTP ${audit.robots.status}. Excerpt: ${audit.robots.excerpt || "(empty)"}` : `HTTP ${audit.robots.status}. No robots.txt body.` }],
  });

  add({
    id: "sitemap", area: "technical", severity: audit.sitemap.found ? "strength" : "medium", horizon: "60",
    title: audit.sitemap.found ? "A sitemap is published" : "sitemap.xml was not found",
    detail: audit.sitemap.found ? "A sitemap is the list that helps search tools find the rest of the site." : "We requested /sitemap.xml and did not find a sitemap or sitemap index.",
    action: "Publish a sitemap.xml that lists the public pages, and name it in robots.txt.",
    evidence: [{ url: audit.sitemap.url, observation: audit.sitemap.found ? `HTTP ${audit.sitemap.status}. Location entries counted: ${audit.sitemap.urlCount}.` : `HTTP ${audit.sitemap.status}. No sitemap document.` }],
  });

  add({
    id: "llms", area: "technical", severity: audit.llms.found ? "strength" : "low", horizon: "90",
    title: audit.llms.found ? "llms.txt is published" : "llms.txt was not found",
    detail: audit.llms.found ? "llms.txt is a plain-language file some AI crawlers look for when they summarize a site." : "We requested /llms.txt. It is optional, and it was not there.",
    action: "Publish a short llms.txt that says who you are, what you offer, and which pages to read first.",
    evidence: [{ url: audit.llms.url, observation: audit.llms.found ? `HTTP ${audit.llms.status}. Excerpt: ${audit.llms.excerpt}` : `HTTP ${audit.llms.status}. No llms.txt body.` }],
  });

  const disallowed = audit.robots.crawlers.filter((c) => c.access === "disallowed");
  const aiClear = audit.robots.found && disallowed.length === 0 && !audit.blockedReason;
  add({
    id: "ai-crawlers", area: "technical", severity: disallowed.length ? "medium" : aiClear ? "strength" : "low", horizon: "60",
    title: disallowed.length ? "Some AI crawlers are blocked in robots.txt" : aiClear ? "AI crawlers are not blocked at the site root" : "AI crawler rules are not written down",
    detail: disallowed.length
      ? "A Disallow: / rule for these agents stops them from reading the public site. That can leave AI answers about you thin or out of date."
      : audit.robots.found
        ? "None of the AI crawlers we check are disallowed from the whole site. Unspecified agents follow your * group, if you have one."
        : "There is no robots.txt to name these agents. They are not explicitly blocked, and there is also no file confirming the rules.",
    action: "Decide which AI crawlers may read public pages, and write that in robots.txt. Block private paths, not the whole site, unless that is a deliberate choice.",
    evidence: [{ url: audit.robots.url, observation: audit.robots.crawlers.map((c) => `${c.name}: ${c.access}`).join("; ") }],
  });

  const jsShell = Boolean(home?.jsShell);
  if (jsShell) {
    add({
      id: "js-shell", area: "technical", severity: "high", horizon: "30",
      title: "The homepage is almost empty before scripts run",
      detail: "The HTML we fetched has very little visible text and a script-app root. Crawlers that do not run scripts may see an empty page.",
      action: "Put the main offer and the primary heading in the HTML, not only after JavaScript runs.",
      evidence: ev(home, `Visible words: ${home?.wordCount ?? 0}. The HTML matches an empty app shell.`, siteUrl),
    });
  }

  const titleOk = Boolean(home?.ok && home.title && home.title.length >= 15 && home.title.length <= 70);
  const metaOk = Boolean(home?.ok && home.metaDescription && home.metaDescription.length >= 50 && home.metaDescription.length <= 170);
  const h1 = home?.ok ? home.h1 : [];
  const h1Ok = Boolean(home?.ok && h1.length === 1);
  const ogOk = Boolean(home?.ok && home.ogTitle);
  const wordsOk = Boolean(home?.ok && home.wordCount >= 150);
  if (home?.ok) {
    add({
      id: "title", area: "message", severity: titleOk ? "strength" : home.title ? "low" : "high", horizon: "30",
      title: titleOk ? "The homepage has a usable title" : home.title ? "The homepage title is an awkward length" : "The homepage has no title",
      detail: "The title is the line search results and browser tabs show.",
      action: "Write a homepage title of about 15 to 70 characters that names the business and what it offers.",
      evidence: ev(home, home.title ? `Title (${home.title.length} characters): ${home.title}` : "No <title> text in the homepage HTML.", siteUrl),
    });
    add({
      id: "meta-description", area: "message", severity: metaOk ? "strength" : home.metaDescription ? "low" : "high", horizon: "30",
      title: metaOk ? "The homepage has a meta description" : home.metaDescription ? "The meta description is an awkward length" : "The homepage has no meta description",
      detail: "The meta description is the line many search results show under the title.",
      action: "Write a meta description of about 50 to 170 characters that says who the page is for.",
      evidence: ev(home, home.metaDescription ? `Meta description (${home.metaDescription.length} characters): ${home.metaDescription}` : "No meta name=description in the homepage HTML.", siteUrl),
    });
    add({
      id: "headings", area: "message", severity: h1Ok ? "strength" : h1.length ? "low" : "medium", horizon: "30",
      title: h1Ok ? "The homepage has one main heading" : h1.length ? "The homepage has more than one H1" : "The homepage has no H1",
      detail: "The H1 is the heading a reader, and a crawler, treats as the point of the page.",
      action: "Use one H1 that states the offer, then H2s for the sections under it.",
      evidence: ev(home, h1.length ? `H1s: ${h1.join(" | ")}. H2s: ${(home.h2 || []).slice(0, 4).join(" | ") || "(none)"}.` : "No H1 elements in the homepage HTML.", siteUrl),
    });
    add({
      id: "open-graph", area: "message", severity: ogOk ? "strength" : "low", horizon: "90",
      title: ogOk ? "The homepage has an Open Graph title" : "The homepage has no Open Graph title",
      detail: "Open Graph tags are what chat apps and social sites show when someone pastes the link.",
      action: "Add og:title and og:description that match the page people land on.",
      evidence: ev(home, home.ogTitle ? `og:title: ${home.ogTitle}. og:description: ${home.ogDescription || "(none)"}.` : "No og:title meta tag in the homepage HTML.", siteUrl),
    });
    add({
      id: "visible-copy", area: "message", severity: wordsOk ? "strength" : "medium", horizon: "60",
      title: wordsOk ? "The homepage has enough visible text to explain the offer" : "The homepage has very little visible text",
      detail: "We count words in the HTML after scripts and styles are removed. This is the text a crawler can read without running the page.",
      action: "Say what you do, who it is for, and what to do next, in the HTML of the homepage.",
      evidence: ev(home, `Visible words on the homepage: ${home.wordCount}. Excerpt: ${(home.excerpt || "(none)").slice(0, 220)}`, siteUrl),
    });
  }

  const jsonTypes = Array.from(new Set(pages.flatMap((p) => p.jsonLdTypes)));
  const jsonOk = jsonTypes.length > 0;
  add({
    id: "jsonld", area: "trust", severity: jsonOk ? "strength" : "medium", horizon: "60",
    title: jsonOk ? "Structured data is present" : "No JSON-LD structured data was found",
    detail: jsonOk ? "JSON-LD is the hidden label that tells search tools and AI assistants what the page is." : "We looked for script type=application/ld+json on the pages we fetched and did not find a type.",
    action: "Add JSON-LD for the business (Organization or LocalBusiness) and for the main offer.",
    evidence: ev(home, jsonOk ? `Types found: ${jsonTypes.join(", ")}.` : "No JSON-LD @type on the fetched pages.", siteUrl),
  });

  const about = audit.pages.find((p) => p.kind === "about" && p.ok);
  add({
    id: "about-page", area: "trust", severity: about && about.wordCount >= 40 ? "strength" : "medium", horizon: "90",
    title: about ? "An About page is linked and readable" : "No About page was found from the homepage",
    detail: about ? "We followed an about link from the homepage and read that page." : "Among the links on the homepage, none pointed at an about, team, or story page we could fetch.",
    action: "Link an About page from the homepage and say who stands behind the business.",
    evidence: about
      ? [{ url: about.finalUrl, observation: `Title: ${about.title || "(none)"}. Visible words: ${about.wordCount}.` }]
      : [{ url: siteUrl, observation: audit.discoveredLinks.length ? `Homepage links followed: ${audit.discoveredLinks.join(", ")}.` : "No extra public pages were discovered from the homepage." }],
  });

  const contactLink = pages.some((p) => p.ok && p.hasContactLink);
  add({
    id: "contact-link", area: "trust", severity: contactLink ? "strength" : "high", horizon: "30",
    title: contactLink ? "A phone or email link is on a page we fetched" : "No phone or email link on the pages we fetched",
    detail: "A tel: or mailto: link is a contact path a visitor can use without hunting.",
    action: "Put one phone or email link on the homepage and on the contact page.",
    evidence: ev(pages.find((p) => p.hasContactLink) || home, contactLink ? "A tel: or mailto: link is present in the fetched HTML." : "No tel: or mailto: link in the fetched pages.", siteUrl),
  });

  const social = Array.from(new Set(pages.flatMap((p) => p.socialLinks)));
  add({
    id: "social", area: "trust", severity: social.length ? "strength" : "low", horizon: "90",
    title: social.length ? "Social profile links are on the fetched pages" : "No social profile links on the fetched pages",
    detail: "Profile links help people and search tools connect the site to the same business elsewhere.",
    action: "Link the profiles you actually use from the homepage or footer.",
    evidence: ev(home, social.length ? `Profiles linked: ${social.join(", ")}.` : "No facebook, instagram, linkedin, x, youtube, tiktok, or pinterest links in the fetched HTML.", siteUrl),
  });

  const ctaPages = pages.filter((p) => p.ok && p.ctaPhrases.length);
  const ctaOk = ctaPages.length > 0;
  add({
    id: "cta", area: "conversion", severity: ctaOk ? "strength" : "high", horizon: "30",
    title: ctaOk ? "A clear next step is written on a page we fetched" : "No clear call to action on the pages we fetched",
    detail: "We look for plain phrases such as contact us, get started, schedule, or request a quote in the visible text.",
    action: "Put one next step on the homepage, in words a visitor can act on.",
    evidence: ctaOk
      ? ctaPages.slice(0, 2).map((p) => ({ url: p.finalUrl, observation: `Phrases found: ${p.ctaPhrases.join(", ")}.` }))
      : ev(home, "None of the watched call-to-action phrases appear in the visible text we fetched.", siteUrl),
  });

  const contactPage = audit.pages.find((p) => p.kind === "contact" && p.ok);
  add({
    id: "contact-page", area: "conversion", severity: contactPage ? "strength" : "medium", horizon: "60",
    title: contactPage ? "A contact page is linked and readable" : "No contact page was found from the homepage",
    detail: contactPage ? "We followed a contact link and read that page." : "None of the homepage links we followed landed on a contact page.",
    action: "Link a contact page from the main navigation.",
    evidence: contactPage
      ? [{ url: contactPage.finalUrl, observation: `Title: ${contactPage.title || "(none)"}. Phone or email link: ${contactPage.hasContactLink ? "yes" : "no"}.` }]
      : [{ url: siteUrl, observation: audit.discoveredLinks.length ? `Links followed: ${audit.discoveredLinks.join(", ")}.` : "No extra pages discovered from the homepage." }],
  });

  const pricing = audit.pages.find((p) => p.kind === "pricing" && p.ok);
  const priceOnHome = home?.priceSnippets || [];
  const priceOk = Boolean(pricing) || priceOnHome.length > 0;
  add({
    id: "pricing-signal", area: "conversion", severity: priceOk ? "strength" : "low", horizon: "90",
    title: priceOk ? "A price or a pricing page is visible" : "No pricing page or visible price on the pages we fetched",
    detail: "A price, or a page that owns pricing, helps a visitor decide. Absence here only means we did not see one on the pages we fetched.",
    action: "If you publish prices, link a pricing page from the homepage. If you do not, say how someone asks.",
    evidence: pricing
      ? [{ url: pricing.finalUrl, observation: `Pricing page title: ${pricing.title || "(none)"}.` }]
      : ev(home, priceOnHome.length ? `Price text on the homepage: ${priceOnHome.join(", ")}.` : "No pricing link in the homepage navigation, and no dollar amount in the homepage text we read.", siteUrl),
  });

  const technical = scoreOf("technical", [
    { label: "Homepage returned a document", pass: Boolean(home?.ok) },
    { label: "Served over HTTPS", pass: httpsOk },
    { label: "Canonical link present", pass: canonicalOk },
    { label: "Mobile viewport present", pass: viewportOk },
    { label: "Images have alt text or there are none", pass: altOk },
    { label: "robots.txt published", pass: audit.robots.found },
    { label: "Sitemap published", pass: audit.sitemap.found },
    { label: "llms.txt published", pass: audit.llms.found },
    { label: "AI crawlers not blocked at the root", pass: disallowed.length === 0 && !audit.blockedReason },
    { label: "Homepage is not an empty script shell", pass: Boolean(home?.ok) && !jsShell },
  ]);
  const message = scoreOf("message", [
    { label: "Usable homepage title", pass: titleOk },
    { label: "Usable meta description", pass: metaOk },
    { label: "One H1", pass: h1Ok },
    { label: "Open Graph title", pass: ogOk },
    { label: "At least 150 visible words", pass: wordsOk },
  ]);
  const trust = scoreOf("trust", [
    { label: "JSON-LD structured data", pass: jsonOk },
    { label: "About page with substance", pass: Boolean(about && about.wordCount >= 40) },
    { label: "Phone or email link", pass: contactLink },
    { label: "Social profile link", pass: social.length > 0 },
  ]);
  const conversion = scoreOf("conversion", [
    { label: "Clear call to action", pass: ctaOk },
    { label: "Contact page", pass: Boolean(contactPage) },
    { label: "Phone or email link", pass: contactLink },
    { label: "Pricing page or a visible price", pass: priceOk },
  ]);

  const gaps = findings.filter((f) => f.severity !== "strength");
  const plan = (["30", "60", "90"] as const).map((horizon) => {
    const items = gaps.filter((f) => f.horizon === horizon).map((f) => ({
      title: f.title,
      detail: f.action,
      evidence: f.evidence.map((e) => `${e.observation} (${e.url})`).join(" "),
    }));
    if (!items.length) {
      items.push({
        title: `No ${horizon}-day gap from the pages we fetched`,
        detail: "Nothing in this window rose out of the checks. The Working Session is where reviews, listings, and how AI assistants describe you get read, because those are not on these pages.",
        evidence: "No matching gap in the fetched pages.",
      });
    }
    return { horizon, items };
  });

  const gapTitles = gaps.slice(0, 3).map((g) => g.title);
  const signalScore = Math.round([technical, message, trust, conversion].reduce((sum, score) => sum + score.score, 0) / 4);
  const verdict = signalScore >= 80
    ? `The public pages we fetched are in strong shape.${gapTitles[0] ? ` First in the evidence: ${gapTitles[0]}.` : ""}`
    : signalScore >= 60
      ? `The public site is readable, with a short list of concrete fixes.${gapTitles[0] ? ` First in the evidence: ${gapTitles[0]}.` : ""}`
      : `The fetch shows important gaps before this site reads clearly to visitors and to AI tools.${gapTitles[0] ? ` First in the evidence: ${gapTitles[0]}.` : ""}`;
  const summary = [
    `This Full Signal Check reads only the public pages we fetched for ${buyer.businessName} (${siteUrl}) on ${formatAuditDate(generatedAt)}.`,
    `Scores, counted only from those checks: Technical / AI Readability ${technical.score}/100, Message Clarity ${message.score}/100, Trust & Authority ${trust.score}/100, Conversion Readiness ${conversion.score}/100.`,
    gapTitles.length ? `The first gaps in the evidence: ${gapTitles.join("; ")}.` : "The checks we could run did not surface a high-priority gap on the pages we fetched.",
    buyer.question ? `You asked: “${buyer.question.replace(/\s+/g, " ").slice(0, 400)}”. The findings stay with what the pages show.` : "",
    buyer.industry ? `Industry, as you named it: ${buyer.industry}.` : "",
  ].filter(Boolean).join(" ");

  return {
    generatedAt,
    businessName: buyer.businessName,
    buyerName: buyer.name,
    website: siteUrl,
    industry: buyer.industry,
    question: buyer.question,
    synthesisMode: "deterministic_fallback",
    ollamaRetryable: false,
    executiveSummary: summary,
    scores: [technical, message, trust, conversion],
    findings,
    plan,
    workingSessionNote: workingSessionNote(generatedAt),
    pagesRead: pages.map((p) => ({ url: p.finalUrl || p.requestedUrl, status: p.status, title: p.title, ok: p.ok, kind: p.kind })),
    displayDate: formatAuditDate(generatedAt),
    signalScore,
    verdict,
    crawlers: audit.robots.crawlers,
    health: {
      pagesRead: pages.filter((p) => p.ok).length,
      https: httpsOk,
      canonical: canonicalOk,
      robots: audit.robots.found,
      sitemap: audit.sitemap.found,
      llms: audit.llms.found,
      schema: jsonOk,
      contact: contactLink,
    },
    limitations: [
      "Every finding cites a page we fetched or a file we requested. Nothing here is a ranking, a traffic estimate, or a revenue claim.",
      "We read the homepage, robots.txt, sitemap.xml, llms.txt, and up to four more public pages. If the homepage HTML has no inner links, those pages come from sitemap.xml.",
      "Reviews, map listings, ad accounts, and what an AI assistant says in a live answer are outside this fetch.",
      `Prepared ${formatAuditDate(generatedAt)}. A later change to the site is not in this report.`,
    ],
  };
}

export function reportToLines(report: FullReport): string[] {
  const lines: string[] = [
    report.businessName,
    report.website,
    `Prepared ${report.displayDate || formatAuditDate(report.generatedAt)}`,
    report.industry ? `Industry: ${report.industry}` : "",
    "",
    "Executive summary",
    ...wrap(report.executiveSummary, 72),
    "",
    "Signal scorecard",
  ];
  for (const s of report.scores) {
    lines.push(`${s.label}: ${s.score}/100`);
    if (s.passed.length) lines.push(`  In place: ${s.passed.join("; ")}`);
    if (s.missed.length) lines.push(`  Missing: ${s.missed.join("; ")}`);
  }
  lines.push("", "Pages we fetched");
  for (const p of report.pagesRead) lines.push(`- ${p.ok ? "Read" : "Not read"} (${p.status}) ${p.kind}: ${p.title || "(no title)"} — ${p.url}`);
  lines.push("", "Detailed findings");
  for (const f of report.findings) {
    lines.push("", `${f.severity === "strength" ? "In place" : f.severity.toUpperCase()} · ${f.title}`);
    lines.push(...wrap(f.detail, 72));
    for (const e of f.evidence) lines.push(...wrap(`Evidence: ${e.observation} [${e.url}]`, 72));
    if (f.severity !== "strength") lines.push(...wrap(`Do next: ${f.action}`, 72));
  }
  for (const block of report.plan) {
    lines.push("", `${block.horizon}-day plan`);
    for (const item of block.items) {
      lines.push(`- ${item.title}`);
      lines.push(...wrap(item.detail, 70).map((l) => `  ${l}`));
    }
  }
  if (report.question) {
    lines.push("", "What you asked");
    lines.push(...wrap(report.question, 72));
  }
  lines.push("", "Working Session");
  lines.push(...wrap(report.workingSessionNote, 72));
  lines.push("", "Limits of this report");
  for (const item of report.limitations) lines.push(...wrap(`- ${item}`, 72));
  lines.push("", `Narrative source: ${report.synthesisMode === "ollama" ? "local model, from these findings only" : "assembled directly from these findings"}.`);
  if (report.ollamaRetryable) lines.push("The local model was unreachable. This report is still complete, and a later rerun can refresh the narrative.");
  return lines.filter((l) => l !== undefined);
}

function breakLongToken(token: string, width: number): string[] {
  const parts: string[] = [];
  let buf = "";
  const flush = () => { if (buf) { parts.push(buf); buf = ""; } };
  for (const ch of token) {
    buf += ch;
    if (buf.length >= 16 && /[\/.\-_?&=]/.test(ch)) flush();
    else if (buf.length >= width) flush();
  }
  flush();
  return parts.length ? parts : [token];
}
/** Wrap on spaces. A normal word is never cut in half. Only a long URL-like token breaks at punctuation. */
export function wrapWords(text: string, width: number): string[] {
  const words = text.replace(/\s+/g, " ").trim().split(" ").filter(Boolean);
  if (!words.length) return [""];
  const out: string[] = [];
  let line = "";
  const push = (part: string) => {
    if (!line) line = part;
    else if (line.length + 1 + part.length <= width) line += " " + part;
    else { out.push(line); line = part; }
  };
  for (const word of words) {
    if (word.length <= width) push(word);
    else for (const part of breakLongToken(word, width)) push(part);
  }
  if (line) out.push(line);
  return out;
}
function wrap(text: string, width: number) {
  return wrapWords(text, width);
}
