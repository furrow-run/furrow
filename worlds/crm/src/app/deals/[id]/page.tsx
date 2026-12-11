import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { currentCopy } from "@/lib/session";
import { dealView } from "@/world/actions";
import { STAGES } from "@/world";
import { addNote, assignDeal, completeActivity, logActivity, moveDeal, updateDeal } from "@/lib/actions";
import { Button, Card, Input, Notice, Shell, Status, usd } from "@/components/ui";

export const dynamic = "force-dynamic";

export default async function DealPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<Record<string, string | undefined>> }) {
  const copy = await currentCopy();
  if (!copy) redirect("/");
  const { id } = await params;
  const q = await searchParams;
  const c = copy.data;
  const deal = c.deals.find((d) => d.id === id);
  if (!deal) notFound();
  const d = dealView(c, deal);
  const open = !["won", "lost"].includes(d.stage);
  const acts = c.activities.filter((a) => a.dealId === id).sort((a, b) => (a.at < b.at ? 1 : -1));
  const notes = c.notes.filter((n) => n.on === "deal" && n.targetId === id);
  const back = `/deals/${id}`;
  return (
    <Shell company={c.org.name} today={c.org.today}>
      <Notice error={q.error} done={q.done} />
      <div className="flex flex-wrap items-center gap-4">
        <h1 className="text-[28px]">{d.name}</h1>
        <Status s={d.stage} />
      </div>
      <p className="mt-1 text-[15px]">
        <Link href={`/companies/${d.company_id}`} className="underline underline-offset-4">
          {d.company}
        </Link>
        {d.contact_id && (
          <>
            {" · "}
            <Link href={`/contacts/${d.contact_id}`} className="underline underline-offset-4">
              {c.contacts.find((x) => x.id === d.contact_id)?.name}
            </Link>
          </>
        )}{" "}
        · {usd(d.amount)} · close {d.close_date} · owner {d.owner || "nobody"}
        {d.closed_reason ? ` · ${d.closed_reason}` : ""}
      </p>
      <div className="mt-6 grid items-start gap-6 lg:grid-cols-[1fr_360px]">
        <div className="space-y-6">
          <Card title={`Activities · ${acts.length}`}>
            <ul className="mb-4 space-y-1 text-[14px]">
              {acts.map((a) => (
                <li key={a.id} className="flex items-center justify-between gap-3">
                  <span>
                    {a.at} · {a.kind} · {a.subject} {a.done ? "" : <span className="font-mono text-[11px] uppercase text-ss-warn">to do</span>}
                  </span>
                  {!a.done && (
                    <form action={completeActivity.bind(null, a.id, back)}>
                      <button type="submit" className="text-[13px] underline underline-offset-4" aria-label={`Mark "${a.subject}" done`}>
                        Mark done
                      </button>
                    </form>
                  )}
                </li>
              ))}
            </ul>
            <form action={logActivity.bind(null, id, null, back)} className="grid gap-2 sm:grid-cols-2" aria-label="Log an activity">
              <label className="block">
                <span className="mb-1 block font-mono text-[11px] uppercase text-ss-muted">Kind</span>
                <select name="kind" className="ss-field" aria-label="Kind">
                  <option value="call">call</option>
                  <option value="email">email</option>
                  <option value="meeting">meeting</option>
                  <option value="task">task (to-do)</option>
                </select>
              </label>
              <Input label="Subject" name="subject" required />
              <Input label="Date" name="date" type="date" defaultValue={c.org.today} />
              <label className="flex items-center gap-2 pt-5 text-[14px]">
                <input type="checkbox" name="done" defaultChecked aria-label="Done already" /> Done already
              </label>
              <Button tone="plain">Log activity</Button>
            </form>
          </Card>
          <Card title={`Notes · ${notes.length}`}>
            <ul className="mb-3 space-y-1 text-[14px]">
              {notes.map((n) => (
                <li key={n.id}>
                  {n.at}: {n.text}
                </li>
              ))}
            </ul>
            <form action={addNote.bind(null, "deal", id, back)} className="space-y-2" aria-label="Add a note">
              <Input label="Note" name="text" required />
              <Button tone="plain">Add note</Button>
            </form>
          </Card>
        </div>
        <div className="space-y-6">
          {open && (
            <Card title="Stage">
              <form action={moveDeal.bind(null, id)} className="space-y-3" aria-label="Move deal">
                <label className="block">
                  <span className="mb-1 block font-mono text-[11px] uppercase text-ss-muted">New stage</span>
                  <select name="stage" className="ss-field" defaultValue={d.stage} aria-label="New stage">
                    {STAGES.map((s) => (
                      <option key={s}>{s}</option>
                    ))}
                  </select>
                </label>
                <Input label="Reason (for won or lost)" name="reason" />
                <Button>Move deal</Button>
              </form>
            </Card>
          )}
          <Card title="Owner">
            <form action={assignDeal.bind(null, id)} className="space-y-3" aria-label="Assign deal">
              <label className="block">
                <span className="mb-1 block font-mono text-[11px] uppercase text-ss-muted">Rep</span>
                <select name="owner_id" className="ss-field" defaultValue={d.owner_id ?? ""} aria-label="Rep">
                  <option value="" disabled>
                    Pick a rep
                  </option>
                  {c.owners.map((o) => (
                    <option key={o.id} value={o.id}>
                      {o.name} ({o.region})
                    </option>
                  ))}
                </select>
              </label>
              <Button tone="plain">Assign</Button>
            </form>
          </Card>
          <Card title="Details">
            <form action={updateDeal.bind(null, id)} className="space-y-3" aria-label="Edit deal">
              <Input label="Name" name="name" defaultValue={d.name} />
              <Input label="Amount" name="amount" defaultValue={String(d.amount)} />
              <Input label="Expected close" name="close_date" type="date" defaultValue={d.close_date} />
              <Button tone="plain">Save details</Button>
            </form>
          </Card>
        </div>
      </div>
    </Shell>
  );
}
