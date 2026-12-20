import fs from 'fs';
import path from 'path';

const DIST = path.resolve('dist/public');
const ORIGIN = 'https://beaconlabs.ai';
const OG_IMAGE = ORIGIN + '/brand/beacon-mark-512.png';
const template = fs.readFileSync(path.join(DIST, 'index.html'), 'utf8');

const esc = (s) => String(s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const nav = '<header><nav aria-label="Primary"><a href="/">Beacon Labs</a> · <a href="/signal-check">Signal Check (Free)</a> · <a href="/signal-check/full">Full Signal Check ($49 PDF)</a> · <a href="/working-session/">Working Session ($297)</a> · <a href="/founder-brief">Founder Brief</a> · <a href="/patchpilot">PatchPilot</a> · <a href="/privacy">Privacy</a> · <a href="https://beaconmomentum.com/home-lab-webinar">Free Webinar · Jan 14</a></nav></header>';

// Static footer for crawlers and no-JavaScript visitors. It sits inside #root, so React
// replaces it with the real footer on load. Same No AI slop wording and sister-site list
// as the React footer (client/src/components/Footer.tsx).
const staticFooter = '<footer data-static-footer="true" style="padding:24px 16px;font-family:system-ui,sans-serif;font-size:14px;line-height:1.5"><p><a href="https://beaconmomentum.com/about#how-i-use-ai" aria-label="No AI slop. Written or approved by Bob Burr, every word. Read how I use AI." style="display:flex;align-items:center;gap:14px;text-decoration:none;color:inherit;flex-wrap:wrap"><img src="/no-ai-slop-badge.svg" alt="No AI slop: red prohibition circle over the words &quot;AI slop&quot;. Our content is written or approved by Bob Burr." width="60" height="60" style="width:60px;height:60px;flex:0 0 60px"><span style="flex:1 1 240px">Written or approved by Bob Burr, every word. AI tools help with research and production, and where you see Bob on video, it&rsquo;s his own digital avatar speaking words he approved.</span></a></p><nav aria-label="Beacon sister sites"><p>Continue intentionally: <a href="https://beaconmomentum.com">Beacon Momentum</a> · <a href="https://beacontrading.ai">Beacon Trading</a> · <a href="https://beaconcommunity.net">Beacon Community</a> · <a href="https://hollowthreads.store">Hollow Threads</a> · <a href="https://digitalgrandpa.org">Digital Grandpa</a></p></nav><p>Beacon Labs is part of Beacon Momentum, LLC · <a href="/privacy">Privacy notice</a> · <a href="https://beaconmomentum.com/home-lab-webinar">Free Webinar · Jan 14</a></p></footer>';

const routes = [
  {
    outFile: 'index.html',
    canonical: ORIGIN + '/',
    title: 'Beacon Labs | Bob Burr, operator for organizations in transition',
    description: 'A written look at your business from Bob Burr, then one honest next step. Async, private, no sales calls.',
    body: nav + '<main><h1>Bob Burr, operator for organizations in transition.</h1><p>Beacon Labs is the B2B systems practice of Beacon Momentum, LLC, run by Bob Burr. Organizations send Bob a question in writing. He reviews it on his own equipment with local AI models, writes down what he finds, and says what he would do first. All work is delivered in writing, with no sales calls.</p><section><h2>Ways to Work With Bob</h2><ul><li><a href="/signal-check"><strong>Signal Check (Free)</strong></a> — Send your website and the one question on your mind. Get a short written snapshot within five business days. No credit card.</li><li><a href="/signal-check/full"><strong>Full Signal Check ($49 one time)</strong></a> — Automated multi-page written PDF audit of your website\'s public visibility, trust signals, and AI readiness, emailed with a private PDF link and credited toward a $297 Working Session within 14 days.</li><li><a href="/working-session/"><strong>Signal Check Working Session ($297 one time)</strong></a> — Up to seven findings in priority order, a 30/60/90-day action brief, a 15-minute recorded walkthrough, and one round of written follow-up within 14 days.</li><li><strong>90-Day Operator Engagement ($15,000 / 90 days or $6,000/month)</strong> — For founders, small teams, and nonprofits that need an operator without making a hire. Inquiry by email to hello@beaconlabs.ai.</li></ul></section><section><h2>Resources</h2><ul><li><a href="/founder-brief">Founder Briefing</a> — Making the operating question visible, setting accountable ownership, and choosing the next step on purpose.</li><li><a href="/patchpilot">PatchPilot</a> — Independent, Beacon-endorsed self-hosted server patching resource.</li></ul></section></main>',
  },
  {
    outFile: 'signal-check/index.html',
    canonical: ORIGIN + '/signal-check',
    title: 'Signal Check (Free Written Snapshot) | Beacon Labs',
    description: 'Send your website and the one question on your mind. Bob Burr reviews how your organization shows up on your site, in search, and in AI tools. Free, written, no sales calls.',
    body: nav + '<main><h1>Signal Check: A Free Written Look at Your Business</h1><p>Send your website and the one question on your mind. Bob Burr checks how your organization shows up on your own site, in search, and when someone asks an AI tool who to trust. If he can help, you receive a short written snapshot within five business days—with what he checked and when, and his honest read on what to fix first. No credit card, no sales calls.</p><p>Want an immediate automated multi-page PDF audit? Order the <a href="/signal-check/full">$49 Full Signal Check</a> (credited toward a <a href="/working-session/">$297 Working Session</a> within 14 days).</p></main>',
  },
  {
    outFile: 'signal-check/full/index.html',
    canonical: ORIGIN + '/signal-check/full',
    title: 'Full Signal Check ($49 Automated PDF Audit) | Beacon Labs',
    description: 'A multi-page written PDF audit of your public website visibility, trust signals, and AI readiness—prepared automatically and emailed with a private PDF link for $49 one time.',
    body: nav + '<main><h1>Full Signal Check. $49 one time.</h1><p>A multi-page read of your public website, prepared automatically and emailed to you with a private PDF link. Covers public visibility, trust signals, crawler access, and AI readiness. Paid on the Beacon Labs site through Stripe.</p><p>Your $49 is credited in full toward a <a href="/working-session/">$297 Signal Check Working Session</a> booked within 14 days. Prefer a human look before paying? <a href="/signal-check">Start with the free Signal Check first read</a>.</p></main>',
  },
  {
    outFile: 'signal-check/full/confirmation/index.html',
    canonical: ORIGIN + '/signal-check/full/confirmation',
    title: 'Full Signal Check Order Confirmation | Beacon Labs',
    description: 'Order confirmation for your Beacon Labs Full Signal Check PDF audit.',
    noindex: true,
    body: nav + '<main><h1>Full Signal Check Confirmation</h1><p>Thank you for ordering the Beacon Labs Full Signal Check. Your automated PDF report is being generated and will be delivered by email.</p></main>',
  },
  {
    outFile: 'founder-brief/index.html',
    canonical: ORIGIN + '/founder-brief',
    title: 'Founder Briefing | Beacon Labs',
    description: 'A short briefing from Bob Burr on making the operating question visible, setting accountable ownership, and choosing the next step on purpose.',
    body: nav + '<main><h1>Founder Briefing: Clarity Before Execution</h1><p>A short written briefing from Bob Burr on making the real operating question visible, setting accountable ownership across your systems, and choosing the next step on purpose without agency theater or bloated retainers.</p><p>Ready for a written look at your organization? <a href="/signal-check">Start with a free Signal Check</a> or <a href="/signal-check/full">order the $49 Full Signal Check PDF</a>.</p></main>',
  },
  {
    outFile: 'patchpilot/index.html',
    canonical: ORIGIN + '/patchpilot',
    title: 'PatchPilot — Infrastructure Stewardship Resource | Beacon Labs',
    description: 'PatchPilot is an independent, Beacon-endorsed self-hosted server patching resource for Linux, macOS, and Windows fleet stewardship.',
    body: nav + '<main><h1>A practical resource for infrastructure stewardship.</h1><p>PatchPilot is an independent, Beacon-endorsed self-hosted, agentless patch-operations dashboard for sysadmins managing Linux, macOS, and Windows hosts without bloated RMM agents. PatchPilot maintains its own plans, terms, and data practices at <a href="https://patchpilot.beaconlabs.ai/">patchpilot.beaconlabs.ai</a>.</p></main>',
  },
  {
    outFile: 'privacy/index.html',
    canonical: ORIGIN + '/privacy',
    title: 'Privacy Notice | Beacon Labs',
    description: 'How Beacon Labs (Beacon Momentum, LLC) handles Signal Check submissions, contact inquiries, and Stripe checkout data.',
    body: nav + '<main><h1>Privacy Notice</h1><p>Beacon Labs (a practice of Beacon Momentum, LLC) collects only the information you submit for Signal Check reviews, Full Signal Check PDF orders, Working Sessions, and direct email inquiries. We never sell client data or share private business reviews with third parties.</p></main>',
  },
];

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
  html = html.replace('<div id="root"></div>', '');
  html = html.replace('<body>', '<body>\n    <div id="root">' + r.body + staticFooter + '</div>');
  const target = path.join(DIST, r.outFile);
  fs.mkdirSync(path.dirname(target), { recursive: true });
  fs.writeFileSync(target, html, 'utf8');
  console.log('Prerendered:', r.outFile, '->', r.canonical);
}
