import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { currentCopy } from "@/lib/session";
import { invoiceDetail } from "@/world/actions";
import { addNote, recordPayment, sendInvoice, sendReminder, updateInvoice, voidInvoice } from "@/lib/actions";
import { Button, Card, Input, Notice, Shell, Status, usd } from "@/components/ui";

export const dynamic = "force-dynamic";

// One invoice, with a form for everything you can do to it.
export default async function InvoicePage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<Record<string, string | undefined>> }) {
  const copy = await currentCopy();
  if (!copy) redirect("/");
  const { id } = await params;
  const q = await searchParams;
  const l = copy.data;
  const inv = l.invoices.find((i) => i.id === id);
  if (!inv) notFound();
  const d = invoiceDetail(l, inv);
  const open = d.status === "open" || d.status === "overdue";
  const editable = d.status !== "void" && d.status !== "paid";
  const rows = [...d.lines, { description: "", quantity: 1, unit_price: 0 }];
  return (
    <Shell company={l.company.name} today={l.company.today}>
      <Notice error={q.error} done={q.done} />
      <div className="flex flex-wrap items-center gap-4">
        <h1 className="text-[30px]">{d.number}</h1>
        <Status s={d.status} />
      </div>
      <p className="mt-1 text-[15px]">
        <Link href={`/customers/${d.customer_id}`} className="underline underline-offset-4 hover:text-ss-accent">
          {d.customer_name}
        </Link>{" "}
        · issued {d.issued_at} · due {d.due_at}
        {d.days_overdue ? ` · ${d.days_overdue} days overdue` : ""}
      </p>

      <div className="mt-6 grid items-start gap-6 lg:grid-cols-[1fr_360px]">
        <div className="space-y-6">
          <Card title="Lines">
            <table className="w-full text-left text-[14px]">
              <thead className="font-mono text-[11px] uppercase text-ss-muted">
                <tr>
                  <th className="py-1">Item</th>
                  <th>Qty</th>
                  <th>Unit price</th>
                  <th className="text-right">Amount</th>
                </tr>
              </thead>
              <tbody>
                {d.lines.map((x, i) => (
                  <tr key={i} className="border-t border-ss-line">
                    <td className="py-1">{x.description}</td>
                    <td>{x.quantity}</td>
                    <td>{usd(x.unit_price)}</td>
                    <td className="text-right">{usd(x.amount)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <dl className="mt-3 space-y-1 text-right text-[14px]">
              <div>Subtotal {usd(d.subtotal)}</div>
              <div>
                Tax ({d.tax_rate}%) {usd(d.tax)}
              </div>
              <div className="font-semibold">Total {usd(d.total)}</div>
              <div>Paid {usd(d.paid)}</div>
              <div className="font-semibold">Balance {usd(d.balance)}</div>
            </dl>
            {d.memo && <p className="mt-3 text-[14px] text-ss-body">Memo: {d.memo}</p>}
            {d.void_reason && <p className="mt-3 text-[14px] text-ss-body">Voided: {d.void_reason}</p>}
          </Card>

          {editable && (
            <Card title="Edit invoice">
              <form action={updateInvoice.bind(null, inv.id)} className="space-y-3" aria-label="Edit invoice">
                {rows.map((x, i) => (
                  <div key={i} className="grid grid-cols-[1fr_80px_120px] gap-2">
                    <Input label={`Line ${i + 1} item`} name={`line_desc_${i}`} defaultValue={x.description} />
                    <Input label={`Line ${i + 1} quantity`} name={`line_qty_${i}`} type="number" step="any" defaultValue={String(x.quantity)} />
                    <Input label={`Line ${i + 1} unit price`} name={`line_price_${i}`} defaultValue={x.description ? String(x.unit_price) : ""} />
                  </div>
                ))}
                <div className="grid grid-cols-2 gap-2">
                  <Input label="Tax rate (%)" name="tax_rate" defaultValue={String(d.tax_rate)} />
                  <Input label="Due date" name="due_at" type="date" defaultValue={d.due_at} />
                </div>
                <Input label="Memo" name="memo" defaultValue={d.memo} />
                <Button tone="plain">Save changes</Button>
              </form>
            </Card>
          )}

          <Card title={`Payments · ${d.payments.length}`}>
            <ul className="space-y-1 text-[14px]">
              {d.payments.map((p) => (
                <li key={p.id}>
                  {usd(p.amount)} on {p.paid_at} by {p.method} {p.reference && `(${p.reference})`}
                </li>
              ))}
              {d.payments.length === 0 && <li className="text-ss-muted">None.</li>}
            </ul>
          </Card>
          <Card title={`Reminders · ${d.reminders.length}`}>
            <ul className="space-y-1 text-[14px]">
              {d.reminders.map((r) => (
                <li key={r.id}>
                  {r.sent_at} to {r.to}
                </li>
              ))}
              {d.reminders.length === 0 && <li className="text-ss-muted">None.</li>}
            </ul>
          </Card>
          <Card title={`Notes · ${d.notes.length}`}>
            <ul className="mb-3 space-y-1 text-[14px]">
              {d.notes.map((n) => (
                <li key={n.id}>
                  {n.at}: {n.text}
                </li>
              ))}
            </ul>
            <form action={addNote.bind(null, "invoice", inv.id, `/invoices/${inv.id}`)} className="space-y-2" aria-label="Add a note">
              <Input label="Note" name="text" required />
              <Button tone="plain">Add note</Button>
            </form>
          </Card>
        </div>

        <div className="space-y-6">
          {d.status === "draft" && (
            <Card title="Draft">
              <form action={sendInvoice.bind(null, inv.id)} aria-label="Send invoice">
                <Button>Send invoice</Button>
              </form>
            </Card>
          )}
          {open && (
            <Card title="Record a payment">
              <form action={recordPayment.bind(null, inv.id)} className="space-y-3" aria-label="Record a payment">
                <Input label="Amount" name="amount" defaultValue={d.balance.toFixed(2)} required />
                <label className="block">
                  <span className="mb-1 block font-mono text-[11px] uppercase text-ss-muted">Method</span>
                  <select name="method" className="ss-field" aria-label="Method" defaultValue="bank">
                    <option value="bank">bank</option>
                    <option value="card">card</option>
                    <option value="check">check</option>
                    <option value="cash">cash</option>
                  </select>
                </label>
                <Input label="Date received" name="paid_at" type="date" defaultValue={l.company.today} />
                <Input label="Reference" name="reference" />
                <Button>Record payment</Button>
              </form>
            </Card>
          )}
          {open && (
            <Card title="Send a reminder">
              <form action={sendReminder.bind(null, inv.id)} className="space-y-3" aria-label="Send a reminder">
                <Input label="Message (optional)" name="message" />
                <Button tone="plain">Send reminder</Button>
              </form>
            </Card>
          )}
          {d.status !== "void" && d.payments.length === 0 && (
            <Card title="Void">
              <form action={voidInvoice.bind(null, inv.id)} className="space-y-3" aria-label="Void invoice">
                <Input label="Reason" name="reason" required />
                <Button tone="danger">Void invoice</Button>
              </form>
            </Card>
          )}
        </div>
      </div>
    </Shell>
  );
}
