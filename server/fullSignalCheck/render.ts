import { pdfServiceTimeoutMs, pdfServiceUrl } from "./config";
import { reportToLines, type FullReport } from "./report";

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

export function renderReportHtml(report: FullReport): string {
  const scores = report.scores.map((s) => `
    <section class="score">
      <div class="score-top"><h3>${esc(s.label)}</h3><strong>${s.score}<span>/100</span></strong></div>
      <div class="bar" aria-hidden="true"><span style="width:${Math.max(0, Math.min(100, s.score))}%"></span></div>
      ${s.passed.length ? `<p class="ok">In place: ${esc(s.passed.join("; "))}</p>` : ""}
      ${s.missed.length ? `<p class="gap">Missing: ${esc(s.missed.join("; "))}</p>` : ""}
    </section>`).join("");
  const findings = report.findings.map((f) => `
    <article class="finding ${esc(f.severity)}">
      <p class="kicker">${f.severity === "strength" ? "In place" : esc(f.severity)} · ${esc(f.area)}</p>
      <h3>${esc(f.title)}</h3>
      <p>${esc(f.detail)}</p>
      <ul>${f.evidence.map((e) => `<li><span>${esc(e.observation)}</span> <a href="${esc(e.url)}">${esc(e.url)}</a></li>`).join("")}</ul>
      ${f.severity === "strength" ? "" : `<p class="action"><strong>Do next.</strong> ${esc(f.action)}</p>`}
    </article>`).join("");
  const plan = report.plan.map((block) => `
    <section>
      <h3>${esc(block.horizon)} days</h3>
      <ol>${block.items.map((item) => `<li><strong>${esc(item.title)}</strong><p>${esc(item.detail)}</p><p class="evidence">${esc(item.evidence)}</p></li>`).join("")}</ol>
    </section>`).join("");
  const pages = report.pagesRead.map((p) => `<li>${p.ok ? "Read" : "Not read"} · HTTP ${p.status} · ${esc(p.kind)} · ${esc(p.title || "(no title)")} · ${esc(p.url)}</li>`).join("");
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Full Signal Check · ${esc(report.businessName)}</title>
<meta name="robots" content="noindex, nofollow">
<style>
  :root { color-scheme: light; --ink:#142027; --muted:#4d5d66; --line:#d5e0e4; --teal:#0c6e78; --paper:#f6f8f8; --card:#fff; }
  * { box-sizing: border-box; }
  body { margin: 0; background: var(--paper); color: var(--ink); font: 16px/1.55 Georgia, "Iowan Old Style", serif; }
  header { background: #0c1c24; color: #f4f7f8; padding: 36px 8vw 28px; }
  header p { letter-spacing: .16em; text-transform: uppercase; font: 12px/1.4 "Avenir Next", "Segoe UI", sans-serif; color: #8fd0c8; margin: 0 0 8px; }
  h1 { font-weight: 500; font-size: clamp(32px, 4vw, 48px); line-height: 1.1; margin: 0 0 8px; }
  header .meta { color: #c5d4da; font: 15px/1.5 "Avenir Next", "Segoe UI", sans-serif; }
  main { max-width: 880px; margin: 0 auto; padding: 28px 20px 64px; }
  h2 { font-size: 26px; font-weight: 500; margin: 36px 0 12px; }
  h3 { margin: 0 0 6px; font-size: 18px; }
  .summary, .note, .finding, .score, .plan section { background: var(--card); border: 1px solid var(--line); border-radius: 12px; padding: 16px 18px; }
  .summary { font-size: 18px; }
  .scores { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; }
  .score-top { display: flex; justify-content: space-between; gap: 12px; align-items: baseline; }
  .score strong { font: 28px/1 "Avenir Next", "Segoe UI", sans-serif; color: var(--teal); }
  .score strong span { font-size: 14px; color: var(--muted); }
  .bar { height: 8px; background: #e4eeef; border-radius: 99px; margin: 8px 0; }
  .bar span { display: block; height: 100%; background: var(--teal); border-radius: 99px; }
  .ok, .gap, .evidence { color: var(--muted); font: 14px/1.45 "Avenir Next", "Segoe UI", sans-serif; }
  .finding { margin: 12px 0; }
  .finding.high { border-left: 4px solid #9a3412; }
  .finding.medium { border-left: 4px solid #a16207; }
  .finding.low { border-left: 4px solid #3f6212; }
  .finding.strength { border-left: 4px solid var(--teal); }
  .kicker { margin: 0 0 4px; font: 12px/1.2 "Avenir Next", "Segoe UI", sans-serif; letter-spacing: .08em; text-transform: uppercase; color: var(--muted); }
  .finding ul { padding-left: 18px; }
  .finding a { color: var(--teal); word-break: break-all; }
  .plan { display: grid; grid-template-columns: 1fr; gap: 12px; }
  .note { background: #eef6f6; }
  footer { color: var(--muted); font: 13px/1.45 "Avenir Next", "Segoe UI", sans-serif; margin-top: 28px; }
  @media print {
    header { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
    .finding, .score { break-inside: avoid; }
    a { color: inherit; text-decoration: none; }
  }
  @media (max-width: 720px) { .scores { grid-template-columns: 1fr; } }
</style>
</head>
<body>
<header>
  <p>Beacon Labs · Full Signal Check</p>
  <h1>${esc(report.businessName)}</h1>
  <div class="meta">${esc(report.website)}<br>Prepared ${esc(report.generatedAt)}${report.industry ? ` · ${esc(report.industry)}` : ""}</div>
</header>
<main>
  <h2>Executive summary</h2>
  <section class="summary"><p>${esc(report.executiveSummary)}</p></section>
  <h2>Signal scorecard</h2>
  <div class="scores">${scores}</div>
  <h2>Pages we fetched</h2>
  <ul>${pages}</ul>
  <h2>Detailed findings</h2>
  ${findings}
  <h2>30 / 60 / 90-day plan</h2>
  <div class="plan">${plan}</div>
  ${report.question ? `<h2>What you asked</h2><section class="note"><p>${esc(report.question)}</p><p class="evidence">These are your words. The findings above stay with the pages we fetched.</p></section>` : ""}
  <h2>Working Session</h2>
  <section class="note"><p>${esc(report.workingSessionNote)}</p></section>
  <h2>Limits of this report</h2>
  <ul>${report.limitations.map((item) => `<li>${esc(item)}</li>`).join("")}</ul>
  <footer>
    <p>Narrative source: ${report.synthesisMode === "ollama" ? "Beacon's local model, written only from the findings above." : "Assembled directly from the findings above, because the local model was not used."}</p>
    ${report.ollamaRetryable ? "<p>The local model was unreachable when this report was prepared. The findings are complete. The narrative can be refreshed later.</p>" : ""}
    <p>Beacon Labs · beaconlabs.ai · This link is private to the buyer.</p>
  </footer>
</main>
</body>
</html>`;
}

function pdfEscape(s: string) {
  const clean = s
    .replace(/\u2019|\u2018/g, "'").replace(/\u201c|\u201d/g, '"').replace(/\u2013|\u2014/g, "-").replace(/\u2026/g, "...")
    .replace(/[^\x09\x0a\x0d\x20-\x7e]/g, "");
  return clean.replace(/\\/g, "\\\\").replace(/\(/g, "\\(").replace(/\)/g, "\\)");
}

export function renderPlainPdf(lines: string[]): Buffer {
  const width = 92;
  const wrapped: string[] = [];
  for (const line of lines.length ? lines : ["Beacon Labs Full Signal Check"]) {
    if (line.length <= width) wrapped.push(line);
    else for (let i = 0; i < line.length; i += width) wrapped.push(line.slice(i, i + width));
  }
  const perPage = 40;
  const pages: string[][] = [];
  for (let i = 0; i < wrapped.length; i += perPage) pages.push(wrapped.slice(i, i + perPage));
  if (!pages.length) pages.push([""]);
  const objects: Buffer[] = [];
  const pageCount = pages.length;
  const ids = pages.map((_, i) => ({ page: 5 + i * 2, content: 6 + i * 2 }));
  const kids = ids.map((id) => `${id.page} 0 R`).join(" ");
  const put = (n: number, body: string | Buffer) => {
    const buf = Buffer.isBuffer(body) ? body : Buffer.from(body, "latin1");
    objects[n] = buf;
  };
  put(1, "<< /Type /Catalog /Pages 2 0 R >>");
  put(2, `<< /Type /Pages /Count ${pageCount} /Kids [${kids}] >>`);
  put(3, "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>");
  put(4, "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>");
  pages.forEach((pageLines, index) => {
    const commands = [
      "BT",
      "/F2 15 Tf",
      "54 748 Td",
      `(${pdfEscape("Beacon Labs  ·  Full Signal Check")}) Tj`,
      "/F1 9 Tf",
      "0 -14 Td",
      `(${pdfEscape(`Page ${index + 1} of ${pageCount}`)}) Tj`,
      "/F1 11 Tf",
      "0 -22 Td",
    ];
    pageLines.forEach((line, lineIndex) => {
      if (lineIndex) commands.push("0 -14 Td");
      commands.push(`(${pdfEscape(line)}) Tj`);
    });
    commands.push("ET");
    const stream = Buffer.from(commands.join("\n"), "latin1");
    const content = Buffer.concat([
      Buffer.from(`<< /Length ${stream.length} >>\nstream\n`, "latin1"),
      stream,
      Buffer.from("\nendstream", "latin1"),
    ]);
    put(ids[index].content, content);
    put(ids[index].page, `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents ${ids[index].content} 0 R /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> >>`);
  });
  const header = Buffer.from("%PDF-1.4\n%\xff\xff\xff\xff\n", "latin1");
  const parts: Buffer[] = [header];
  const offsets = [0];
  let cursor = header.length;
  const count = objects.length;
  for (let i = 1; i < count; i++) {
    offsets[i] = cursor;
    const chunk = Buffer.concat([
      Buffer.from(`${i} 0 obj\n`, "latin1"),
      objects[i] || Buffer.from("<< >>", "latin1"),
      Buffer.from("\nendobj\n", "latin1"),
    ]);
    parts.push(chunk);
    cursor += chunk.length;
  }
  let xref = `xref\n0 ${count}\n0000000000 65535 f \n`;
  for (let i = 1; i < count; i++) xref += `${String(offsets[i]).padStart(10, "0")} 00000 n \n`;
  xref += `trailer\n<< /Size ${count} /Root 1 0 R >>\nstartxref\n${cursor}\n%%EOF\n`;
  parts.push(Buffer.from(xref, "latin1"));
  return Buffer.concat(parts);
}

export function renderLocalReportPdf(report: FullReport): Buffer {
  return renderPlainPdf(reportToLines(report));
}

function looksLikePdf(buf: Buffer) {
  return buf.length > 5 && buf.subarray(0, 4).toString("latin1") === "%PDF";
}

export async function renderReportPdf(report: FullReport, html: string, opts: { fetchImpl?: typeof fetch } = {}): Promise<{ pdf: Buffer; source: "pdf-service" | "local" }> {
  const fetchImpl = opts.fetchImpl || fetch;
  const local = () => ({ pdf: renderLocalReportPdf(report), source: "local" as const });
  const url = `${pdfServiceUrl()}/api/generate-signal-check-pdf`;
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), pdfServiceTimeoutMs());
  try {
    const res = await fetchImpl(url, {
      method: "POST",
      headers: { "Content-Type": "application/json", Accept: "application/pdf, application/json" },
      signal: ctrl.signal,
      body: JSON.stringify({
        prospect: report.buyerName,
        company: report.businessName,
        website: report.website,
        industry: report.industry,
        title: `Full Signal Check — ${report.businessName}`,
        html,
        storePublic: false,
        scores: Object.fromEntries(report.scores.map((s) => [s.id, s.score])),
      }),
    });
    if (!res.ok) return local();
    const type = res.headers.get("content-type") || "";
    if (type.includes("pdf") || type.includes("octet-stream")) {
      const buf = Buffer.from(await res.arrayBuffer());
      if (looksLikePdf(buf)) return { pdf: buf, source: "pdf-service" };
      return local();
    }
    const json = await res.json() as Record<string, unknown>;
    const b64 = json.pdfBase64 || json.pdf_base64 || json.base64;
    if (typeof b64 === "string") {
      const buf = Buffer.from(b64, "base64");
      if (looksLikePdf(buf)) return { pdf: buf, source: "pdf-service" };
    }
    const remote = json.pdfUrl || json.url || json.reportUrl;
    if (typeof remote === "string" && /^https?:\/\//i.test(remote)) {
      const file = await fetchImpl(remote, { signal: ctrl.signal });
      if (file.ok) {
        const buf = Buffer.from(await file.arrayBuffer());
        if (looksLikePdf(buf)) return { pdf: buf, source: "pdf-service" };
      }
    }
    return local();
  } catch {
    return local();
  } finally {
    clearTimeout(timer);
  }
}
