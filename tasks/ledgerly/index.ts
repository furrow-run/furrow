// Every Ledgerly task, one file each.
import addMissingEmails from "./add-missing-emails.ts";
import answerCountOverdue from "./answer-count-overdue.ts";
import answerCustomerBalance from "./answer-customer-balance.ts";
import answerNoEmail from "./answer-no-email.ts";
import answerOldestOverdue from "./answer-oldest-overdue.ts";
import answerTopOwed from "./answer-top-owed.ts";
import answerTotalOverdue from "./answer-total-overdue.ts";
import createInvoice from "./create-invoice.ts";
import draftInvoice from "./draft-invoice.ts";
import extendDueDate from "./extend-due-date.ts";
import fixLinePrice from "./fix-line-price.ts";
import fixZeroTax from "./fix-zero-tax.ts";
import invoiceTaxExempt from "./invoice-tax-exempt.ts";
import mergeAndRemind from "./merge-and-remind.ts";
import mergeDuplicates from "./merge-duplicates.ts";
import newCustomerInvoice from "./new-customer-invoice.ts";
import noteOnInvoice from "./note-on-invoice.ts";
import noteTopOverdue from "./note-top-overdue.ts";
import paidNoReminder from "./paid-no-reminder.ts";
import recordBankPayment from "./record-bank-payment.ts";
import recordPartialPayment from "./record-partial-payment.ts";
import recordPaymentsBatch from "./record-payments-batch.ts";
import remind30Overdue from "./remind-30-overdue.ts";
import remindCustomer from "./remind-customer.ts";
import remindNotRecent from "./remind-not-recent.ts";
import remindOrNote from "./remind-or-note.ts";
import sendDraft from "./send-draft.ts";
import updateEmail from "./update-email.ts";
import voidAndReissue from "./void-and-reissue.ts";
import voidDoubleInvoice from "./void-double-invoice.ts";

export const LEDGERLY_TASKS = [
  addMissingEmails,
  answerCountOverdue,
  answerCustomerBalance,
  answerNoEmail,
  answerOldestOverdue,
  answerTopOwed,
  answerTotalOverdue,
  createInvoice,
  draftInvoice,
  extendDueDate,
  fixLinePrice,
  fixZeroTax,
  invoiceTaxExempt,
  mergeAndRemind,
  mergeDuplicates,
  newCustomerInvoice,
  noteOnInvoice,
  noteTopOverdue,
  paidNoReminder,
  recordBankPayment,
  recordPartialPayment,
  recordPaymentsBatch,
  remind30Overdue,
  remindCustomer,
  remindNotRecent,
  remindOrNote,
  sendDraft,
  updateEmail,
  voidAndReissue,
  voidDoubleInvoice,
];
