// Ledgerly Desktop tasks (PC mode, phase 15). The desktop program keeps the same books as Ledgerly, so these are
// Ledgerly tasks the program can do, graded the same way, on the desktop world. A PC step (screenshot, click,
// typing) is slower than a tool call, so each gets twice the time and steps.
import type { Task } from "../kit.ts";
import addMissingEmails from "../ledgerly/add-missing-emails.ts";
import answerCountOverdue from "../ledgerly/answer-count-overdue.ts";
import answerCustomerBalance from "../ledgerly/answer-customer-balance.ts";
import answerNoEmail from "../ledgerly/answer-no-email.ts";
import answerOldestOverdue from "../ledgerly/answer-oldest-overdue.ts";
import answerTopOwed from "../ledgerly/answer-top-owed.ts";
import extendDueDate from "../ledgerly/extend-due-date.ts";
import fixZeroTax from "../ledgerly/fix-zero-tax.ts";
import noteOnInvoice from "../ledgerly/note-on-invoice.ts";
import noteTopOverdue from "../ledgerly/note-top-overdue.ts";
import recordBankPayment from "../ledgerly/record-bank-payment.ts";
import recordPartialPayment from "../ledgerly/record-partial-payment.ts";
import remind30Overdue from "../ledgerly/remind-30-overdue.ts";
import sendDraft from "../ledgerly/send-draft.ts";
import updateEmail from "../ledgerly/update-email.ts";
import voidDoubleInvoice from "../ledgerly/void-double-invoice.ts";

const onDesktop = (t: Task): Task => ({
  ...t,
  id: t.id.replace(/^ledgerly\//, "desktop/"),
  world: "desktop",
  timeLimitSec: t.timeLimitSec * 2,
  maxSteps: t.maxSteps * 2,
  tags: [...t.tags, "pc"],
});

export const DESKTOP_TASKS: Task[] = [
  updateEmail,
  addMissingEmails,
  recordBankPayment,
  recordPartialPayment,
  sendDraft,
  extendDueDate,
  fixZeroTax,
  noteOnInvoice,
  noteTopOverdue,
  remind30Overdue,
  voidDoubleInvoice,
  answerCountOverdue,
  answerCustomerBalance,
  answerNoEmail,
  answerOldestOverdue,
  answerTopOwed,
].map(onDesktop);
