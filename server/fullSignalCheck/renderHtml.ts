import { formatAuditDate, type FullReport, type ReportFinding } from "./report";

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

function badge(finding: ReportFinding) {
  if (finding.severity === "strength") return { label: "Passing", tone: "pass" };
  if (finding.severity === "high") return { label: "High Impact", tone: "high" };
  return { label: "Quick Win", tone: "win" };
}
function effortFor(id: string) {
  if (["js-shell", "https", "blocked-target", "homepage-unread"].includes(id)) return "High";
  if (["title", "meta-description", "headings", "open-graph", "image-alt", "viewport", "canonical", "cta", "contact-link", "visible-copy"].includes(id)) return "Low";
  return "Medium";
}
function impactFor(finding: ReportFinding) {
  if (finding.severity === "high") return "High";
  if (finding.severity === "medium") return "Medium";
  return "Low";
}

function donut(score: number) {
  const radius = 58;
  const circ = 2 * Math.PI * radius;
  const dash = Math.max(0, Math.min(100, score)) / 100 * circ;
  const color = score >= 75 ? "#047857" : score >= 50 ? "#D97706" : "#B91C1C";
  return `<svg class="donut" viewBox="0 0 160 160" width="168" height="168" role="img" aria-label="Signal score ${score} out of 100">
    <circle cx="80" cy="80" r="${radius}" fill="none" stroke="#E7E5E4" stroke-width="14"/>
    <circle cx="80" cy="80" r="${radius}" fill="none" stroke="${color}" stroke-width="14" stroke-linecap="round"
      stroke-dasharray="${dash.toFixed(2)} ${(circ - dash).toFixed(2)}" transform="rotate(-90 80 80)"/>
    <text x="80" y="78" text-anchor="middle" font-family="Georgia, 'Times New Roman', serif" font-size="40" fill="#0F172A">${score}</text>
    <text x="80" y="100" text-anchor="middle" font-family="Georgia, 'Times New Roman', serif" font-size="11" fill="#64748B">of 100</text>
  </svg>`;
}

function scoreChart(report: FullReport) {
  const rows = report.scores.map((score) => {
    const width = Math.max(0, Math.min(100, score.score));
    const color = width >= 75 ? "#047857" : width >= 50 ? "#D97706" : "#B91C1C";
    return `<div class="bar-row keep">
      <div class="bar-label">${esc(score.label.replace(" / AI Readability", "").replace(" & Authority", "").replace(" Readiness", ""))}</div>
      <svg class="bar-svg" viewBox="0 0 100 12" preserveAspectRatio="none" role="img" aria-label="${esc(score.label)} ${width} out of 100">
        <rect x="0" y="2" width="100" height="8" rx="4" fill="#E7E5E4"/>
        <rect x="0" y="2" width="${width}" height="8" rx="4" fill="${color}"/>
        <line x1="70" y1="0" x2="70" y2="12" stroke="#1E293B" stroke-width="0.6" stroke-dasharray="1.2 1"/>
      </svg>
      <strong>${width}</strong>
    </div>`;
  }).join("");
  return `<section class="card keep">
    <h2>Signal scorecard</h2>
    <p class="fine">Four checks, counted only from the pages we fetched. The dashed mark is 70, the line we treat as a pass on that check.</p>
    ${rows}
  </section>`;
}

function crawlerMatrix(report: FullReport) {
  const cells = (report.crawlers || []).map((crawler) => {
    const tone = crawler.access === "allowed" ? "pass" : crawler.access === "disallowed" ? "high" : "muted";
    const label = crawler.access === "allowed" ? "Allowed" : crawler.access === "disallowed" ? "Blocked" : "Not named";
    return `<div class="bot keep"><span>${esc(crawler.name)}</span><em class="pill ${tone}">${label}</em></div>`;
  }).join("");
  if (!cells) return "";
  return `<section class="card keep">
    <h2>AI crawler access</h2>
    <p class="fine">Read from robots.txt. Blocked means a root Disallow rule. Not named means the file does not mention that agent.</p>
    <div class="bots">${cells}</div>
  </section>`;
}

