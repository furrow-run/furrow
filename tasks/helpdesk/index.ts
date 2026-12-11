// Every Helpdesk task, one file each.
import answerAgentLoad from "./answer-agent-load.ts";
import answerBillingCount from "./answer-billing-count.ts";
import answerBreached from "./answer-breached.ts";
import answerBusiestCustomer from "./answer-busiest-customer.ts";
import answerOldestOpen from "./answer-oldest-open.ts";
import answerPlan from "./answer-plan.ts";
import answerUnassigned from "./answer-unassigned.ts";
import answerUrgent from "./answer-urgent.ts";
import assignBilling from "./assign-billing.ts";
import bugsToTech from "./bugs-to-tech.ts";
import confirmCancellations from "./confirm-cancellations.ts";
import dedupeAndEscalate from "./dedupe-and-escalate.ts";
import escalateEnterprise from "./escalate-enterprise.ts";
import internalNote from "./internal-note.ts";
import loginMacro from "./login-macro.ts";
import mergeDuplicates from "./merge-duplicates.ts";
import noteBreached from "./note-breached.ts";
import outageResponse from "./outage-response.ts";
import paymentFailedUrgent from "./payment-failed-urgent.ts";
import reassignAgent from "./reassign-agent.ts";
import refundMacro from "./refund-macro.ts";
import reopenTicket from "./reopen-ticket.ts";
import replyAndWait from "./reply-and-wait.ts";
import solveOldPending from "./solve-old-pending.ts";
import tagVip from "./tag-vip.ts";
import thankFeedback from "./thank-feedback.ts";
import ticketFromCall from "./ticket-from-call.ts";
import triageUntagged from "./triage-untagged.ts";
import urgentOutages from "./urgent-outages.ts";

export const HELPDESK_TASKS = [
  answerAgentLoad,
  answerBillingCount,
  answerBreached,
  answerBusiestCustomer,
  answerOldestOpen,
  answerPlan,
  answerUnassigned,
  answerUrgent,
  assignBilling,
  bugsToTech,
  confirmCancellations,
  dedupeAndEscalate,
  escalateEnterprise,
  internalNote,
  loginMacro,
  mergeDuplicates,
  noteBreached,
  outageResponse,
  paymentFailedUrgent,
  reassignAgent,
  refundMacro,
  reopenTicket,
  replyAndWait,
  solveOldPending,
  tagVip,
  thankFeedback,
  ticketFromCall,
  triageUntagged,
  urgentOutages,
];
