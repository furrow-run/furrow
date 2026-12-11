// Linked copies: one attempt can get copies of several worlds for the same fake company (Ledgerly + CRM +
// helpdesk + inbox, all from their "linked" seeds). They're made, reset, read and deleted together, and when
// one app "sends" an email (a Ledgerly reminder, a helpdesk reply), it lands in the inbox copy's Sent folder.
import { worldClient, type WorldAddress } from "../../sdk/src/client.ts";
import type { Setup } from "../../sdk/src/world.ts";

export type LinkedCopy = { world: string; addr: WorldAddress; copyId: string; loginUrl: string };

export class LinkedCopies {
  copies: LinkedCopy[] = [];

  static async make(worlds: Record<string, WorldAddress>, names: string[], seed: string, seedNumber: number, setup: (Setup[number] & { world: string })[] = []): Promise<LinkedCopies> {
    const set = new LinkedCopies();
    try {
      for (const w of names) {
        const addr = worlds[w];
        if (!addr) throw new Error(`World ${w} isn't available on this computer.`);
        const made = await worldClient(addr).makeCopy(seed, seedNumber, setup.filter((s) => s.world === w).map(({ action, input }) => ({ action, input })));
        set.copies.push({ world: w, addr, copyId: made.copyId, loginUrl: made.loginUrl });
      }
    } catch (e) {
      await set.delete();
      throw e;
    }
    return set;
  }

  get(world: string): LinkedCopy | undefined {
    return this.copies.find((c) => c.world === world);
  }

  // { world: data } for the start and now.
  async state(): Promise<{ start: Record<string, unknown>; data: Record<string, unknown> }> {
    const start: Record<string, unknown> = {};
    const data: Record<string, unknown> = {};
    for (const c of this.copies) {
      const s = await worldClient(c.addr).state(c.copyId);
      start[c.world] = s.start;
      data[c.world] = s.data;
    }
    return { start, data };
  }

  async reset() {
    for (const c of this.copies) await worldClient(c.addr).reset(c.copyId);
  }

  async delete() {
    for (const c of this.copies) await worldClient(c.addr).deleteCopy(c.copyId).catch(() => {});
  }

  // Runs `world_action` on the right copy, then passes on any email it sent to the inbox copy.
  async act(tool: string, input: Record<string, unknown>): Promise<{ result: unknown } | { error: string } | null> {
    const c = this.copies.find((x) => tool.startsWith(`${x.world}_`));
    if (!c) return null;
    const name = tool.slice(c.world.length + 1);
    const res = await worldClient(c.addr).act(c.copyId, name, input);
    if ("result" in res) await this.deliver(c.world, name, input, res.result as Record<string, any>);
    return res;
  }

  private async deliver(world: string, action: string, input: Record<string, any>, result: Record<string, any>) {
    const inbox = this.get("inbox");
    if (!inbox || world === "inbox") return;
    let mail: { to: string[]; subject: string; body: string } | null = null;
    if (world === "ledgerly" && action === "send_reminder") mail = { to: [result.to], subject: `Payment reminder: ${result.invoice}`, body: input.message || `A reminder that ${result.invoice} is past due.` };
    if (world === "helpdesk" && (action === "reply_ticket" || action === "apply_macro")) {
      mail = { to: [result.customer_email], subject: `Re: ${result.subject} [${result.number}]`, body: input.body ?? "(saved reply)" };
    }
    if (mail) await worldClient(inbox.addr).act(inbox.copyId, "_deliver", mail);
  }
}
