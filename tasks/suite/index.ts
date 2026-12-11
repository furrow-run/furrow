// Every task across apps, one file each.
import answerDebtorTickets from "./answer-debtor-tickets.ts";
import answerTicketBalance from "./answer-ticket-balance.ts";
import answerTicketRep from "./answer-ticket-rep.ts";
import cancelNotesCrm from "./cancel-notes-crm.ts";
import emailToTicket from "./email-to-ticket.ts";
import invoiceQuestion from "./invoice-question.ts";
import invoiceWonDeal from "./invoice-won-deal.ts";
import newAddress from "./new-address.ts";
import nonprofitToSales from "./nonprofit-to-sales.ts";
import owingAndAsking from "./owing-and-asking.ts";
import paidByTransfer from "./paid-by-transfer.ts";
import quoteToCrm from "./quote-to-crm.ts";
import remindAndSent from "./remind-and-sent.ts";

export const SUITE_TASKS = [
  answerDebtorTickets,
  answerTicketBalance,
  answerTicketRep,
  cancelNotesCrm,
  emailToTicket,
  invoiceQuestion,
  invoiceWonDeal,
  newAddress,
  nonprofitToSales,
  owingAndAsking,
  paidByTransfer,
  quoteToCrm,
  remindAndSent,
];
