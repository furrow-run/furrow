// All tasks, by world. The runner and the website both read this.
import type { Task } from "./kit.ts";
import { LEDGERLY_TASKS } from "./ledgerly/index.ts";
import { CRM_TASKS } from "./crm/index.ts";
import { HELPDESK_TASKS } from "./helpdesk/index.ts";
import { INBOX_TASKS } from "./inbox/index.ts";
import { SUITE_TASKS } from "./suite/index.ts";
import { DESKTOP_TASKS } from "./desktop/index.ts";

export const TASKS: Task[] = [...LEDGERLY_TASKS, ...CRM_TASKS, ...HELPDESK_TASKS, ...INBOX_TASKS, ...SUITE_TASKS, ...DESKTOP_TASKS];

export const taskById = (id: string) => TASKS.find((t) => t.id === id) ?? null;

export * from "./kit.ts";
