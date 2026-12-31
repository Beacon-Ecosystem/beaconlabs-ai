import { assessPublicUrl, fetchPublic, type Fetched } from "../signalCheckReply";

export type PageKind = "home" | "about" | "services" | "pricing" | "contact" | "other";
export type CrawlerAccess = "allowed" | "disallowed" | "unspecified";

export type PageSnapshot = {
  requestedUrl: string;
  finalUrl: string;
  ok: boolean;
  status: number;
  error?: string;
  https: boolean;
  title: string | null;
  metaDescription: string | null;
  canonical: string | null;
  ogTitle: string | null;
  ogDescription: string | null;
  hasViewport: boolean;
  h1: string[];
  h2: string[];
  jsonLdTypes: string[];
  images: number;
  imagesMissingAlt: number;
  hasContactLink: boolean;
  ctaPhrases: string[];
  socialLinks: string[];
  wordCount: number;
  jsShell: boolean;
  excerpt: string;
  priceSnippets: string[];
  kind: PageKind;
};

export type CrawlerStatus = { name: string; access: CrawlerAccess };

export type SiteAudit = {
  inputUrl: string;
  fetchedAt: string;
  blockedReason?: string;
  homepage: PageSnapshot | null;
  pages: PageSnapshot[];
  robots: { url: string; found: boolean; status: number; excerpt: string; crawlers: CrawlerStatus[] };
  sitemap: { url: string; found: boolean; status: number; urlCount: number | null };
  llms: { url: string; found: boolean; status: number; excerpt: string };
  discoveredLinks: string[];
};

export const AI_CRAWLERS = [
  "GPTBot", "ChatGPT-User", "OAI-SearchBot", "Google-Extended", "Applebot-Extended",
  "ClaudeBot", "anthropic-ai", "PerplexityBot", "CCBot", "Bytespider",
];

const CTA_PATTERNS: { label: string; re: RegExp }[] = [
  { label: "contact us", re: /contact us/i },
  { label: "get in touch", re: /get in touch/i },
  { label: "book", re: /\bbook(?: a| your)? (?:call|consult|session|appointment|now)\b/i },
  { label: "schedule", re: /\bschedule\b/i },
  { label: "get started", re: /get started/i },
  { label: "request a quote", re: /request a quote/i },
  { label: "buy now", re: /buy now/i },
  { label: "add to cart", re: /add to cart/i },
  { label: "sign up", re: /sign up/i },
  { label: "talk to us", re: /talk to us/i },
  { label: "call us", re: /call us/i },
];
const CONTROL_ACTION = /^(explore|start|read|view|shop|book|learn|buy|join|subscribe|contact|schedule)(?:\b[\s\S]*)?$/i;

const KEY_RULES: { kind: Exclude<PageKind, "home" | "other">; re: RegExp }[] = [
  { kind: "contact", re: /\b(contact|get-in-touch|reach-us|talk-to)\b/i },
  { kind: "about", re: /\b(about|our-story|who-we-are|our-team|team)\b/i },
  { kind: "services", re: /\b(services|solutions|products|what-we-do|our-work|offerings|menu)\b/i },
  { kind: "pricing", re: /\b(pricing|plans|packages|fees)\b/i },
];