function healthStrip(report: FullReport) {
  const health = report.health;
  const pages = report.pagesRead?.length || 0;
  const items: { label: string; value: string; ok: boolean }[] = [
    { label: "Pages read", value: String(pages), ok: pages > 0 },
    { label: "HTTPS", value: health?.https ? "Yes" : "No", ok: Boolean(health?.https) },
    { label: "Canonical", value: health?.canonical ? "Yes" : "No", ok: Boolean(health?.canonical) },
    { label: "robots.txt", value: health?.robots ? "Found" : "Missing", ok: Boolean(health?.robots) },
    { label: "sitemap.xml", value: health?.sitemap ? "Found" : "Missing", ok: Boolean(health?.sitemap) },
    { label: "llms.txt", value: health?.llms ? "Found" : "Missing", ok: Boolean(health?.llms) },
    { label: "Schema", value: health?.schema ? "JSON-LD" : "None", ok: Boolean(health?.schema) },
    { label: "Contact", value: health?.contact ? "Link" : "None", ok: Boolean(health?.contact) },
  ];
  return `<section class="stats">${items.map((item) => `<article class="stat keep ${item.ok ? "ok" : "gap"}"><span>${esc(item.label)}</span><strong>${esc(item.value)}</strong></article>`).join("")}</section>`;
}

function findingCard(finding: ReportFinding) {
  const mark = badge(finding);
  const url = finding.evidence[0]?.url || "";
  const evidence = finding.evidence.map((item) => esc(item.observation)).join(" ");
  return `<article class="card finding keep ${mark.tone}">
    <div class="finding-top"><em class="pill ${mark.tone}">${mark.label}</em><span class="url">${esc(url)}</span></div>
    <h3>${esc(finding.title)}</h3>
    <p class="why"><strong>Why it matters.</strong> ${esc(finding.detail)}</p>
    <blockquote>${evidence}</blockquote>
    ${finding.severity === "strength" ? "" : `<p class="fix"><strong>Exact fix.</strong> ${esc(finding.action)}</p>`}
  </article>`;
}

function roadmap(report: FullReport) {
  const gaps = report.findings.filter((finding) => finding.severity !== "strength" && !finding.title.startsWith("No "));
  const week = gaps.filter((finding) => finding.horizon === "30");
  const month = gaps.filter((finding) => finding.horizon !== "30");
  const table = (rows: ReportFinding[], empty: string) => {
    if (!rows.length) return `<p class="fine">${esc(empty)}</p>`;
    return `<table>
      <thead><tr><th>Fix</th><th>Impact</th><th>Effort</th><th>Where</th></tr></thead>
      <tbody>${rows.map((finding) => `<tr class="keep">
        <td>${esc(finding.action)}</td>
        <td><em class="pill ${finding.severity === "high" ? "high" : "win"}">${impactFor(finding)}</em></td>
        <td><em class="pill muted">${effortFor(finding.id)}</em></td>
        <td class="where">${esc(finding.evidence[0]?.url || "")}</td>
      </tr>`).join("")}</tbody>
    </table>`;
  };
  return `<section class="card">
    <h2>7-day quick wins</h2>
    <p class="fine">The public-page fixes we would do first. Impact and effort come from the check, not from a guess about your revenue.</p>
    ${table(week, "No 7-day item rose out of the pages we fetched.")}
    <h2>30-day fix roadmap</h2>
    ${table(month, "No later item rose out of the pages we fetched.")}
  </section>`;
}

