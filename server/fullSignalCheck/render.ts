import { execFile } from "child_process";
import { promisify } from "util";
import fs from "fs/promises";
import os from "os";
import path from "path";
import { assessPublicUrl } from "../signalCheckReply";
import { pdfServiceTimeoutMs, pdfServiceUrl } from "./config";
import { reportToLines, wrapWords, type FullReport } from "./report";
import { renderReportHtml } from "./renderHtml";

export { renderReportHtml } from "./renderHtml";

const execFileAsync = promisify(execFile);
const BROWSER_CANDIDATES = [
  process.env.SIGNAL_CHECK_BROWSER,
  "/opt/google/chrome/chrome",
  "/usr/bin/google-chrome-stable",
  "/usr/bin/chromium",
  "/usr/bin/chromium-browser",
].filter((item): item is string => Boolean(item));

export async function findBrowserBinary(): Promise<string | null> {
  for (const candidate of BROWSER_CANDIDATES) {
    try {
      await fs.access(candidate);
      return candidate;
    } catch { /* try the next binary */ }
  }
  return null;
}

async function runBrowser(dir: string, args: string[], timeout: number) {
  const bin = await findBrowserBinary();
  if (!bin) return false;
  const flags = [
    "--headless=new", "--disable-gpu", "--no-sandbox", "--disable-dev-shm-usage", "--hide-scrollbars",
    "--no-first-run", "--no-default-browser-check", "--disable-extensions",
    `--user-data-dir=${path.join(dir, "profile")}`,
    ...args,
  ];
  try {
    await execFileAsync(bin, flags, { timeout, killSignal: "SIGKILL" });
  } catch {
    // Chrome often writes the file and then does not exit. The caller checks the output.
  }
  return true;
}

/** Above-the-fold homepage image, or null when no browser or the address is not public. */
export async function captureHomepageScreenshot(website: string): Promise<string | null> {
  const assessed = assessPublicUrl(website);
  if (!assessed.ok) return null;
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), "beacon-shot-"));
  const png = path.join(dir, "home.png");
  try {
    const ran = await runBrowser(dir, [
      "--window-size=1280,900",
      "--virtual-time-budget=6000",
      "--run-all-compositor-stages-before-draw",
      `--screenshot=${png}`,
      assessed.url.toString(),
    ], 20_000);
    if (!ran) return null;
    const buf = await fs.readFile(png);
    if (buf.length < 1_000) return null;
    return `data:image/png;base64,${buf.toString("base64")}`;
  } catch {
    return null;
  } finally {
    await fs.rm(dir, { recursive: true, force: true }).catch(() => undefined);
  }
}

export async function composeReportHtml(report: FullReport): Promise<string> {
  const shot = await captureHomepageScreenshot(report.website).catch(() => null);
  return renderReportHtml(report, shot);
}

async function renderHtmlWithBrowser(html: string): Promise<Buffer | null> {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), "beacon-pdf-"));
  const htmlPath = path.join(dir, "report.html");
  const pdfPath = path.join(dir, "report.pdf");
  try {
    await fs.writeFile(htmlPath, html);
    const ran = await runBrowser(dir, ["--no-pdf-header-footer", `--print-to-pdf=${pdfPath}`, `file://${htmlPath}`], 25_000);
    if (!ran) return null;
    const buf = await fs.readFile(pdfPath);
    return looksLikePdf(buf) ? buf : null;
  } catch {
    return null;
  } finally {
    await fs.rm(dir, { recursive: true, force: true }).catch(() => undefined);
  }
}

function pdfEscape(s: string) {
  const clean = s
    .replace(/\u2019|\u2018/g, "'").replace(/\u201c|\u201d/g, '"').replace(/\u2013|\u2014/g, "-").replace(/\u2026/g, "...")
    .replace(/[^\x09\x0a\x0d\x20-\x7e]/g, "");
  return clean.replace(/\\/g, "\\\\").replace(/\(/g, "\\(").replace(/\)/g, "\\)");
}

