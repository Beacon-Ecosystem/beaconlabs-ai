import { describe, expect, it } from "vitest";
import { readFileSync, existsSync } from "node:fs";
import { resolve } from "node:path";

const src = (p: string) => readFileSync(resolve(process.cwd(), p), "utf8");

describe("Beacon Labs three-door site (Nov 2026 cleanup)", () => {
  it("redirects the retired catalog and funnel routes", () => {
    const app = src("client/src/App.tsx");
    for (const route of ["/pricing", "/services", "/ecommerce", "/coaches"]) {
      expect(app).toMatch(new RegExp(`path=\\{"${route}"\\}>\\s*<Redirect`));
    }
    for (const f of ["PricingPage", "GrowthBlueprint", "BlueprintThankYou", "Ecommerce", "Coaches", "Services"]) {
      expect(existsSync(resolve(process.cwd(), `client/src/pages/${f}.tsx`))).toBe(false);
    }
  });

  it("shows the three approved offers and no performance or call promises", () => {
    const home = src("client/src/pages/Home.tsx");
    const sc = src("client/src/pages/SignalCheck.tsx");
    const offers = src("client/src/lib/offers.ts");
    expect(home).toContain("Signal Check Working Session");
    expect(home).toContain("90-Day Operator Engagement");
    expect(home).toContain("$15,000");
    expect(home).toContain("$6,000 a month");
    expect(home).toContain("within five business days");
    expect(offers).toContain('WORKING_SESSION_PAYMENT_LINK = "/working-session/"');
    expect(offers).toContain('FULL_SIGNAL_CHECK_LABEL = "$49"');
    expect(offers).toContain("The $49 Full Signal Check can be credited toward a $297 Working Session booked within 14 days.");
    expect(sc).toContain("Full Signal Check");
    expect(sc).toContain("FULL_SIGNAL_CHECK_CREDIT_NOTE");
    expect(sc).toContain("$297");
    const all = home + sc + src("client/src/components/Navbar.tsx") + src("client/src/components/Footer.tsx");
    for (const banned of ["ROAS", "Strategy Call", "strategy call", "24/7", "Slack channel", "discovery call", "guarantee", "does not begin an automatic scan"]) {
      expect(all).not.toContain(banned);
    }
  });

  it("retires the Blueprint checkout and audit API", () => {
    const server = src("server/index.ts");
    expect(server).toContain('app.all(["/api/blueprint/*", "/api/audit"]');
    expect(server).toContain("mountLabsAwareWebhook");
    // BO-101 (Dec 31, 2026): /growth-blueprint is back, with its own on-site checkout; the old /api/blueprint/* stays retired.
    expect(src("client/src/App.tsx")).not.toContain('path={"/growth-blueprint"}');
    expect(server).not.toContain("/api/blueprint/checkout");
    const flow = src("server/fullSignalCheck/stripeFlow.ts");
    const price = src("server/fullSignalCheck/config.ts");
    expect(flow).toContain("paymentIntents.create");
    expect(flow).not.toContain("automatic_payment_methods");
    expect(flow).toContain('allowed_payment_method_types: ["card"]');
    expect(price).toContain("FULL_SIGNAL_CHECK_CENTS = 4900");
    expect(flow).toContain('offer: FULL_SIGNAL_OFFER');
    expect(src("ops/nginx/beaconlabs-ai.conf")).toMatch(/location = \/api\/generate-report-page \{\s*return 410;/);
  });

  it("prerenders the headlines and copy visitors actually see", () => {
    const prerender = src("scripts/prerender-routes.mjs");
    const home = src("client/src/pages/Home.tsx");
    const sc = src("client/src/pages/SignalCheck.tsx");
    const full = src("client/src/pages/SignalCheckFull.tsx");
    expect(home).toContain("Find the signal.");
    expect(home).toContain("Choose the next move.");
    expect(prerender).toContain("Find the signal. Choose the next move.");
    expect(prerender).toContain("I run Beacon Labs myself, from a private AI lab in my home.");
    expect(prerender).not.toContain("Bob Burr, operator for organizations in transition.</h1>");
    expect(sc).toContain("Start with the question.");
    expect(prerender).toContain("Start with the question. Choose the next step on purpose.");
    expect(prerender).not.toContain("Signal Check: A Free Written Look at Your Business");
    expect(full).toContain("Full Signal Check. {FULL_SIGNAL_CHECK_LABEL}.");
    expect(prerender).toContain("Full Signal Check. $49.");
  });

  it("returns a real 404 with noindex for unknown URLs", () => {
    const server = src("server/index.ts");
    const nginx = src("ops/nginx/beaconlabs-ai.conf");
    const notFound = src("client/public/404.html");
    expect(server).not.toContain('res.sendFile(path.join(staticPath, "index.html"))');
    expect(server).toContain("Unknown URLs must be a real 404");
    expect(server).toContain("404.html");
    expect(server).toContain("X-Robots-Tag");
    expect(nginx).toContain("try_files $uri $uri/ =404;");
    expect(nginx).toContain("error_page 404 /404.html;");
    expect(nginx).not.toContain("@beaconlabs_spa_entry");
    expect(notFound).toContain('content="noindex, nofollow"');
    expect(notFound).toContain("Page not found");
  });

  it("adds the approved business line, Home-Lab Pack footer link, and money-page FAQs", () => {
    const line =
      "Beacon Momentum LLC is a Wyoming company run by Bob Burr from his home AI lab in Cheshire, Massachusetts. Its sites are Beacon Momentum, Beacon Labs, Beacon Trading, Beacon Community, Trusted Internet Marketing, Digital Grandpa (Bob Burr's pen name) and Hollow Threads.";
    expect(src("client/src/lib/businessLine.ts")).toContain(line);
    expect(src("client/src/components/Footer.tsx")).toContain("https://beaconmomentum.com/home-lab-pack");
    expect(src("client/src/components/Footer.tsx")).toContain("BUSINESS_LINE");
    expect(src("client/public/llms.txt")).toContain(line);
    expect(src("client/public/working-session/index.html")).toContain(line);
    expect(src("scripts/prerender-routes.mjs")).toContain(line);
    expect(src("client/src/pages/SignalCheck.tsx")).toContain("OfferFacts");
    expect(src("client/src/pages/SignalCheckFull.tsx")).toContain("OfferFacts");
    expect(src("client/public/working-session/index.html")).toContain("Plain answer");
    expect(src("client/src/lib/offerFaqs.ts")).toContain("$49 one time");
    expect(src("client/src/lib/offerFaqs.ts")).toContain("$297 one time");
    const all = src("client/src/pages/Home.tsx") + src("client/src/components/Footer.tsx") + src("client/public/llms.txt");
    for (const banned of ["medically retired", "semi-retired", "Sandy"]) {
      expect(all).not.toContain(banned);
    }
  });
});
