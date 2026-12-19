import fs from "fs/promises";
import path from "path";
import { auditSite } from "./audit";
import { buildDeterministicReport, reportToLines, type ReportBuyer } from "./report";
import { composeReportHtml, renderReportPdf } from "./render";
import { applySynthesis } from "./synthesize";

export type SmokeResult = { outDir: string; htmlPath: string; pdfPath: string; jsonPath: string; synthesisMode: string; ollamaRetryable: boolean; pages: number; pdfSource: string };

export async function runSmoke(website: string, outDir: string, buyer: Partial<ReportBuyer> = {}): Promise<SmokeResult> {
  const audit = await auditSite(website);
  const draft = buildDeterministicReport(audit, {
    name: buyer.name || "Sample",
    businessName: buyer.businessName || audit.homepage?.title || website,
    website,
    industry: buyer.industry || "",
    question: buyer.question || "",
  });
  const report = await applySynthesis(draft);
  const html = await composeReportHtml(report);
  const rendered = await renderReportPdf(report, html);
  await fs.mkdir(outDir, { recursive: true });
  const htmlPath = path.join(outDir, "full-signal-check.html");
  const pdfPath = path.join(outDir, "full-signal-check.pdf");
  const jsonPath = path.join(outDir, "full-signal-check.json");
  const textPath = path.join(outDir, "full-signal-check.txt");
  await fs.writeFile(htmlPath, html);
  await fs.writeFile(pdfPath, rendered.pdf);
  await fs.writeFile(jsonPath, JSON.stringify({ ...report, pdfSource: rendered.source }, null, 2));
  await fs.writeFile(textPath, reportToLines(report).join("\n"));
  return { outDir, htmlPath, pdfPath, jsonPath, synthesisMode: report.synthesisMode, ollamaRetryable: report.ollamaRetryable, pages: report.pagesRead.length, pdfSource: rendered.source };
}