export function renderPlainPdf(lines: string[]): Buffer {
  const wrapped = (lines.length ? lines : ["Beacon Labs Full Signal Check"]).flatMap((line) => wrapWords(line, 72));
  const perPage = 40;
  const pages: string[][] = [];
  for (let i = 0; i < wrapped.length; i += perPage) pages.push(wrapped.slice(i, i + perPage));
  if (!pages.length) pages.push([""]);
  const objects: Buffer[] = [];
  const pageCount = pages.length;
  const ids = pages.map((_, i) => ({ page: 5 + i * 2, content: 6 + i * 2 }));
  const kids = ids.map((id) => `${id.page} 0 R`).join(" ");
  const put = (n: number, body: string | Buffer) => {
    objects[n] = Buffer.isBuffer(body) ? body : Buffer.from(body, "latin1");
  };
  put(1, "<< /Type /Catalog /Pages 2 0 R >>");
  put(2, `<< /Type /Pages /Count ${pageCount} /Kids [${kids}] >>`);
  put(3, "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>");
  put(4, "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>");
  pages.forEach((pageLines, index) => {
    const commands = [
      "BT", "/F2 15 Tf", "54 748 Td", `(${pdfEscape("Beacon Labs  ·  Full Signal Check")}) Tj`,
      "/F1 9 Tf", "0 -14 Td", `(${pdfEscape(`Page ${index + 1} of ${pageCount}`)}) Tj`,
      "/F1 11 Tf", "0 -22 Td",
    ];
    pageLines.forEach((line, lineIndex) => {
      if (lineIndex) commands.push("0 -14 Td");
      commands.push(`(${pdfEscape(line)}) Tj`);
    });
    commands.push("ET");
    const stream = Buffer.from(commands.join("\n"), "latin1");
    put(ids[index].content, Buffer.concat([
      Buffer.from(`<< /Length ${stream.length} >>\nstream\n`, "latin1"),
      stream,
      Buffer.from("\nendstream", "latin1"),
    ]));
    put(ids[index].page, `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents ${ids[index].content} 0 R /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> >>`);
  });
  const header = Buffer.from("%PDF-1.4\n%\xff\xff\xff\xff\n", "latin1");
  const parts: Buffer[] = [header];
  const offsets = [0];
  let cursor = header.length;
  for (let i = 1; i < objects.length; i++) {
    offsets[i] = cursor;
    const chunk = Buffer.concat([
      Buffer.from(`${i} 0 obj\n`, "latin1"),
      objects[i] || Buffer.from("<< >>", "latin1"),
      Buffer.from("\nendobj\n", "latin1"),
    ]);
    parts.push(chunk);
    cursor += chunk.length;
  }
  let xref = `xref\n0 ${objects.length}\n0000000000 65535 f \n`;
  for (let i = 1; i < objects.length; i++) xref += `${String(offsets[i]).padStart(10, "0")} 00000 n \n`;
  xref += `trailer\n<< /Size ${objects.length} /Root 1 0 R >>\nstartxref\n${cursor}\n%%EOF\n`;
  parts.push(Buffer.from(xref, "latin1"));
  return Buffer.concat(parts);
}

export function renderLocalReportPdf(report: FullReport): Buffer {
  return renderPlainPdf(reportToLines(report));
}

function looksLikePdf(buf: Buffer) {
  return buf.length > 5 && buf.subarray(0, 4).toString("latin1") === "%PDF";
}

export type PdfSource = "pdf-service" | "chromium" | "local";

async function pdfFromService(report: FullReport, html: string, fetchImpl: typeof fetch): Promise<Buffer | null> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), pdfServiceTimeoutMs());
  try {
    const res = await fetchImpl(`${pdfServiceUrl()}/api/generate-signal-check-pdf`, {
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
        scores: Object.fromEntries(report.scores.map((score) => [score.id, score.score])),
      }),
    });
    if (!res.ok) return null;
    const type = res.headers.get("content-type") || "";
    if (type.includes("pdf") || type.includes("octet-stream")) {
      const buf = Buffer.from(await res.arrayBuffer());
      return looksLikePdf(buf) ? buf : null;
    }
    const json = await res.json() as Record<string, unknown>;
    const b64 = json.pdfBase64 || json.pdf_base64 || json.base64;
    if (typeof b64 === "string") {
      const buf = Buffer.from(b64, "base64");
      if (looksLikePdf(buf)) return buf;
    }
    const remote = json.pdfUrl || json.url || json.reportUrl;
    if (typeof remote === "string" && /^https?:\/\//i.test(remote)) {
      const file = await fetchImpl(remote, { signal: ctrl.signal });
      if (file.ok) {
        const buf = Buffer.from(await file.arrayBuffer());
        if (looksLikePdf(buf)) return buf;
      }
    }
    return null;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

export async function renderReportPdf(report: FullReport, html: string, opts: { fetchImpl?: typeof fetch; allowBrowser?: boolean } = {}): Promise<{ pdf: Buffer; source: PdfSource }> {
  // The default local PDF service is a legacy generator that ignores this HTML and writes public files.
  // Render the current private report directly unless an external service is explicitly enabled.
  if (opts.fetchImpl || process.env.SIGNAL_CHECK_USE_PDF_SERVICE === "1") {
    const fromService = await pdfFromService(report, html, opts.fetchImpl || fetch);
    if (fromService) return { pdf: fromService, source: "pdf-service" };
  }
  if (opts.allowBrowser !== false) {
    const visual = await renderHtmlWithBrowser(html);
    if (visual) return { pdf: visual, source: "chromium" };
  }
  return { pdf: renderLocalReportPdf(report), source: "local" };
}
