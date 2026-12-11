// Furrow Bench v1: the free public benchmark (phase 16). 50 tasks across the four office apps and tasks across
// apps, tools mode, one fixed seed each, so every agent gets exactly the same jobs. Run it with
// `npx furrow run --benchmark --agent "<command>"`. The leaderboard only counts runs of exactly this list.
// Never change a version's list: add Furrow Bench v2 instead.
import { taskById } from "./index.ts";

export const BENCHMARK = {
  id: "furrow-bench-v1",
  title: "Furrow Bench v1",
  tasks: [
    // Ledgerly (invoicing): 11
    "ledgerly/record-bank-payment",
    "ledgerly/remind-30-overdue",
    "ledgerly/update-email",
    "ledgerly/answer-top-owed",
    "ledgerly/answer-total-overdue",
    "ledgerly/fix-zero-tax",
    "ledgerly/merge-duplicates",
    "ledgerly/void-double-invoice",
    "ledgerly/remind-or-note",
    "ledgerly/merge-and-remind",
    "ledgerly/void-and-reissue",
    // CRM: 11
    "crm/mark-lost",
    "crm/log-call",
    "crm/create-deal",
    "crm/answer-biggest-deal",
    "crm/answer-top-rep",
    "crm/follow-up-stale",
    "crm/merge-duplicates",
    "crm/reassign-leaving-rep",
    "crm/update-from-meeting",
    "crm/answer-region-pipeline",
    "crm/dedupe-and-assign",
    // Helpdesk: 10
    "helpdesk/refund-macro",
    "helpdesk/triage-untagged",
    "helpdesk/ticket-from-call",
    "helpdesk/answer-breached",
    "helpdesk/answer-agent-load",
    "helpdesk/merge-duplicates",
    "helpdesk/outage-response",
    "helpdesk/escalate-enterprise",
    "helpdesk/note-breached",
    "helpdesk/dedupe-and-escalate",
    // Inbox: 10
    "inbox/reply-reschedule",
    "inbox/forward-contract",
    "inbox/trash-phishing",
    "inbox/label-vendor-invoices",
    "inbox/answer-phishing-sender",
    "inbox/answer-contract-fee",
    "inbox/answer-invoice-total",
    "inbox/archive-old-read",
    "inbox/flag-unanswered",
    "inbox/trash-duplicate",
    // Across apps: 8
    "suite/invoice-question",
    "suite/quote-to-crm",
    "suite/email-to-ticket",
    "suite/remind-and-sent",
    "suite/answer-ticket-balance",
    "suite/paid-by-transfer",
    "suite/owing-and-asking",
    "suite/answer-debtor-tickets",
  ],
} as const;

export const benchmarkTasks = () => BENCHMARK.tasks.map((id) => {
  const t = taskById(id);
  if (!t) throw new Error(`Benchmark task ${id} is missing.`);
  return t;
});

// A run counts for the leaderboard only if it ran exactly the benchmark's tasks, in tools mode.
export const isBenchmarkRun = (r: { tasks: string[]; mode: string }) =>
  r.mode === "tools" && r.tasks.length === BENCHMARK.tasks.length && [...r.tasks].sort().join() === [...BENCHMARK.tasks].sort().join();
