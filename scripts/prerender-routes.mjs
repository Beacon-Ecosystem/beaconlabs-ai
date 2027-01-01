import fs from 'fs';
import path from 'path';

const DIST = path.resolve('dist/public');
const ORIGIN = 'https://beaconlabs.ai';
const OG_IMAGE = ORIGIN + '/brand/beacon-mark-512.png';
const template = fs.readFileSync(path.join(DIST, 'index.html'), 'utf8');

const BUSINESS_LINE =
  "Beacon Momentum LLC is a Wyoming company run by Bob Burr from his home AI lab in Cheshire, Massachusetts. Its sites are Beacon Momentum, Beacon Labs, Beacon Trading, Beacon Community, Trusted Internet Marketing, Digital Grandpa (Bob Burr's pen name) and Hollow Threads.";

const esc = (s) => String(s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const nav = '<header><nav aria-label="Primary"><a href="/">Beacon Labs</a> · <a href="/signal-check">Signal Check (Free preview)</a> · <a href="/signal-check/full">Full Signal Check ($49 PDF)</a> · <a href="/working-session/">Working Session ($297)</a> · <a href="/founder-brief">Founder Brief</a> · <a href="/patchpilot">PatchPilot</a> · <a href="/privacy">Privacy</a> · <a href="https://beaconmomentum.com/home-lab-webinar">Free Webinar · Jan 14</a> · <a href="https://beaconmomentum.com/home-lab-pack">Home-Lab Pack</a></nav></header>';

// Static footer for crawlers and no-JavaScript visitors. It sits inside #root, so React
// replaces it with the real footer on load. Same No AI slop wording and sister-site list
// as the React footer (client/src/components/Footer.tsx).
const staticFooter = '<footer data-static-footer="true" style="padding:24px 16px;font-family:system-ui,sans-serif;font-size:14px;line-height:1.5"><p><a href="https://beaconmomentum.com/about#how-i-use-ai" aria-label="No AI slop. Written or approved by Bob Burr, every word. Read how I use AI." style="display:flex;align-items:center;gap:14px;text-decoration:none;color:inherit;flex-wrap:wrap"><img src="/no-ai-slop-badge.svg" alt="No AI slop: red prohibition circle over the words &quot;AI slop&quot;. Our content is written or approved by Bob Burr." width="60" height="60" style="width:60px;height:60px;flex:0 0 60px"><span style="flex:1 1 240px">Written or approved by Bob Burr, every word. AI tools help with research and production, and where you see Bob on video, it&rsquo;s his own digital avatar speaking words he approved.</span></a></p><nav aria-label="Beacon sister sites"><p>Continue intentionally: <a href="https://beaconmomentum.com">Beacon Momentum</a> · <a href="https://beacontrading.ai">Beacon Trading</a> · <a href="https://beaconcommunity.net">Beacon Community</a> · <a href="https://hollowthreads.store">Hollow Threads</a> · <a href="https://digitalgrandpa.org">Digital Grandpa</a> · <a href="https://beaconmomentum.com/home-lab-pack">Home-Lab Pack</a></p></nav><p>' + esc(BUSINESS_LINE) + '</p><p>Beacon Labs is part of Beacon Momentum, LLC · <a href="/about">About</a> · <a href="/contact">Contact</a> · <a href="/privacy">Privacy notice</a> · <a href="https://beaconmomentum.com/home-lab-webinar">Free Webinar · Jan 14</a></p><nav aria-label="Social profiles"><p style="margin:12px 0 0;line-height:1.8">Follow us: <a href="https://www.youtube.com/@BeaconMomentum" target="_blank" rel="noopener">YouTube</a> · <a href="https://x.com/BeaconMomentum" target="_blank" rel="noopener">X</a> · <a href="https://www.linkedin.com/company/beacon-ai-lab" target="_blank" rel="noopener">LinkedIn — Beacon Labs</a> · <a href="https://www.linkedin.com/company/beacon-momentum" target="_blank" rel="noopener">LinkedIn — Beacon Momentum</a> · <a href="https://www.linkedin.com/in/bobburr" target="_blank" rel="noopener">Bob Burr on LinkedIn</a></p></nav></footer>';

const faqHtml = (plain, faqs) =>
  '<section><h2>Plain answer</h2><p>' + plain + '</p><h2>Questions people ask</h2><dl>' +
  faqs.map((item) => '<dt>' + item.q + '</dt><dd>' + item.a + '</dd>').join('') +
  '</dl></section>';

const faqJson = (faqs) =>
  '<script type="application/ld+json">' + JSON.stringify({
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: faqs.map((item) => ({
      '@type': 'Question',
      name: item.q.replace(/<[^>]+>/g, ''),
      acceptedAnswer: { '@type': 'Answer', text: item.a.replace(/<[^>]+>/g, '') },
    })),
  }) + '</script>';

const signalCheckFaqs = [
  { q: 'What is the Signal Check?', a: 'A free written look at how your organization shows up on your own site, in search, and when someone asks an AI tool who to trust. You send your website and the one question on your mind.' },
  { q: 'What does it cost?', a: 'It is free. No credit card.' },
  { q: 'Who is it for?', a: 'Founders, small teams, and nonprofits that want a written read before they choose a next step.' },
  { q: 'When do I hear back?', a: 'A short first read usually arrives within a few minutes. If I can help, the fuller written snapshot follows within one business day.' },
  { q: 'Is there a refund?', a: 'Nothing is charged for the free Signal Check.' },
  { q: 'Who runs it?', a: 'I do. Bob Burr, from Beacon Labs.' },
];

const fullSignalCheckFaqs = [
  { q: 'What is the Full Signal Check?', a: 'An automated multi-page PDF audit of your public website, covering visibility, trust signals, crawler access, and AI readiness. It is emailed to you within one business day with a private PDF link.' },
  { q: 'What does it cost?', a: '$49 one time, paid on this site through Stripe.' },
  { q: 'Who is it for?', a: 'Organizations that want the written PDF report. If you want a person to look before you pay, start with the free Signal Check.' },
  { q: 'When do I get the report?', a: 'After payment, the report is emailed within one business day with a private PDF link.' },
  { q: 'Is there a refund?', a: 'The $49 is a one-time charge. If the payment does not go through, nothing is charged. The $49 can be credited toward a $297 Working Session booked within 14 days. If the report does not arrive, write to hello@beaconlabs.ai with the email you paid with.' },
  { q: 'Who runs it?', a: 'Bob Burr runs Beacon Labs. The Full Signal Check report is prepared automatically.' },
];

const SIGNAL_CHECK_PLAIN = 'The free Signal Check is a written first look at how your organization shows up on your own site, in search, and when someone asks an AI tool who to trust. You send your website and the one question on your mind. If I can help, you get a short written snapshot within one business day. It is free, with no credit card. It is for founders, small teams, and nonprofits. Nothing is charged. I, Bob Burr, run it myself from Beacon Labs.';
const FULL_SIGNAL_CHECK_PLAIN = 'The Full Signal Check is an automated multi-page PDF audit of your public website: visibility, trust signals, crawler access, and AI readiness. It is $49 one time, paid on this site through Stripe. It is for organizations that want the written PDF report. After payment, the report is emailed within one business day with a private PDF link. The $49 is credited toward a $297 Working Session booked within 14 days. Bob Burr runs Beacon Labs; the report itself is prepared automatically.';

const routes = [
  {
    outFile: 'index.html',
    canonical: ORIGIN + '/',
    title: 'Beacon Labs | Bob Burr, operator for organizations in transition',
    description: 'A written look at your business from Bob Burr, then one honest next step. Async, private, no sales calls.',
    body: nav + '<main><p>Beacon Labs · Bob Burr</p><h1>Find the signal. Choose the next move.</h1><p>I\'m Bob Burr. I run Beacon Labs myself, from a private AI lab in my home. You tell me what\'s getting hard to see, run or hand off. I look, I write down what I found, and I tell you what I\'d do first. It\'s all in writing, on your schedule. No sales calls.</p><p><a href="/signal-check">Send me your question</a> · <a href="#work">See the ways to work with me</a></p><p>I do the analysis on my own equipment, with local AI models. I don\'t paste client details into public AI services.</p><section><h2>What happens after you send it</h2><ol><li>I read what you sent within one business day.</li><li>If I can help, I tell you so and when you\'ll hear back. If I can\'t, I tell you that too.</li><li>You get my findings in writing. Nothing is charged, and nothing starts, unless you choose it.</li></ol></section><section id="work"><h2>Start small. Go as far as you need.</h2><p>Each one is delivered in writing. Start with whichever fits. If you\'re not sure, start with the free Signal Check preview, then the $49 Full Signal Check.</p><article><h3>Signal Check Preview</h3><p>Free</p><p>Send me your website and the one question on your mind. I\'ll look at how your organization shows up today: on your own site, in search, and when someone asks an AI tool who to trust.</p><ul><li>A short written snapshot within one business day</li><li>What I checked and when</li><li>My honest read on what to look at first</li></ul><p>You fill in one form. I read it, and if I can help, the snapshot comes by email. I take a few of these each week.</p><p><a href="/signal-check">Request a Signal Check</a> · <a href="/signal-check/full">Or get the $49 Full Signal Check</a></p></article><article><h3>Full Signal Check</h3><p>$49</p><p>The free preview is a short first read. The Full Signal Check is the full automated report on your public website.</p><ul><li>Multi-page site and technical audit</li><li>AI and search readability, including structured data</li><li>Trust, authority, and conversion checks</li><li>A prioritized 30/60/90-day action plan</li></ul><p><a href="/signal-check/full">Get the $49 Full Signal Check</a></p></article><article><h3>Signal Check Working Session</h3><p>$297</p><p>When you want the full picture and a plan you can act on.</p><ul><li>Up to seven findings, in order of what to fix first</li><li>A 30/60/90-day action brief</li><li>A 15-minute recorded walkthrough you can watch when it suits you</li><li>One round of written follow-up questions within 14 days</li></ul><p>I confirm within one business day whether I can help. If I can\'t, you get a full refund. Delivery is within seven business days. All in writing, no calls.</p><p><a href="/working-session/">Book a Working Session</a></p></article><article><h3>Growth Blueprint</h3><p>$997 one time. Credited in full toward any later engagement.</p><p>The Signal Check shows the data. The Growth Blueprint turns it into a custom, written plan built for your business.</p><ul><li>A 1-on-1 review of every Signal Check finding</li><li>A custom growth roadmap</li><li>A competitive deep-dive</li><li>An AI-search implementation plan</li><li>A 90-day action plan</li></ul><p><a href="/growth-blueprint/">Get the Growth Blueprint</a></p></article><article><h3>Get Found Fix-It</h3><p>$1,497 one time</p><p>I fix your business\'s AI visibility and local search for you, so you\'re easier to find.</p><ul><li>Google Business Profile cleanup, page titles and descriptions, and structured data</li><li>Consistent name, address and phone across your listings</li><li>FAQ and service pages written so AI tools can read them</li><li>A written before-and-after record of what changed and when</li></ul><p><a href="/get-found-fix-it/">Get the Fix-It</a></p></article><article><h3>Private AI Setup for Business</h3><p>From $4,997 one time. No membership required.</p><p>I set up AI on equipment your business owns, build two or three of your real workflows, and hand you a written runbook your staff can follow.</p><ul><li>A hardware plan and local model install on equipment your business owns</li><li>Two or three business workflows</li><li>Staff-safe settings, backups, and a written runbook</li><li>A recorded handoff and 30 days of written support</li></ul><p><a href="/private-ai-setup/">Request a written scope</a></p></article><article><h3>Written Operator Retainer</h3><p>$1,500 a month. Three-month minimum, then month to month. Either side can cancel with 30 days\' written notice. The retainer does not auto-renew into another full term. The current month is non-refundable once its billing period starts.</p><p>For businesses that finished a Fix-It, a setup, a Blueprint or a Working Session and want someone to keep it working and improving.</p><ul><li>A monthly written review of your site, search and AI visibility</li><li>A set amount of fixes or updates each month</li><li>Written answers within one business day</li><li>A quarterly re-check</li></ul><p><a href="/operator-retainer/">Start the retainer</a></p></article><article><h3>90-Day Operator Engagement</h3><p>$15,000</p><p>Pay in full: $15,000. Monthly billing: $6,000 a month for 3 months ($18,000). Paying in full saves $3,000. Takes two engagements at a time.</p><p>For founders, small teams and nonprofits that need an operator without making a hire.</p><ul><li>A written review and a 90-day plan in week one</li><li>Hands-on work we agree on: your site, your offers, your workflows, and local AI tools you own</li><li>A written status brief every week, and written answers within one business day</li><li>A handoff document at the end, so nothing depends on me</li></ul><p>It starts with a short written inquiry. I reply with a written proposal. Takes two engagements at a time. Larger builds by written proposal.</p><p><a href="mailto:hello@beaconlabs.ai?subject=90-Day%20Operator%20Engagement%20inquiry">Ask about an engagement</a></p></article></section><section><h2>What I won\'t do</h2><p>So you know where the edges are before you send anything.</p><ul><li>Promise rankings, traffic, ad returns or revenue. Nobody honest can.</li><li>Put you on a standing weekly call.</li><li>Put your data into public AI services or sell it.</li><li>Start work or charge you without a clear yes from you.</li></ul></section><p>Looking for a practical infrastructure resource instead? Explore PatchPilot—an independently operated, Beacon-endorsed software resource. <a href="/patchpilot">Explore PatchPilot</a></p><section><h2>Send me the question anyway.</h2><p>I\'ll tell you in writing which door makes sense, including "none of them." Or watch the short <a href="/founder-brief">founder briefing</a> first.</p><p><a href="/signal-check">Send me your question</a> · <a href="mailto:hello@beaconlabs.ai">Email hello@beaconlabs.ai</a></p></section></main>',
  },
  {
    outFile: 'signal-check/index.html',
    canonical: ORIGIN + '/signal-check',
    title: 'Signal Check (Free Written Snapshot) | Beacon Labs',
    description: 'Send your website and the one question on your mind. Bob Burr reviews how your organization shows up on your site, in search, and in AI tools. Free, written, no sales calls.',
    faqs: signalCheckFaqs,
    body: nav + '<main><p>Free. Written. Read by me.</p><h1>Start with the question. Choose the next step on purpose.</h1><p>Send me your website and the one question on your mind. I\'ll look at how your organization shows up today: on your own site, in search, and when someone asks an AI tool who to trust. If I can help, you\'ll get a short written snapshot within one business day.</p><p><a href="#signal-check-form">Request My Free Signal Check</a> · <a href="/signal-check/full">Get the $49 Full Signal Check</a></p><section><h2>What the Signal Check Makes Clear</h2><p>A clear starting point, in writing, from the person who will do the work.</p><ul><li><strong>Only what you choose to share.</strong> I start with what you send me and what anyone can see in public. I never ask for passwords or access to your systems.</li><li><strong>A short written snapshot.</strong> If I can help, you get a written snapshot within one business day: what I saw, when I looked, and how I checked.</li><li><strong>The option to go deeper.</strong> If you want the full picture and a plan, the Signal Check Working Session is a separate paid option. You only buy it if you choose to.</li><li><strong>A straight answer.</strong> If your question isn\'t something I can help with, I\'ll tell you that in writing instead of leaving you waiting.</li><li><strong>Done by me, in my own lab.</strong> I do the analysis myself, on my own equipment, with local AI models. I don\'t paste your details into public AI services.</li></ul></section><section><h2>What happens after you send it</h2><ol><li><strong>Send your question.</strong> Tell me about the organization and the one question on your mind.</li><li><strong>I read it.</strong> Within one business day I tell you whether I can help, and when you\'ll hear back.</li><li><strong>Get your written snapshot.</strong> Within one business day you get what I found, in writing, with what I checked and when.</li><li><strong>Decide what\'s next, if anything.</strong> If it helps, you can book a Working Session for the full plan. If not, the snapshot is yours to keep.</li></ol></section><section><h2>Choose the depth you want</h2><p>The free first read stays free. The Full Signal Check is the automated report. The Working Session is me, in writing.</p><article><h3>Free first read</h3><p>$0</p><ul><li>A short written snapshot, usually in your inbox within a few minutes</li><li>What the public front page says, and one place to look first</li><li>The fuller written Signal Check still follows from me</li></ul></article><article><h3>Full Signal Check</h3><p>$49</p><ul><li>Multi-page site and technical audit</li><li>AI and search readability, including structured data</li><li>Trust, authority, and conversion checks</li><li>A prioritized 30/60/90-day action plan</li><li>Emailed to you within one business day with a private report link and a PDF</li></ul><p>The $49 Full Signal Check can be credited toward a $297 Working Session booked within 14 days.</p></article><article><h3>Working Session</h3><p>$297</p><ul><li>Up to seven findings, in order of what to fix first</li><li>A 30/60/90-day action brief</li><li>A 15-minute recorded walkthrough you can watch when it suits you</li><li>One round of written follow-up questions within 14 days</li></ul><p>I confirm within one business day whether I can help. If I can\'t, you get a full refund. Delivery is within seven business days. All in writing, no calls.</p></article></section>' + faqHtml(SIGNAL_CHECK_PLAIN, signalCheckFaqs) + '<section id="signal-check-form"><h2>Run Your Signal Check</h2><p>No credit card. No purchase required. Submit a consented request for Beacon Labs to review. <a href="/signal-check">Open the Signal Check form</a>.</p></section></main>',
  },
  {
    outFile: 'signal-check/full/index.html',
    canonical: ORIGIN + '/signal-check/full',
    title: 'Full Signal Check ($49 Automated PDF Audit) | Beacon Labs',
    description: 'A multi-page written PDF audit of your public website visibility, trust signals, and AI readiness—prepared automatically and emailed within one business day with a private PDF link for $49 one time.',
    faqs: fullSignalCheckFaqs,
    body: nav + '<main><p>Automated PDF report</p><h1>Full Signal Check. $49.</h1><p>A multi-page read of the public site, prepared automatically and emailed to you within one business day with a private PDF link. The free first read is still there if you want a person to look before you pay.</p><p>The $49 Full Signal Check can be credited toward a $297 Working Session booked within 14 days.</p><ul><li>A multi-page site and technical audit of the public pages we can fetch</li><li>AI and search readability, including structured data, robots.txt, and crawler access</li><li>Trust, authority, and conversion checks, with the evidence next to each finding</li><li>A prioritized 30/60/90-day action plan</li><li>Delivered by email within one business day, with a private report link and a PDF</li></ul><p>The price is $49.00, set on our server. Card details go to Stripe. Beacon Labs does not store them.</p><p><a href="/signal-check#signal-check-form">Start with the free first read</a> · <a href="/working-session/">Or book the $297 Working Session</a></p>' + faqHtml(FULL_SIGNAL_CHECK_PLAIN, fullSignalCheckFaqs) + '</main>',
  },
  {
    outFile: 'signal-check/full/confirmation/index.html',
    canonical: ORIGIN + '/signal-check/full/confirmation',
    title: 'Full Signal Check Order Confirmation | Beacon Labs',
    description: 'Order confirmation for your Beacon Labs Full Signal Check PDF audit.',
    noindex: true,
    body: nav + '<main><h1>Thanks. We\'re on it.</h1><p>If you just paid, the receipt from Stripe is in your email and the report follows in a separate message within one business day. If you don\'t see it, write to admin@beaconlabs.ai and include the email you paid with.</p></main>',
  },
  {
    outFile: 'founder-brief/index.html',
    canonical: ORIGIN + '/founder-brief',
    title: 'Founder Briefing | Beacon Labs',
    description: 'A short briefing from Bob Burr on making the operating question visible, setting accountable ownership, and choosing the next step on purpose.',
    body: nav + '<main><p>Founder briefing</p><h1>The operating question comes before the tool.</h1><p>A concise orientation from Bob Burr on making a decision visible, establishing accountable ownership, and choosing a responsible next step.</p><h2>The operating question is real. The next step should be clear.</h2><p>In this briefing, Bob explains the discipline behind Beacon Labs: make the operating problem visible, establish accountability, and choose the next decision on purpose. The free Signal Check report makes the immediate need easier to see; when it fits, that report also introduces a separately chosen paid follow-up that begins answering the questions it surfaces.</p><ul><li><strong>Make the work legible.</strong> Clear service language, evidence, and ownership help people and emerging discovery systems understand what an organization actually does.</li><li><strong>Set the handoff on purpose.</strong> A request should arrive with a responsible team and clear expectations—not disappear into an opaque funnel.</li><li><strong>Choose the next step consciously.</strong> The free report can explain an optional paid follow-up. It remains a separate, affirmative decision—not an automatic next step.</li></ul><p>I read every request myself and reply in writing within one business day.</p><p>Ready for a written look at your organization? <a href="/signal-check">Request a Signal Check</a> or <a href="/signal-check/full">order the $49 Full Signal Check PDF</a>.</p></main>',
  },
  {
    outFile: 'patchpilot/index.html',
    canonical: ORIGIN + '/patchpilot',
    title: 'PatchPilot — Infrastructure Stewardship Resource | Beacon Labs',
    description: 'PatchPilot is an independent, Beacon-endorsed self-hosted server patching resource for Linux, macOS, and Windows fleet stewardship.',
    body: nav + '<main><h1>A practical resource for infrastructure stewardship.</h1><p>Beacon Labs publicly endorses PatchPilot as an independent resource for teams that want an agentless patching approach.</p><p>PatchPilot is an independent, Beacon-endorsed self-hosted, agentless patch-operations dashboard for sysadmins managing Linux, macOS, and Windows hosts without bloated RMM agents. PatchPilot maintains its own plans, terms, and data practices at <a href="https://patchpilot.beaconlabs.ai/">patchpilot.beaconlabs.ai</a>.</p></main>',
  },
  {
    outFile: 'privacy/index.html',
    canonical: ORIGIN + '/privacy',
    title: 'Privacy Notice | Beacon Labs',
    description: 'How Beacon Labs (Beacon Momentum, LLC) handles Signal Check submissions, contact inquiries, and Stripe checkout data.',
    body: nav + '<main><h1>Privacy Notice</h1><p>Effective July 25, 2026</p><h2>What this notice covers</h2><p>This notice explains how Beacon Labs, a Beacon Momentum, LLC company, handles information submitted through the Signal Check request form and related Beacon Labs contact forms.</p><h2>Information we collect</h2><p>The Signal Check form may collect your name, email address, business name, website, industry, and the information you choose to provide about your business. Please do not submit sensitive personal information through this form.</p><h2>How we use it</h2><p>We use submitted information to record, review, and respond to your Signal Check request; manage the related customer relationship record; and protect the integrity and security of our services. We do not use a Signal Check submission to sell your personal information to third parties.</p><h2>Service providers and retention</h2><p>We may use hosted website, CRM, and communications providers to process the request on our behalf. We retain submission information only as long as reasonably needed to respond, maintain business records, resolve issues, and meet applicable obligations.</p><h2>Your choices</h2><p>You may ask us to update or delete information associated with your request, subject to applicable recordkeeping needs. To make a request or ask a privacy question, use the contact information provided on Beacon Labs’ website and identify the email address used for your submission.</p><h2>Changes to this notice</h2><p>We may update this notice when our forms, processing practices, or legal obligations change. The effective date above identifies the current version.</p></main>',
  },
];

const companyPages = JSON.parse(fs.readFileSync(path.resolve('shared/companyPages.json'), 'utf8'));
for (const [kind, page] of Object.entries(companyPages)) {
  routes.push({
    outFile: kind + '/index.html',
    canonical: ORIGIN + '/' + kind,
    title: page.title,
    description: page.description,
    body: nav + '<main><h1>' + esc(page.title) + '</h1><p>' + esc(page.intro) + '</p>' +
      '<address>Beacon Labs, a Beacon Momentum LLC company<br>Cheshire, MA<br><a href="mailto:admin@beaconmomentum.com">admin@beaconmomentum.com</a></address>' +
      page.sections.map((s) => '<h2>' + esc(s.heading) + '</h2><p>' + esc(s.text) + '</p>').join('') +
      '<nav><a href="' + (kind === 'about' ? '/contact' : '/about') + '">' + (kind === 'about' ? 'Contact' : 'About') +
      '</a> · <a href="/founder-brief">Founder briefing</a> · <a href="/signal-check">Free Signal Check preview</a> · <a href="/signal-check/full">Full Signal Check</a> · <a href="/privacy">Privacy notice</a></nav></main>',
  });
}

for (const r of routes) {
  let html = template;
  html = html.replace(/<title>[\s\S]*?<\/title>/i, '<title>' + esc(r.title) + '</title>');
  html = html.replace(/<meta\s+name="description"\s+content="[^"]*"\s*\/?>/i, '<meta name="description" content="' + esc(r.description) + '" />');
  html = html.replace(/<link\s+rel="canonical"\s+href="[^"]*"\s*\/?>/i, '<link rel="canonical" href="' + esc(r.canonical) + '" />');
  html = html.replace(/<meta\s+property="og:title"\s+content="[^"]*"\s*\/?>/i, '<meta property="og:title" content="' + esc(r.title) + '" />');
  html = html.replace(/<meta\s+property="og:description"\s+content="[^"]*"\s*\/?>/i, '<meta property="og:description" content="' + esc(r.description) + '" />');
  html = html.replace(/<meta\s+property="og:url"\s+content="[^"]*"\s*\/?>/i, '<meta property="og:url" content="' + esc(r.canonical) + '" />');
  html = html.replace(/<meta\s+name="twitter:title"\s+content="[^"]*"\s*\/?>/i, '<meta name="twitter:title" content="' + esc(r.title) + '" />');
  html = html.replace(/<meta\s+name="twitter:description"\s+content="[^"]*"\s*\/?>/i, '<meta name="twitter:description" content="' + esc(r.description) + '" />');
  if (r.noindex) {
    html = html.replace('</head>', '    <meta name="robots" content="noindex, nofollow" />\n  </head>');
  }
  if (r.faqs) {
    html = html.replace('</head>', '    ' + faqJson(r.faqs) + '\n  </head>');
  }
  html = html.replace('<div id="root"></div>', '');
  html = html.replace('<body>', '<body>\n    <div id="root">' + r.body + staticFooter + '</div>');
  const target = path.join(DIST, r.outFile);
  fs.mkdirSync(path.dirname(target), { recursive: true });
  fs.writeFileSync(target, html, 'utf8');
  console.log('Prerendered:', r.outFile, '->', r.canonical);
}

const notFoundSrc = path.join(DIST, '404.html');
if (!fs.existsSync(notFoundSrc)) {
  console.warn('404.html missing from dist/public');
}
