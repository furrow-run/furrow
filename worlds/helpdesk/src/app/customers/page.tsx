import Link from "next/link";
import { redirect } from "next/navigation";
import { currentCopy } from "@/lib/session";
import { isOpen } from "@/world";
import { Notice, Shell, Status } from "@/components/ui";

export const dynamic = "force-dynamic";

// Customers, with search; each shows its tickets.
export default async function Customers({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const copy = await currentCopy();
  if (!copy) redirect("/");
  const q = await searchParams;
  const h = copy.data;
  const search = (q.q ?? "").toLowerCase();
  const rows = h.customers.filter((c) => !search || `${c.name} ${c.email} ${c.company}`.toLowerCase().includes(search));
  return (
    <Shell company={h.org.name} today={h.org.today}>
      <Notice error={q.error} done={q.done} />
      <div className="flex flex-wrap items-end justify-between gap-4">
        <h1 className="text-[30px]">Customers</h1>
        <form className="flex items-end gap-3" role="search">
          <input name="q" defaultValue={q.q ?? ""} className="ss-field !w-[260px]" placeholder="Name, email or company" aria-label="Search customers" />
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
            <th>Company</th>
            <th>Plan</th>
            <th>Tickets</th>
            <th />
          </tr>
        </thead>
        <tbody>
          {rows.map((c) => {
            const ts = h.tickets.filter((t) => t.customerId === c.id && !t.mergedInto);
            return (
              <tr key={c.id} className="border-t border-ss-line align-top">
                <td className="py-2">{c.name}</td>
                <td>{c.email}</td>
                <td>{c.company}</td>
                <td>
                  <Status s={c.plan} />
                </td>
                <td>
                  <ul className="space-y-0.5">
                    {ts.map((t) => (
                      <li key={t.id}>
                        <Link href={`/tickets/${t.id}`} className="underline underline-offset-4 hover:text-ss-accent">
                          {t.number}
                        </Link>{" "}
                        <span className={isOpen(t) ? "" : "text-ss-muted"}>{t.status}</span>
                      </li>
                    ))}
                  </ul>
                </td>
                <td>
                  <Link href={`/tickets/new?customer=${c.id}`} className="text-[13px] underline underline-offset-4" aria-label={`New ticket for ${c.name}`}>
                    New ticket
                  </Link>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </Shell>
  );
}
