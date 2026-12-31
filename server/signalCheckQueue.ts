
import fs from "fs";
import path from "path";
import crypto from "crypto";
import { freeQueueDir, signalAlert, writeJsonAtomic } from "./signalCheckAlerts";
import { processSignalCheck, type ReplyContext, type SignalCheckSubmission } from "./signalCheckReply";

type FreeJob = {
  id: string;
  submission: SignalCheckSubmission;
  context: ReplyContext;
  createdAt: string;
  updatedAt: string;
  status: "pending" | "processing" | "done" | "retry" | "failed";
  attempts: number;
  nextAttemptAt?: string;
  result?: string;
};

const active = new Set<string>();
const MAX_ATTEMPTS = 3;
const fileFor = (id: string) => path.join(freeQueueDir(), id + ".json");

function save(job: FreeJob) {
  job.updatedAt = new Date().toISOString();
  writeJsonAtomic(fileFor(job.id), job);
}
function list(): FreeJob[] {
  let names: string[] = [];
  try { names = fs.readdirSync(freeQueueDir()); } catch { return []; }
  const jobs: FreeJob[] = [];
  for (const n of names) {
    if (!n.endsWith(".json")) continue;
    try { jobs.push(JSON.parse(fs.readFileSync(path.join(freeQueueDir(), n), "utf8")) as FreeJob); }
    catch { console.error("[SignalCheck] unreadable free reply queue record"); }
  }
  return jobs;
}

/** Persist before acknowledging the visitor, so a restart cannot lose the reply. */
export function queueFreeSignalCheck(submission: SignalCheckSubmission, context: ReplyContext): string {
  const now = new Date().toISOString();
  const job: FreeJob = { id: crypto.randomUUID(), submission, context, createdAt: now, updatedAt: now, status: "pending", attempts: 0 };
  save(job);
  void run(job.id);
  return job.id;
}

async function run(id: string): Promise<void> {
  if (active.has(id)) return;
  active.add(id);
  let job: FreeJob | undefined;
  try {
    job = JSON.parse(fs.readFileSync(fileFor(id), "utf8")) as FreeJob;
    if (!job || job.status === "done" || job.status === "failed") return;
    job.status = "processing";
    job.attempts += 1;
    save(job);
    const result = await processSignalCheck(job.submission, job.context);
    job.result = result.mode + (result.reason ? ":" + result.reason : "");
    if (result.mode === "failed") {
      await signalAlert("free:" + job.id + ":send", "Beacon Labs Signal Check alert: the free preview email for request " + job.id + " could not be sent. The request is saved and will be retried.");
      job.status = job.attempts < MAX_ATTEMPTS ? "retry" : "failed";
      job.nextAttemptAt = new Date(Date.now() + job.attempts * 2 * 60 * 1000).toISOString();
    } else {
      job.status = "done";
      delete job.nextAttemptAt;
      if (job.submission.website && result.mode === "ack_fallback" &&
          !["model_timeout", "model_unreachable", "model_output_rejected"].includes(result.reason || "")) {
        await signalAlert("free:" + job.id + ":scan", "Beacon Labs Signal Check alert: the website scan for free preview request " + job.id + " failed (" + (result.reason || "unknown") + "). The requester received an acknowledgment instead.");
      }
      if (!result.stored && result.mode !== "skipped") {
        await signalAlert("free:" + job.id + ":crm", "Beacon Labs Signal Check alert: free preview request " + job.id + " could not be stored in the CRM. It remains in the intake log.");
      }
    }
    save(job);
  } catch {
    console.error("[SignalCheck] free reply queue error");
    if (job) {
      job.status = job.attempts < MAX_ATTEMPTS ? "retry" : "failed";
      job.nextAttemptAt = new Date(Date.now() + 2 * 60 * 1000).toISOString();
      try { save(job); } catch { /* previous queue record remains */ }
      await signalAlert("free:" + job.id + ":queue", "Beacon Labs Signal Check alert: processing failed for free preview request " + job.id + ".");
    }
  } finally {
    active.delete(id);
  }
}

export async function recoverFreeSignalChecks(): Promise<void> {
  for (const job of list()) {
    if (active.has(job.id)) continue;
    if (job.status === "pending" || job.status === "processing") {
      if (job.attempts >= MAX_ATTEMPTS) {
        job.status = "failed";
        save(job);
        await signalAlert("free:" + job.id + ":interrupted", "Beacon Labs Signal Check alert: free preview request " + job.id + " was interrupted repeatedly and needs attention.");
      } else {
        console.log("[SignalCheck] recovering free reply " + job.id);
        void run(job.id);
      }
    } else if (job.status === "retry" && (!job.nextAttemptAt || Date.now() >= Date.parse(job.nextAttemptAt))) {
      void run(job.id);
    }
  }
}

export async function checkOverdueFreeSignalChecks(now = Date.now()): Promise<void> {
  for (const job of list()) {
    if (job.status !== "done" && now - Date.parse(job.createdAt) >= 2 * 60 * 60 * 1000) {
      await signalAlert("free:" + job.id + ":overdue", "Beacon Labs Signal Check alert: free preview request " + job.id + " has not been delivered within 2 hours (status: " + job.status + ").");
    }
  }
}

export function startFreeSignalCheckRecovery() {
  setTimeout(() => void recoverFreeSignalChecks(), 2_000).unref();
  setInterval(() => void recoverFreeSignalChecks(), 60_000).unref();
}
