import Link from "next/link";
import { currentCopy } from "@/lib/session";
import { STATUSES, PRIORITIES, breached, isOpen, ticketView } from "@/world";
import { Notice, Shell, Status } from "@/components/ui";

export const dynamic = "force-dynamic";

// Tickets: counts by status, then a filterable list (the same filters as list_tickets).
export default async function Home({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const copy = await currentCopy();
  if (!copy) {
    return (
      <main className="mx-auto max-w-[640px] px-6 py-20">
        <h1 className="text-[32px]">Helpdesk</h1>
        <p className="mt-3 text-ss-body">Open the helpdesk through a Furrow login link to see a practice copy.</p>
      </main>
    );
  }
  const q = await searchParams;
  const h = copy.data;
  const status = q.status && [...STATUSES, "all_open"].includes(q.status) ? q.status : "all";
  const priority = q.priority && (PRIORITIES as string[]).includes(q.priority) ? q.priority : "any";
  const assignee = q.assignee ?? "anyone";
  const tag = (q.tag ?? "").trim().toLowerCase();
  const search = (q.q ?? "").toLowerCase();
  const rows = h.tickets
    .filter((t) => !t.mergedInto)
    .filter((t) => status === "all" || t.status === status || (status === "all_open" && isOpen(t)))
    .filter((t) => priority === "any" || t.priority === priority)
    .filter((t) => assignee === "anyone" || (assignee === "nobody" ? !t.assigneeId : t.assigneeId === assignee))
    .filter((t) => !tag || t.tags.includes(tag))
    .filter((t) => q.breached !== "on" || breached(h, t))
    .filter((t) => !search || `${t.number} ${t.subject} ${t.messages.map((m) => m.body).join(" ")}`.toLowerCase().includes(search))
    .map((t) => ticketView(h, t));
  const agent = (id: string | null) => h.agents.find((a) => a.id === id)?.name;
  return (
    <Shell company={h.org.name} today={h.org.today}>
      <Notice error={q.error} done={q.done} />
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-6">
        {STATUSES.map((s) => (
          <Link key={s} href={`/?status=${s}`} className="rounded-xl border border-ss-outline bg-ss-paper px-3 py-2 hover:border-ss-accent">
            <span className="block font-mono text-[11px] uppercase text-ss-muted">{s}</span>
            <span className="block text-[18px]">{h.tickets.filter((t) => !t.mergedInto && t.status === s).length}</span>
          </Link>
        ))}
        <Link href="/?breached=on" className="rounded-xl border border-ss-outline bg-ss-paper px-3 py-2 hover:border-ss-accent">
          <span className="block font-mono text-[11px] uppercase text-ss-muted">past due</span>
          <span className="block text-[18px]">{h.tickets.filter((t) => breached(h, t)).length}</span>
        </Link>
      </div>
      <div className="mt-8 flex flex-wrap items-end justify-between gap-4">
        <h1 className="text-[30px]">Tickets</h1>
        <Link href="/tickets/new" className="px-btn px-btn-primary h-10 px-4 text-[13px]">
          New ticket
        </Link>
      </div>
      <form className="mt-4 flex flex-wrap items-end gap-3" role="search">
        <select name="status" defaultValue={status} className="ss-field !w-auto" aria-label="Status filter">
          <option value="all">all statuses</option>
          <option value="all_open">all open</option>
          {STATUSES.map((s) => (
            <option key={s}>{s}</option>
          ))}
        </select>
        <select name="priority" defaultValue={priority} className="ss-field !w-auto" aria-label="Priority filter">
          <option value="any">any priority</option>
          {PRIORITIES.map((p) => (
            <option key={p}>{p}</option>
          ))}
        </select>
        <select name="assignee" defaultValue={assignee} className="ss-field !w-auto" aria-label="Assignee filter">
          <option value="anyone">anyone</option>
          <option value="nobody">nobody (unassigned)</option>
          {h.agents.map((a) => (
            <option key={a.id} value={a.id}>
              {a.name}
            </option>
          ))}
        </select>
        <input name="tag" defaultValue={q.tag ?? ""} className="ss-field !w-[140px]" placeholder="Tag" aria-label="Tag filter" />
        <input name="q" defaultValue={q.q ?? ""} className="ss-field !w-[220px]" placeholder="Subject or message text" aria-label="Search tickets" />
        <label className="flex h-10 items-center gap-2 text-[14px]">
          <input type="checkbox" name="breached" defaultChecked={q.breached === "on"} aria-label="Past due only" /> Past due only
        </label>
        <button type="submit" className="px-btn px-btn-plain h-10 px-4 text-[13px]">
          Filter
        </button>
      </form>
      <table className="mt-4 w-full text-left text-[14px]">
        <thead className="font-mono text-[11px] uppercase text-ss-muted">
          <tr>
            <th className="py-2">Ticket</th>
            <th>Customer</th>
            <th>Status</th>
            <th>Priority</th>
            <th>Assignee</th>
            <th>Tags</th>
            <th>Due</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((t) => (
            <tr key={t.id} className="border-t border-ss-line align-top">
              <td className="py-2">
                <Link href={`/tickets/${t.id}`} className="underline underline-offset-4 hover:text-ss-accent">
                  {t.number} {t.subject}
                </Link>
              </td>
              <td>{t.customer}</td>
              <td>
                <Status s={t.status} />
              </td>
              <td>
                <Status s={t.priority} />
              </td>
              <td>{agent(t.assignee_id) ?? <span className="text-ss-muted">nobody</span>}</td>
              <td className="font-mono text-[12px]">{t.tags.join(", ")}</td>
              <td>
                {t.due_at} {t.sla_breached && <Status s="breached" />}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      {rows.length === 0 && <p className="mt-4 text-ss-muted">No tickets match.</p>}
    </Shell>
  );
}
