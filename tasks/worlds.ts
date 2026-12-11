// The world definitions tasks run on, so instructions and graders can be worked out from a task's starting data.
import { makeData, type WorldDef } from "../sdk/src/world.ts";
import { LEDGERLY } from "../worlds/ledgerly/src/world/index.ts";
import { CRM } from "../worlds/crm/src/world/index.ts";
import { HELPDESK } from "../worlds/helpdesk/src/world/index.ts";
import { INBOX } from "../worlds/inbox/src/world/index.ts";
import { DESKTOP, DESKTOP_ACTIONS } from "../worlds/desktop/src/world.ts";

// PC worlds: what the program on screen can do (the rest of their actions are only for task setup).
export const PC_ACTIONS: Record<string, string[]> = { desktop: DESKTOP_ACTIONS };
import type { Task } from "./kit.ts";

export const WORLD_DEFS: Record<string, WorldDef<any>> = { ledgerly: LEDGERLY, crm: CRM, helpdesk: HELPDESK, inbox: INBOX, desktop: DESKTOP };

// The data the agent starts from (seed + setup), exactly as a fresh copy would have it.
export function startData(task: Task): unknown {
  // Across apps: { world: data } from each world's linked seed (setup steps name their world).
  if (task.worlds) {
    return Object.fromEntries(
      task.worlds.map((w) => {
        const setup = ((task.setup ?? []) as { world?: string; action: string; input: Record<string, unknown> }[]).filter((s) => s.world === w).map(({ action, input }) => ({ action, input }));
        const m = makeData(WORLD_DEFS[w], task.seed, task.seedNumber ?? 1, setup);
        if (!m.ok) throw new Error(m.error);
        return [w, m.data];
      }),
    );
  }
  const made = makeData(WORLD_DEFS[task.world], task.seed, task.seedNumber ?? 1, task.setup ?? []);
  if (!made.ok) throw new Error(made.error);
  return made.data;
}

export const instructionsFor = (task: Task) => task.instructions(startData(task));
