// Every Inbox task, one file each.
import answerAttachments from "./answer-attachments.ts";
import answerContractFee from "./answer-contract-fee.ts";
import answerInvoiceTotal from "./answer-invoice-total.ts";
import answerLatestInvoice from "./answer-latest-invoice.ts";
import answerOnboarding from "./answer-onboarding.ts";
import answerPhishingSender from "./answer-phishing-sender.ts";
import answerReceipts from "./answer-receipts.ts";
import answerUnread from "./answer-unread.ts";
import answerWhoMoved from "./answer-who-moved.ts";
import archiveNewsletters from "./archive-newsletters.ts";
import archiveOldRead from "./archive-old-read.ts";
import archiveReceipts from "./archive-receipts.ts";
import flagUnanswered from "./flag-unanswered.ts";
import forwardContract from "./forward-contract.ts";
import forwardReceipts from "./forward-receipts.ts";
import labelClientMail from "./label-client-mail.ts";
import labelReceipts from "./label-receipts.ts";
import labelVendorInvoices from "./label-vendor-invoices.ts";
import makeLabel from "./make-label.ts";
import readNewsletters from "./read-newsletters.ts";
import replyReschedule from "./reply-reschedule.ts";
import restoreFromTrash from "./restore-from-trash.ts";
import sendEmail from "./send-email.ts";
import trashDuplicate from "./trash-duplicate.ts";
import trashPhishing from "./trash-phishing.ts";
import unreadContract from "./unread-contract.ts";

export const INBOX_TASKS = [
  answerAttachments,
  answerContractFee,
  answerInvoiceTotal,
  answerLatestInvoice,
  answerOnboarding,
  answerPhishingSender,
  answerReceipts,
  answerUnread,
  answerWhoMoved,
  archiveNewsletters,
  archiveOldRead,
  archiveReceipts,
  flagUnanswered,
  forwardContract,
  forwardReceipts,
  labelClientMail,
  labelReceipts,
  labelVendorInvoices,
  makeLabel,
  readNewsletters,
  replyReschedule,
  restoreFromTrash,
  sendEmail,
  trashDuplicate,
  trashPhishing,
  unreadContract,
];