const NAMED_ENTITIES: Record<string, string> = {
  nbsp: " ", amp: "&", lt: "<", gt: ">", quot: '"', apos: "'",
  rsquo: "\u2019", lsquo: "\u2018", rdquo: "\u201d", ldquo: "\u201c", sbquo: "\u201a",
  mdash: "\u2014", ndash: "\u2013", hellip: "\u2026", bull: "\u2022",
  copy: "\u00a9", reg: "\u00ae", trade: "\u2122",
};
function entityChar(code: number) {
  if (!Number.isFinite(code) || code <= 0 || code > 0x10ffff) return "";
  try { return String.fromCodePoint(code); } catch { return ""; }
}
/** Decode named, decimal, and hex entities, including one level of double-encoding. */
export function decodeHtmlEntities(input: string): string {
  let s = input;
  for (let pass = 0; pass < 2; pass++) {
    s = s
      .replace(/&#x([0-9a-f]+);/gi, (_m, h) => entityChar(parseInt(h, 16)))
      .replace(/&#(\d+);/g, (_m, d) => entityChar(Number(d)))
      .replace(/&([a-z]+);/gi, (m, name) => NAMED_ENTITIES[name.toLowerCase()] ?? m);
  }
  return s;
}
const clip = (s: string, n: number) => decodeHtmlEntities(s).replace(/\s+/g, " ").trim().slice(0, n);
/** Keep whole lines or a whole sentence so an excerpt never ends mid-word. */
export function clipComplete(text: string, max = 480): string {
  const clean = decodeHtmlEntities(text).replace(/\r/g, "").replace(/[ \t]+\n/g, "\n").replace(/[ \t]{2,}/g, " ").trim();
  if (clean.length <= max) return clean;
  const lines = clean.split("\n").map((line) => line.trim()).filter(Boolean);
  if (lines.length > 1) {
    const kept: string[] = [];
    let used = 0;
    for (const line of lines) {
      if (kept.length && used + line.length + 1 > max) break;
      if (!kept.length && line.length > max) break;
      kept.push(line);
      used += line.length + 1;
      if (kept.length >= 10) break;
    }
    if (kept.length) return kept.join("\n");
  }
  const slice = clean.replace(/\s+/g, " ").slice(0, max);
  const sentence = slice.match(/^[\s\S]*[.!?](?=\s|$)/);
  if (sentence && sentence[0].trim().length >= 40) return sentence[0].trim();
  return slice.replace(/\s+\S*$/, "").trim() || slice.trim();
}

function metaContent(html: string, key: string, attr = "name") {
  const re = new RegExp(`<meta\\b[^>]*${attr}\\s*=\\s*["']${key}["'][^>]*>`, "i");
  const tag = html.match(re)?.[0] || html.match(new RegExp(`<meta\\b[^>]*content\\s*=\\s*["'][^"']*["'][^>]*${attr}\\s*=\\s*["']${key}["'][^>]*>`, "i"))?.[0];
  if (!tag) return "";
  return clip(tag.match(/content\s*=\s*["']([^"']*)["']/i)?.[1] || "", 300);
}

export function visibleText(html: string) {
  return clip(
    html.replace(/<script[\s\S]*?<\/script>/gi, " ").replace(/<style[\s\S]*?<\/style>/gi, " ")
      .replace(/<noscript[\s\S]*?<\/noscript>/gi, " ").replace(/<[^>]+>/g, " "),
    20_000,
  );
}

export function parseHtmlPage(html: string, requestedUrl: string, finalUrl: string, status: number, kind: PageKind, error?: string): PageSnapshot {
  const text = visibleText(html);
  const heads = (tag: string, max: number) => Array.from(html.matchAll(new RegExp(`<${tag}\\b[^>]*>([\\s\\S]*?)</${tag}>`, "gi")))
    .map((m) => clip(m[1].replace(/<[^>]+>/g, " "), 140)).filter(Boolean).slice(0, max);
  const imgs = Array.from(html.matchAll(/<img\b[^>]*>/gi)).map((m) => m[0]);
  const jsonLdTypes = Array.from(html.matchAll(/<script[^>]+application\/ld\+json[^>]*>([\s\S]*?)<\/script>/gi)).flatMap((m) => {
    try {
      const j = JSON.parse(m[1]);
      const arr = Array.isArray(j) ? j : j["@graph"] || [j];
      return arr.map((x: { "@type"?: unknown }) => String(x?.["@type"] || "")).filter(Boolean);
    } catch { return []; }
  }).slice(0, 8);
  const social = Array.from(new Set(Array.from(html.matchAll(/href\s*=\s*["']https?:\/\/(?:www\.)?(facebook|instagram|linkedin|x|twitter|youtube|tiktok|pinterest)\.com[^"']*/gi)).map((m) => m[1].toLowerCase().replace("twitter", "x"))));
  const ctaPhrases = collectCtaLabels(html, text);
  const priceSnippets = Array.from(text.matchAll(/\$\s?\d[\d,]*(?:\.\d{2})?/g)).map((m) => m[0]).slice(0, 4);
  const canonicalTag = html.match(/<link\b[^>]*rel\s*=\s*["']canonical["'][^>]*>/i)?.[0] || "";
  const canonical = clip(canonicalTag.match(/href\s*=\s*["']([^"']+)["']/i)?.[1] || "", 300) || null;
  return {
    requestedUrl, finalUrl, ok: status >= 200 && status < 400 && !error, status, error,
    https: finalUrl.startsWith("https:"),
    title: clip(html.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1] || "", 160) || null,
    metaDescription: metaContent(html, "description") || null,
    canonical,
    ogTitle: metaContent(html, "og:title", "property") || null,
    ogDescription: metaContent(html, "og:description", "property") || null,
    hasViewport: /<meta\b[^>]*name\s*=\s*["']viewport["'][^>]*>/i.test(html),
    h1: heads("h1", 4), h2: heads("h2", 8), jsonLdTypes,
    images: imgs.length,
    imagesMissingAlt: imgs.filter((t) => !/\balt\s*=\s*["'][^"']+["']/i.test(t)).length,
    hasContactLink: /href\s*=\s*["'](?:tel|mailto):/i.test(html) || /\/cdn-cgi\/l\/email-protection#[0-9a-f]+/i.test(html) || /\bdata-cfemail\s*=/i.test(html),
    ctaPhrases, socialLinks: social,
    wordCount: text ? text.split(" ").filter(Boolean).length : 0,
    jsShell: text.length < 200 && /<div\b[^>]*id\s*=\s*["'](?:root|app|__next)["']/i.test(html),
    excerpt: text.slice(0, 700),
    priceSnippets, kind,
  };
}

export function collectCtaLabels(html: string, visible: string): string[] {
  const labels = new Set<string>();
  for (const pattern of CTA_PATTERNS) if (pattern.re.test(visible)) labels.add(pattern.label);
  const controls = Array.from(html.matchAll(/<(a|button|h1|h2|h3)\b[^>]*>([\s\S]*?)<\/\1>/gi))
    .map((match) => decodeHtmlEntities(match[2].replace(/<[^>]+>/g, " ")).replace(/\s+/g, " ").trim())
    .filter((text) => text.length > 0 && text.length <= 80);
  for (const raw of controls) {
    const text = raw.replace(/[.!?]+$/g, "").trim();
    const lead = text.match(CONTROL_ACTION);
    if (lead) labels.add(lead[1].toLowerCase());
  }
  return [...labels];
}

export function discoverKeyPages(html: string, baseUrl: string, limit = 4): { url: string; kind: PageKind }[] {
  let base: URL;
  try { base = new URL(baseUrl); } catch { return []; }
  const host = base.hostname.replace(/^www\./, "");
  const found: { url: string; kind: PageKind; score: number }[] = [];
  const re = /<a\b[^>]*href\s*=\s*["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi;
  for (const match of html.matchAll(re)) {
    const href = match[1].trim();
    if (!href || /^(mailto:|tel:|javascript:|#)/i.test(href)) continue;
    let abs: URL;
    try { abs = new URL(href, base); } catch { continue; }
    if (!/^https?:$/.test(abs.protocol)) continue;
    if (abs.hostname.replace(/^www\./, "") !== host) continue;
    if (abs.pathname.startsWith("/cdn-cgi/")) continue;
    if (/\.(pdf|jpg|jpeg|png|gif|webp|svg|zip|css|js|mp4|xml)$/i.test(abs.pathname)) continue;
    abs.hash = "";
    const normalized = abs.toString();
    if (normalized.replace(/\/$/, "") === base.toString().replace(/\/$/, "")) continue;
    const text = clip(match[2].replace(/<[^>]+>/g, " "), 80);
    const hay = `${abs.pathname} ${text}`.toLowerCase();
    const rule = KEY_RULES.find((r) => r.re.test(hay));
    found.push({ url: normalized, kind: rule?.kind || "other", score: rule ? KEY_RULES.length - KEY_RULES.indexOf(rule) : 0 });
  }
  return pickDiverse(found, limit);
}

function pickDiverse(found: { url: string; kind: PageKind; score: number }[], limit: number) {
  const picked: { url: string; kind: PageKind }[] = [];
  const seen = new Set<string>();
  for (const kind of ["contact", "about", "services", "pricing"] as const) {
    const best = found.filter((item) => item.kind === kind).sort((a, b) => b.score - a.score)[0];
    if (best && !seen.has(best.url)) { seen.add(best.url); picked.push({ url: best.url, kind }); }
  }
  for (const extra of found) {
    if (picked.length >= limit) break;
    if (seen.has(extra.url)) continue;
    seen.add(extra.url);
    picked.push({ url: extra.url, kind: extra.kind });
  }
  return picked.slice(0, limit);
}

/** Public same-host pages named in a sitemap, used when the homepage HTML has no inner links. */
export function urlsFromSitemap(xml: string, pageUrl: string, limit = 4): { url: string; kind: PageKind }[] {
  let base: URL;
  try { base = new URL(pageUrl); } catch { return []; }
  const host = base.hostname.replace(/^www\./, "");
  const found: { url: string; kind: PageKind; score: number }[] = [];
  const seen = new Set<string>();
  for (const match of xml.matchAll(/<loc>\s*([^<]+?)\s*<\/loc>/gi)) {
    const assessed = assessPublicUrl(decodeHtmlEntities(match[1].trim()));
    if (!assessed.ok) continue;
    const url = assessed.url;
    if (url.hostname.replace(/^www\./, "") !== host) continue;
    if (/\.(pdf|jpe?g|png|gif|webp|svg|zip|css|js|mp4|xml)$/i.test(url.pathname)) continue;
    url.hash = "";
    const normalized = url.toString();
    if (seen.has(normalized)) continue;
    if (normalized.replace(/\/$/, "") === base.toString().replace(/\/$/, "")) continue;
    if (url.pathname === "/" || /^\/index\.html?$/i.test(url.pathname)) continue;
    seen.add(normalized);
    const rule = KEY_RULES.find((item) => item.re.test(`${url.pathname}`));
    found.push({ url: normalized, kind: rule?.kind || "other", score: rule ? KEY_RULES.length - KEY_RULES.indexOf(rule) : 0 });
    if (found.length >= 40) break;
  }
  return pickDiverse(found, limit);
}

type RobotGroup = { agents: string[]; disallow: string[]; allow: string[] };
export function parseRobots(text: string): { groups: RobotGroup[]; sitemaps: string[] } {
  const groups: RobotGroup[] = [];
  let agents: string[] = [];
  let disallow: string[] = [];
  let allow: string[] = [];
  const sitemaps: string[] = [];
  const flush = () => {
    if (agents.length) groups.push({ agents: [...agents], disallow: [...disallow], allow: [...allow] });
    agents = []; disallow = []; allow = [];
  };
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.replace(/#.*$/, "").trim();
    if (!line) { flush(); continue; }
    const idx = line.indexOf(":");
    if (idx < 0) continue;
    const key = line.slice(0, idx).trim().toLowerCase();
    const value = line.slice(idx + 1).trim();
    if (key === "user-agent") {
      if (disallow.length || allow.length) flush();
      agents.push(value.toLowerCase());
    } else if (key === "disallow") disallow.push(value);
    else if (key === "allow") allow.push(value);
    else if (key === "sitemap") sitemaps.push(value);
  }
  flush();
  return { groups, sitemaps };
}

export function crawlerAccess(text: string, name: string): CrawlerAccess {
  const parsed = parseRobots(text);
  const specific = parsed.groups.find((g) => g.agents.includes(name.toLowerCase()));
  const star = parsed.groups.find((g) => g.agents.includes("*"));
  const group = specific || star;
  if (!group) return "unspecified";
  const rootBlocked = group.disallow.some((d) => d === "/");
  const rootAllowed = group.allow.some((d) => d === "/");
  if (rootBlocked && !rootAllowed) return "disallowed";
  return "allowed";
}

function emptyRobots(url: string): SiteAudit["robots"] {
  return { url, found: false, status: 0, excerpt: "", crawlers: AI_CRAWLERS.map((name) => ({ name, access: "unspecified" as const })) };
}

function failedPage(url: string, fetched: Fetched, kind: PageKind): PageSnapshot {
  return parseHtmlPage("", url, fetched.finalUrl || url, fetched.status, kind, fetched.error || (fetched.status ? `status_${fetched.status}` : "unreadable"));
}

export type AuditDeps = {
  fetchPage?: (url: string, maxBytes?: number, timeoutMs?: number) => Promise<Fetched>;
  now?: () => Date;
  maxPages?: number;
  timeoutMs?: number;
};

export async function auditSite(website: string, deps: AuditDeps = {}): Promise<SiteAudit> {
  const fetchPage = deps.fetchPage || fetchPublic;
  const now = deps.now || (() => new Date());
  const timeoutMs = deps.timeoutMs ?? 4_000;
  const maxPages = deps.maxPages ?? 4;
  const fetchedAt = now().toISOString();
  const assessed = assessPublicUrl(website);
  const blank: SiteAudit = {
    inputUrl: website, fetchedAt, homepage: null, pages: [],
    robots: emptyRobots(website), sitemap: { url: website, found: false, status: 0, urlCount: null },
    llms: { url: website, found: false, status: 0, excerpt: "" }, discoveredLinks: [],
  };
  if (!assessed.ok) return { ...blank, blockedReason: assessed.reason };
  const homeFetched = await fetchPage(assessed.url.toString(), 400_000, timeoutMs);
  const origin = (() => { try { return new URL(homeFetched.finalUrl || assessed.url.toString()).origin; } catch { return assessed.url.origin; } })();
  const homepage = homeFetched.ok
    ? parseHtmlPage(homeFetched.body, assessed.url.toString(), homeFetched.finalUrl, homeFetched.status, "home")
    : failedPage(assessed.url.toString(), homeFetched, "home");
  const robotsUrl = origin + "/robots.txt";
  const sitemapUrl = origin + "/sitemap.xml";
  const llmsUrl = origin + "/llms.txt";
  const [robotsFetched, sitemapFetched, llmsFetched] = await Promise.all([
    fetchPage(robotsUrl, 60_000, timeoutMs),
    fetchPage(sitemapUrl, 60_000, timeoutMs),
    fetchPage(llmsUrl, 30_000, timeoutMs),
  ]);
  const robotsText = robotsFetched.ok && robotsFetched.status === 200 ? robotsFetched.body : "";
  const robots: SiteAudit["robots"] = {
    url: robotsFetched.finalUrl || robotsUrl,
    found: robotsFetched.ok && robotsFetched.status === 200 && robotsText.trim().length > 0,
    status: robotsFetched.status,
    excerpt: clipComplete(robotsText, 480),
    crawlers: AI_CRAWLERS.map((name) => ({ name, access: robotsText ? crawlerAccess(robotsText, name) : "unspecified" })),
  };
  const sitemapBody = sitemapFetched.ok && sitemapFetched.status === 200 ? sitemapFetched.body : "";
  const sitemap = {
    url: sitemapFetched.finalUrl || sitemapUrl,
    found: Boolean(sitemapBody) && /<urlset|<sitemapindex/i.test(sitemapBody),
    status: sitemapFetched.status,
    urlCount: sitemapBody ? Math.min((sitemapBody.match(/<loc>/gi) || []).length, 5000) : null,
  };
  const llmsBody = llmsFetched.ok && llmsFetched.status === 200 ? llmsFetched.body : "";
  const llms = { url: llmsFetched.finalUrl || llmsUrl, found: llmsBody.trim().length > 0, status: llmsFetched.status, excerpt: clipComplete(llmsBody, 480) };
  let discovered = homepage.ok ? discoverKeyPages(homeFetched.body, homepage.finalUrl, maxPages) : [];
  if (!discovered.length && sitemapBody) discovered = urlsFromSitemap(sitemapBody, homepage.finalUrl || assessed.url.toString(), maxPages);
  const pages: PageSnapshot[] = [];
  const fetchedPages = await Promise.all(discovered.map(async (item) => {
    const res = await fetchPage(item.url, 250_000, timeoutMs);
    return res.ok ? parseHtmlPage(res.body, item.url, res.finalUrl, res.status, item.kind) : failedPage(item.url, res, item.kind);
  }));
  pages.push(...fetchedPages);
  return {
    inputUrl: website, fetchedAt, homepage, pages, robots, sitemap, llms,
    discoveredLinks: discovered.map((d) => d.url),
  };
}