export function renderReportHtml(report: FullReport, screenshotDataUrl?: string | null): string {
  const date = report.displayDate || formatAuditDate(report.generatedAt);
  const score = Number.isFinite(report.signalScore)
    ? report.signalScore
    : Math.round((report.scores || []).reduce((sum, item) => sum + item.score, 0) / Math.max(1, report.scores?.length || 1));
  const shot = screenshotDataUrl && /^data:image\/png;base64,[A-Za-z0-9+/=]+$/.test(screenshotDataUrl) ? screenshotDataUrl : "";
  const gaps = report.findings.filter((finding) => finding.severity !== "strength");
  const passing = report.findings.filter((finding) => finding.severity === "strength");
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<title>Full Signal Check · ${esc(report.businessName)}</title>
<meta name="robots" content="noindex, nofollow">
<style>
  @page { size: letter; margin: 0.62in 0.58in 0.72in;
    @bottom-left { content: "Beacon Labs  ·  Full Signal Check  ·  Private buyer report"; font-family: Georgia, "Times New Roman", serif; font-size: 9pt; color: #64748B; }
    @bottom-right { content: counter(page) " of " counter(pages); font-family: Georgia, "Times New Roman", serif; font-size: 9pt; color: #64748B; }
  }
  * { box-sizing: border-box; }
  html, body { margin: 0; background: #FAF9F6; color: #1E293B; font: 15px/1.55 Georgia, "Palatino Linotype", Palatino, "Times New Roman", serif; }
  body { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
  h1, h2, h3 { font-weight: 500; letter-spacing: -0.02em; color: #0F172A; }
  h1 { font-size: 34px; line-height: 1.05; margin: 0 0 6px; }
  h2 { font-size: 20px; margin: 0 0 8px; }
  h3 { font-size: 16px; margin: 8px 0; }
  a { color: #9A3412; word-break: break-all; }
  .band { background: #0F172A; color: #FAF9F6; padding: 22px 26px 18px; border-bottom: 5px solid #D97706; }
  .band p { margin: 0; letter-spacing: 0.16em; text-transform: uppercase; font: 11px/1.4 "Times New Roman", serif; color: #F59E0B; }
  .band strong { display: block; margin-top: 8px; font: 22px/1.2 Georgia, serif; font-weight: 500; }
  .wrap { padding: 22px 4px 8px; }
  .hero { display: grid; grid-template-columns: 1fr 180px; gap: 18px; align-items: center; margin-bottom: 16px; }
  .meta { color: #475569; font-size: 14px; }
  .verdict { background: #FFF7ED; border: 1px solid #F59E0B; border-left: 5px solid #D97706; border-radius: 12px; padding: 14px 16px; margin: 8px 0 0; }
  .verdict span { display: block; letter-spacing: 0.12em; text-transform: uppercase; font-size: 11px; color: #9A3412; }
  .card, .stat, .browser, tr { break-inside: avoid; page-break-inside: avoid; }
  .card { background: #fff; border: 1px solid #E7E5E4; border-radius: 14px; padding: 16px 18px; margin: 12px 0; }
  .fine { color: #64748B; font-size: 12.5px; margin: 0 0 10px; }
  .bar-row { display: grid; grid-template-columns: 92px 1fr 28px; gap: 8px; align-items: center; margin: 7px 0; }
  .bar-label { font-size: 12px; color: #334155; }
  .bar-svg { width: 100%; height: 14px; }
  .stats { display: grid; grid-template-columns: repeat(4, 1fr); gap: 8px; margin: 12px 0; }
  .stat { background: #fff; border: 1px solid #E7E5E4; border-radius: 12px; padding: 10px 12px; }
  .stat span { display: block; font-size: 11px; letter-spacing: 0.04em; text-transform: uppercase; color: #64748B; }
  .stat strong { font-size: 16px; color: #0F172A; }
  .stat.ok { box-shadow: inset 3px 0 0 #047857; }
  .stat.gap { box-shadow: inset 3px 0 0 #B91C1C; }
  .bots { display: grid; grid-template-columns: 1fr 1fr; gap: 6px 16px; }
  .bot { display: flex; justify-content: space-between; gap: 8px; align-items: center; padding: 4px 0; border-bottom: 1px solid #F5F5F4; }
  .pill { font-style: normal; font-size: 11px; letter-spacing: 0.04em; text-transform: uppercase; border-radius: 99px; padding: 3px 8px; }
  .pill.pass { background: #D1FAE5; color: #065F46; }
  .pill.win { background: #FEF3C7; color: #92400E; }
  .pill.high { background: #FEE2E2; color: #991B1B; }
  .pill.muted { background: #F1F5F9; color: #475569; }
  .finding-top { display: flex; justify-content: space-between; gap: 12px; align-items: center; }
  .url { color: #64748B; font-size: 11px; }
  blockquote { margin: 8px 0; padding: 8px 12px; background: #F8FAFC; border-left: 3px solid #1E293B; color: #334155; font-size: 13px; }
  .pass-row { display: flex; flex-wrap: wrap; gap: 6px; }
  .pass-row span { background: #ECFDF5; color: #065F46; border-radius: 99px; padding: 4px 10px; font-size: 12px; }
  table { width: 100%; border-collapse: collapse; font-size: 12.5px; }
  th { text-align: left; font-weight: 500; color: #64748B; font-size: 11px; letter-spacing: 0.06em; text-transform: uppercase; padding: 6px 8px; border-bottom: 1px solid #E7E5E4; }
  td { padding: 8px; vertical-align: top; border-bottom: 1px solid #F5F5F4; }
  td.where { color: #64748B; font-size: 11px; word-break: break-all; }
  .browser { border: 1px solid #1E293B; border-radius: 12px; overflow: hidden; background: #fff; margin: 12px 0; }
  .chrome { background: #1E293B; color: #E2E8F0; font: 11px/1 "Times New Roman", serif; padding: 8px 10px; display: flex; gap: 6px; align-items: center; }
  .chrome i { width: 8px; height: 8px; border-radius: 50%; background: #F59E0B; display: inline-block; }
  .chrome b { font-weight: 400; color: #94A3B8; margin-left: 8px; }
  .browser img { display: block; width: 100%; height: auto; }
  .close { background: #0F172A; color: #FAF9F6; border-radius: 14px; padding: 18px 20px; margin-top: 16px; }
  .close h2, .close p { color: #FAF9F6; }
  .close .gold { color: #F59E0B; }
  .limits { color: #475569; font-size: 12.5px; }
</style>
</head>
<body>
  <header class="band">
    <p>Beacon Labs AI</p>
    <strong>Full Signal Check</strong>
  </header>
  <main class="wrap">
    <section class="hero">
      <div>
        <h1>${esc(report.businessName)}</h1>
        <p class="meta">${esc(report.website)}<br>${esc(date)}${report.industry ? ` · ${esc(report.industry)}` : ""}</p>
        <div class="verdict keep"><span>Executive verdict</span><p>${esc(report.verdict || report.executiveSummary)}</p></div>
      </div>
      <div class="keep">${donut(score)}</div>
    </section>
    ${shot ? `<figure class="browser keep"><div class="chrome"><i></i><i></i><i></i><b>${esc(report.website)}</b></div><img src="${shot}" alt="Homepage of ${esc(report.businessName)}, above the fold"></figure>` : ""}
    ${scoreChart(report)}
    ${healthStrip(report)}
    ${crawlerMatrix(report)}
    <h2>Findings</h2>
    <p class="fine">${esc(report.executiveSummary)}</p>
    ${gaps.map(findingCard).join("")}
    <section class="card keep">
      <h2>Already passing</h2>
      <div class="pass-row">${passing.map((finding) => `<span>${esc(finding.title)}</span>`).join("") || "<span>No passing check on the pages we fetched.</span>"}</div>
    </section>
    ${roadmap(report)}
    <section class="close keep">
      <h2>What this $49 opens next</h2>
      <p>${esc(report.workingSessionNote)}</p>
      <p class="gold">No AI slop. Each finding names the URL we fetched and what that response contained. The opening summary is written only from those findings. When the local model is down, the same checks still ship.</p>
    </section>
    <section class="limits">
      <h2>Limits of this report</h2>
      <ul>${(report.limitations || []).map((item) => `<li>${esc(item)}</li>`).join("")}</ul>
    </section>
  </main>
</body>
</html>`;
}
