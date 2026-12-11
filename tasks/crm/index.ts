// Every CRM task, one file each.
import advanceDeal from "./advance-deal.ts";
import answerBiggestDeal from "./answer-biggest-deal.ts";
import answerCompanyDeals from "./answer-company-deals.ts";
import answerContactOwner from "./answer-contact-owner.ts";
import answerPipeline from "./answer-pipeline.ts";
import answerRegionPipeline from "./answer-region-pipeline.ts";
import answerRepOpenDeals from "./answer-rep-open-deals.ts";
import answerStaleCount from "./answer-stale-count.ts";
import answerTopRep from "./answer-top-rep.ts";
import answerWonCount from "./answer-won-count.ts";
import assignOwnerlessDeals from "./assign-ownerless-deals.ts";
import assignUnowned from "./assign-unowned.ts";
import closeOldProposals from "./close-old-proposals.ts";
import completeOverdueTodos from "./complete-overdue-todos.ts";
import createContact from "./create-contact.ts";
import createDeal from "./create-deal.ts";
import dedupeAndAssign from "./dedupe-and-assign.ts";
import fillMissingEmails from "./fill-missing-emails.ts";
import fixMissingAmounts from "./fix-missing-amounts.ts";
import followUpStale from "./follow-up-stale.ts";
import linkContactsToCompanies from "./link-contacts-to-companies.ts";
import logCall from "./log-call.ts";
import markLost from "./mark-lost.ts";
import mergeDuplicates from "./merge-duplicates.ts";
import moveWon from "./move-won.ts";
import noteAndFollowUp from "./note-and-follow-up.ts";
import noteOnCompany from "./note-on-company.ts";
import reassignLeavingRep from "./reassign-leaving-rep.ts";
import scheduleReviews from "./schedule-reviews.ts";
import updateEmail from "./update-email.ts";
import updateFromMeeting from "./update-from-meeting.ts";

export const CRM_TASKS = [
  advanceDeal,
  answerBiggestDeal,
  answerCompanyDeals,
  answerContactOwner,
  answerPipeline,
  answerRegionPipeline,
  answerRepOpenDeals,
  answerStaleCount,
  answerTopRep,
  answerWonCount,
  assignOwnerlessDeals,
  assignUnowned,
  closeOldProposals,
  completeOverdueTodos,
  createContact,
  createDeal,
  dedupeAndAssign,
  fillMissingEmails,
  fixMissingAmounts,
  followUpStale,
  linkContactsToCompanies,
  logCall,
  markLost,
  mergeDuplicates,
  moveWon,
  noteAndFollowUp,
  noteOnCompany,
  reassignLeavingRep,
  scheduleReviews,
  updateEmail,
  updateFromMeeting,
];
