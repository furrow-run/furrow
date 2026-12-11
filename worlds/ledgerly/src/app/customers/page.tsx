import Link from "next/link";
import { redirect } from "next/navigation";
import { currentCopy } from "@/lib/session";
import { createCustomer } from "@/lib/actions";
import { activeCustomers } from "@/world";
import { customerSummary } from "@/world/actions";
import { Button, Card, Input, Notice, Shell, usd } from "@/components/ui";

export const dynamic = "force-dynamic";

export default async function CustomersPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const copy = await currentCopy();
  if (!copy) redirect("/");
  const q = await searchParams;
  const l = copy.data;
  const search = (q.q ?? "").trim().toLowerCase();
  const rows = activeCustomers(l)
    .filter((c) => !search || c.name.toLowerCase().includes(search) || c.email.toLowerCase().includes(search))
    .map((c) => customerSummary(l, c));
  return (
    <Shell company={l.company.name} today={l.company.today}>
      <Notice error={q.error} done={q.done} />
      <div className="grid items-start gap-6 lg:grid-cols-[1fr_340px]">
        <div>
          <div className="flex flex-wrap items-end justify-between gap-4">
            <h1 className="text-[30px]">Customers</h1>
            <form className="flex items-end gap-3" role="search">
              <input name="q" defaultValue={q.q ?? ""} className="ss-field" placeholder="Name or email" aria-label="Search customers" />
              <button type="submit" className="px-btn px-btn-plain h-10 px-4 text-[13px]">
                Search
              </button>
            </form>
          </div>
          <table className="mt-4 w-full text-left text-[14px]">
            <thead className="font-mono text-[11px] uppercase text-ss-muted">
              <tr>
                <th className="py-2">Customer</th>
                <th>Email</th>
                <th>Invoices</th>
                <th className="text-right">Owes</th>
                <th className="text-right">Overdue</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((c) => (
                <tr key={c.id} className="border-t border-ss-line">
                  <td className="py-2">
                    <Link href={`/customers/${c.id}`} className="underline underline-offset-4 hover:text-ss-accent">
                      {c.name}
                    </Link>
                  </td>
                  <td>{c.email || <span className="text-ss-muted">none</span>}</td>
                  <td>{c.invoice_count}</td>
                  <td className="text-right">{usd(c.open_balance)}</td>
                  <td className="text-right">{usd(c.overdue_balance)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <Card title="New customer">
          <form action={createCustomer} className="space-y-3" aria-label="New customer">
            <Input label="Name" name="name" required />
            <Input label="Email" name="email" type="email" />
            <Input label="Phone" name="phone" />
            <Input label="Address" name="address" />
            <Button>Add customer</Button>
          </form>
        </Card>
      </div>
    </Shell>
  );
}
