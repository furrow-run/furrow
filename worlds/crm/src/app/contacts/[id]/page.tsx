import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { currentCopy } from "@/lib/session";
import { addNote, assignContact, mergeContact, updateContact } from "@/lib/actions";
import { activeContacts } from "@/world";
import { contactView, dealView } from "@/world/actions";
import { Button, Card, Input, Notice, Shell, Status, usd } from "@/components/ui";

export const dynamic = "force-dynamic";

export default async function ContactPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<Record<string, string | undefined>> }) {
  const copy = await currentCopy();
  if (!copy) redirect("/");
  const { id } = await params;
  const q = await searchParams;
  const c = copy.data;
  const raw = c.contacts.find((x) => x.id === id);
  if (!raw) notFound();
  if (raw.mergedInto) redirect(`/contacts/${raw.mergedInto}`);
  const x = contactView(c, raw);
  const deals = c.deals.filter((d) => d.contactId === id).map((d) => dealView(c, d));
  const notes = c.notes.filter((n) => n.on === "contact" && n.targetId === id);
  const back = `/contacts/${id}`;
  return (
    <Shell company={c.org.name} today={c.org.today}>
      <Notice error={q.error} done={q.done} />
      <h1 className="text-[28px]">{x.name}</h1>
      <p className="mt-1 text-[15px] text-ss-body">
        {x.title || "no title"} · {x.company || "no company"} · {x.email || "no email"} · owner {x.owner || "nobody"} · {x.region}
      </p>
      <div className="mt-6 grid items-start gap-6 lg:grid-cols-[1fr_360px]">
        <div className="space-y-6">
          <Card title={`Deals · ${deals.length}`}>
            <ul className="space-y-1 text-[14px]">
              {deals.map((d) => (
                <li key={d.id} className="flex items-center justify-between gap-3">
                  <Link href={`/deals/${d.id}`} className="underline underline-offset-4">
                    {d.name}
                  </Link>
                  <span className="flex items-center gap-2">
                    {usd(d.amount)} <Status s={d.stage} />
                  </span>
                </li>
              ))}
            </ul>
          </Card>
          <Card title={`Notes · ${notes.length}`}>
            <ul className="mb-3 space-y-1 text-[14px]">
              {notes.map((n) => (
                <li key={n.id}>
                  {n.at}: {n.text}
                </li>
              ))}
            </ul>
            <form action={addNote.bind(null, "contact", id, back)} className="space-y-2" aria-label="Add a note">
              <Input label="Note" name="text" required />
              <Button tone="plain">Add note</Button>
            </form>
          </Card>
        </div>
        <div className="space-y-6">
          <Card title="Details">
            <form action={updateContact.bind(null, id)} className="space-y-3" aria-label="Edit contact">
              <Input label="Name" name="name" defaultValue={x.name} required />
              <Input label="Email" name="email" defaultValue={x.email} />
              <Input label="Phone" name="phone" defaultValue={x.phone} />
              <Input label="Title" name="title" defaultValue={x.title} />
              <label className="block">
                <span className="mb-1 block font-mono text-[11px] uppercase text-ss-muted">Company</span>
                <select name="company_id" className="ss-field" aria-label="Company" defaultValue={x.company_id ?? ""}>
                  <option value="">None</option>
                  {c.companies.map((k) => (
                    <option key={k.id} value={k.id}>
                      {k.name}
                    </option>
                  ))}
                </select>
              </label>
              <Button tone="plain">Save details</Button>
            </form>
          </Card>
          <Card title="Owner">
            <form action={assignContact.bind(null, id)} className="space-y-3" aria-label="Assign contact">
              <label className="block">
                <span className="mb-1 block font-mono text-[11px] uppercase text-ss-muted">Rep</span>
                <select name="owner_id" className="ss-field" defaultValue={x.owner_id ?? ""} aria-label="Rep">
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
          <Card title="Merge a duplicate into this contact">
            <form action={mergeContact.bind(null, id)} className="space-y-3" aria-label="Merge contacts">
              <label className="block">
                <span className="mb-1 block font-mono text-[11px] uppercase text-ss-muted">Duplicate to merge in</span>
                <select name="merge_id" className="ss-field" defaultValue="" aria-label="Duplicate to merge in" required>
                  <option value="" disabled>
                    Pick the duplicate
                  </option>
                  {activeContacts(c)
                    .filter((k) => k.id !== id)
                    .map((k) => (
                      <option key={k.id} value={k.id}>
                        {k.name} {k.email ? `(${k.email})` : ""}
                      </option>
                    ))}
                </select>
              </label>
              <Button tone="plain">Merge</Button>
            </form>
          </Card>
        </div>
      </div>
    </Shell>
  );
}
