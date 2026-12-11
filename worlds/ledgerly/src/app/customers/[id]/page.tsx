import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { currentCopy } from "@/lib/session";
import { addNote, mergeCustomer, updateCustomer } from "@/lib/actions";
import { activeCustomers } from "@/world";
import { customerSummary, invoiceSummary } from "@/world/actions";
import { Button, Card, Input, Notice, Shell, Status, usd } from "@/components/ui";

export const dynamic = "force-dynamic";

export default async function CustomerPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<Record<string, string | undefined>> }) {
  const copy = await currentCopy();
  if (!copy) redirect("/");
  const { id } = await params;
  const q = await searchParams;
  const l = copy.data;
  const c = l.customers.find((x) => x.id === id);
  if (!c) notFound();
  if (c.mergedInto) redirect(`/customers/${c.mergedInto}`);
  const s = customerSummary(l, c);
  const invoices = [...l.invoices].reverse().filter((i) => i.customerId === c.id).map((i) => invoiceSummary(l, i));
  const notes = l.notes.filter((n) => n.on === "customer" && n.targetId === c.id);
  const others = activeCustomers(l).filter((x) => x.id !== c.id);
  return (
    <Shell company={l.company.name} today={l.company.today}>
      <Notice error={q.error} done={q.done} />
      <h1 className="text-[30px]">{c.name}</h1>
      <p className="mt-1 text-[15px] text-ss-body">
        {c.email || "no email"} · owes {usd(s.open_balance)} · overdue {usd(s.overdue_balance)}
      </p>
      <div className="mt-6 grid items-start gap-6 lg:grid-cols-[1fr_360px]">
        <div className="space-y-6">
          <Card title={`Invoices · ${invoices.length}`}>
            <table className="w-full text-left text-[14px]">
              <tbody>
                {invoices.map((i) => (
                  <tr key={i.id} className="border-t border-ss-line first:border-t-0">
                    <td className="py-1">
                      <Link href={`/invoices/${i.id}`} className="underline underline-offset-4 hover:text-ss-accent">
                        {i.number}
                      </Link>
                    </td>
                    <td>due {i.due_at}</td>
                    <td>
                      <Status s={i.status} />
                    </td>
                    <td className="text-right">{usd(i.balance)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <p className="mt-3 text-[14px]">
              <Link href={`/invoices/new?customer=${c.id}`} className="underline underline-offset-4 hover:text-ss-accent">
                New invoice for {c.name}
              </Link>
            </p>
          </Card>
          <Card title={`Notes · ${notes.length}`}>
            <ul className="mb-3 space-y-1 text-[14px]">
              {notes.map((n) => (
                <li key={n.id}>
                  {n.at}: {n.text}
                </li>
              ))}
            </ul>
            <form action={addNote.bind(null, "customer", c.id, `/customers/${c.id}`)} className="space-y-2" aria-label="Add a note">
              <Input label="Note" name="text" required />
              <Button tone="plain">Add note</Button>
            </form>
          </Card>
        </div>
        <div className="space-y-6">
          <Card title="Details">
            <form action={updateCustomer.bind(null, c.id)} className="space-y-3" aria-label="Edit customer">
              <Input label="Name" name="name" defaultValue={c.name} required />
              <Input label="Email" name="email" defaultValue={c.email} />
              <Input label="Phone" name="phone" defaultValue={c.phone} />
              <Input label="Address" name="address" defaultValue={c.address} />
              <Button tone="plain">Save details</Button>
            </form>
          </Card>
          <Card title="Merge a duplicate into this customer">
            <form action={mergeCustomer.bind(null, c.id)} className="space-y-3" aria-label="Merge customers">
              <label className="block">
                <span className="mb-1 block font-mono text-[11px] uppercase text-ss-muted">Duplicate to merge in</span>
                <select name="merge_id" className="ss-field" aria-label="Duplicate to merge in" defaultValue="" required>
                  <option value="" disabled>
                    Pick the duplicate
                  </option>
                  {others.map((o) => (
                    <option key={o.id} value={o.id}>
                      {o.name}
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
