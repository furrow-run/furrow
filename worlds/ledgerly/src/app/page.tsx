import Link from "next/link";
import { currentCopy } from "@/lib/session";
import { invoiceSummary } from "@/world/actions";
import { Notice, Shell, Status, usd } from "@/components/ui";

export const dynamic = "force-dynamic";

const STATUSES = ["all", "unpaid", "overdue", "open", "paid", "draft", "void"];

// Invoices: newest first, filter by status, search by number or customer.
export default async function Home({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const copy = await currentCopy();
  if (!copy) {
    return (
      <main className="mx-auto max-w-[640px] px-6 py-20">
        <h1 className="text-[32px]">Ledgerly</h1>
        <p className="mt-3 text-ss-body">Open Ledgerly through a Furrow login link to see a practice copy.</p>
      </main>
    );
  }
  const q = await searchParams;
  const l = copy.data;
  const status = q.status && STATUSES.includes(q.status) ? q.status : "all";
  const search = (q.q ?? "").trim().toLowerCase();
  const rows = [...l.invoices]
    .reverse()
    .map((i) => invoiceSummary(l, i))
    .filter((s) => status === "all" || s.status === status || (status === "unpaid" && (s.status === "open" || s.status === "overdue")))
    .filter((s) => !search || s.number.toLowerCase().includes(search) || s.customer_name.toLowerCase().includes(search));
  return (
    <Shell company={l.company.name} today={l.company.today}>
      <Notice error={q.error} done={q.done} />
      <div className="flex flex-wrap items-end justify-between gap-4">
        <h1 className="text-[30px]">Invoices</h1>
        <form className="flex flex-wrap items-end gap-3" role="search">
          <label className="block">
            <span className="mb-1 block font-mono text-[11px] uppercase text-ss-muted">Status</span>
            <select name="status" defaultValue={status} className="ss-field" aria-label="Status">
              {STATUSES.map((s) => (
                <option key={s}>{s}</option>
              ))}
            </select>
          </label>
          <label className="block">
            <span className="mb-1 block font-mono text-[11px] uppercase text-ss-muted">Search</span>
            <input name="q" defaultValue={q.q ?? ""} className="ss-field" placeholder="INV-1012 or customer" aria-label="Search invoices" />
          </label>
          <button type="submit" className="px-btn px-btn-plain h-10 px-4 text-[13px]">
            Filter
          </button>
        </form>
      </div>
      <p className="mt-2 font-mono text-[12px] text-ss-muted">{rows.length} invoices</p>
      <table className="mt-4 w-full text-left text-[14px]">
        <thead className="font-mono text-[11px] uppercase text-ss-muted">
          <tr>
            <th className="py-2">Invoice</th>
            <th>Customer</th>
            <th>Due</th>
            <th>Days overdue</th>
            <th>Status</th>
            <th className="text-right">Balance</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((s) => (
            <tr key={s.id} className="border-t border-ss-line">
              <td className="py-2">
                <Link href={`/invoices/${s.id}`} className="underline underline-offset-4 hover:text-ss-accent">
                  {s.number}
                </Link>
              </td>
              <td>{s.customer_name}</td>
              <td>{s.due_at}</td>
              <td>{s.days_overdue || ""}</td>
              <td>
                <Status s={s.status} />
              </td>
              <td className="text-right">{usd(s.balance)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </Shell>
  );
}
