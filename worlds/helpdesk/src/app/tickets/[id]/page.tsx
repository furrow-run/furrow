import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { currentCopy } from "@/lib/session";
import { PRIORITIES, STATUSES, ticketView } from "@/world";
import { addInternalNote, applyMacro, assignTicket, mergeInto, replyTicket, setPriority, setStatus, tagTicket } from "@/lib/actions";
import { Button, Card, Input, Notice, Select, Shell, Status, TextArea } from "@/components/ui";

export const dynamic = "force-dynamic";

// One ticket: the conversation (internal notes marked), reply and note forms, and everything an agent can change.
export default async function TicketPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<Record<string, string | undefined>> }) {
  const copy = await currentCopy();
  if (!copy) redirect("/");
  const { id } = await params;
  const q = await searchParams;
  const h = copy.data;
  const ticket = h.tickets.find((t) => t.id === id);
  if (!ticket) notFound();
  const t = ticketView(h, ticket);
  const who = (authorId: string | null, from: string) => (from === "customer" ? t.customer : (h.agents.find((a) => a.id === authorId)?.name ?? "Support"));
  const others = h.tickets.filter((x) => x.id !== id && !x.mergedInto);
  return (
    <Shell company={h.org.name} today={h.org.today}>
      <Notice error={q.error} done={q.done} />
      <div className="flex flex-wrap items-center gap-3">
        <h1 className="text-[28px]">
          {t.number} {t.subject}
        </h1>
        <Status s={t.status} />
        <Status s={t.priority} />
        {t.sla_breached && <Status s="breached" />}
      </div>
      <p className="mt-1 text-[15px]">
        <Link href={`/customers?q=${encodeURIComponent(t.customer_email)}`} className="underline underline-offset-4">
          {t.customer}
        </Link>{" "}
        ({t.customer_email}, {t.plan} plan) · opened {t.created_at} · due {t.due_at} · tags {t.tags.join(", ") || "none"}
        {t.merged_into ? ` · merged into ${h.tickets.find((x) => x.id === t.merged_into)?.number}` : ""}
      </p>
      <div className="mt-6 grid items-start gap-6 lg:grid-cols-[1fr_360px]">
        <div className="space-y-6">
          <Card title={`Conversation · ${ticket.messages.length}`}>
            <ol className="space-y-3">
              {ticket.messages.map((m) => (
                <li key={m.id} className={`rounded-xl border px-4 py-3 ${m.internal ? "border-ss-warn bg-ss-warn-bg" : "border-ss-line"}`}>
                  <p className="font-mono text-[11px] uppercase text-ss-muted">
                    {who(m.authorId, m.from)} · {m.at}
                    {m.internal ? " · internal note" : ""}
                  </p>
                  <p className="mt-1 whitespace-pre-wrap text-[14px]">{m.body}</p>
                </li>
              ))}
            </ol>
          </Card>
          {!ticket.mergedInto && (
            <Card title="Reply to the customer">
              <form action={replyTicket.bind(null, id)} className="space-y-3" aria-label="Reply">
                <TextArea label="Reply" name="body" required />
                <Select label="Status after reply" name="status" defaultValue="pending" options={STATUSES} />
                <Button>Send reply</Button>
              </form>
            </Card>
          )}
          <Card title="Internal note">
            <form action={addInternalNote.bind(null, id)} className="space-y-3" aria-label="Internal note">
              <TextArea label="Internal note" name="body" required />
              <Button tone="plain">Add internal note</Button>
            </form>
          </Card>
        </div>
        <div className="space-y-6">
          <Card title="Macro">
            <form action={applyMacro.bind(null, id)} className="space-y-3" aria-label="Apply macro">
              <Select label="Macro" name="macro_id" options={h.macros.map((m) => [m.id, m.name] as [string, string])} />
              <Button tone="plain">Apply macro</Button>
            </form>
          </Card>
          <Card title="Status">
            <form action={setStatus.bind(null, id)} className="space-y-3" aria-label="Change status">
              <Select label="New status" name="status" defaultValue={t.status} options={STATUSES} />
              <Button tone="plain">Change status</Button>
            </form>
          </Card>
          <Card title="Priority">
            <form action={setPriority.bind(null, id)} className="space-y-3" aria-label="Change priority">
              <Select label="Priority" name="priority" defaultValue={t.priority} options={PRIORITIES} />
              <Button tone="plain">Change priority</Button>
            </form>
          </Card>
          <Card title="Assignee">
            <form action={assignTicket.bind(null, id)} className="space-y-3" aria-label="Assign ticket">
              <Select
                label="Agent"
                name="agent_id"
                defaultValue={t.assignee_id ?? ""}
                options={[["", "Pick an agent"], ...h.agents.map((a) => [a.id, `${a.name} (${a.team})`] as [string, string])]}
                required
              />
              <Button tone="plain">Assign</Button>
            </form>
          </Card>
          <Card title="Tags">
            <form action={tagTicket.bind(null, id)} className="space-y-3" aria-label="Change tags">
              <Input label="Add tags (comma separated)" name="add" />
              <Input label="Remove tags (comma separated)" name="remove" />
              <Button tone="plain">Save tags</Button>
            </form>
          </Card>
          {!ticket.mergedInto && (
            <Card title="Merge a duplicate">
              <form action={mergeInto.bind(null, id)} className="space-y-3" aria-label="Merge a duplicate">
                <Select
                  label="Duplicate to merge into this one"
                  name="merge_id"
                  options={[["", "Pick a ticket"], ...others.map((x) => [x.id, `${x.number} ${x.subject}`] as [string, string])]}
                  required
                />
                <Button tone="danger">Merge</Button>
              </form>
            </Card>
          )}
        </div>
      </div>
    </Shell>
  );
}
