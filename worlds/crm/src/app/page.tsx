import Link from "next/link";
import { currentCopy } from "@/lib/session";
import { dealView } from "@/world/actions";
import { STAGES } from "@/world";
import { Notice, Shell, Status, usd } from "@/components/ui";

export const dynamic = "force-dynamic";

// Deals: the pipeline by stage, then a filterable list.
export default async function Home({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const copy = await currentCopy();
  if (!copy) {
    return (
      <main className="mx-auto max-w-[640px] px-6 py-20">
        <h1 className="text-[32px]">Pipeline CRM</h1>
        <p className="mt-3 text-ss-body">Open the CRM through a Furrow login link to see a practice copy.</p>
      </main>
    );
  }
  const q = await searchParams;
  const c = copy.data;
  const stage = q.stage && [...STAGES, "open"].includes(q.stage) ? q.stage : "all";
  const search = (q.q ?? "").toLowerCase();
  const rows = c.deals
    .map((d) => dealView(c, d))
    .filter((d) => stage === "all" || d.stage === stage || (stage === "open" && !["won", "lost"].includes(d.stage)))
    .filter((d) => !search || d.name.toLowerCase().includes(search) || d.company.toLowerCase().includes(search));
  return (
    <Shell company={c.org.name} today={c.org.today}>
      <Notice error={q.error} done={q.done} />
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-6">
        {STAGES.map((s) => {
          const ds = c.deals.filter((d) => d.stage === s);
          return (
            <Link key={s} href={`/?stage=${s}`} className="rounded-xl border border-ss-outline bg-ss-paper px-3 py-2 hover:border-ss-accent">
              <span className="block font-mono text-[11px] uppercase text-ss-muted">{s}</span>
              <span className="block text-[18px]">{ds.length}</span>
              <span className="block text-[12px] text-ss-body">{usd(ds.reduce((x, d) => x + d.amount, 0) / 100)}</span>
            </Link>
          );
        })}
      </div>
      <div className="mt-8 flex flex-wrap items-end justify-between gap-4">
        <h1 className="text-[30px]">Deals</h1>
        <div className="flex flex-wrap items-end gap-3">
          <form className="flex flex-wrap items-end gap-3" role="search">
            <select name="stage" defaultValue={stage} className="ss-field" aria-label="Stage filter">
              {["all", "open", ...STAGES].map((s) => (
                <option key={s}>{s}</option>
              ))}
            </select>
            <input name="q" defaultValue={q.q ?? ""} className="ss-field" placeholder="Deal or company" aria-label="Search deals" />
            <button type="submit" className="px-btn px-btn-plain h-10 px-4 text-[13px]">
              Filter
            </button>
          </form>
          <Link href="/deals/new" className="px-btn px-btn-primary h-10 px-4 text-[13px]">
            New deal
          </Link>
        </div>
      </div>
      <table className="mt-4 w-full text-left text-[14px]">
        <thead className="font-mono text-[11px] uppercase text-ss-muted">
          <tr>
            <th className="py-2">Deal</th>
            <th>Owner</th>
            <th>Stage</th>
            <th>Close</th>
            <th>Last activity</th>
            <th className="text-right">Amount</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((d) => (
            <tr key={d.id} className="border-t border-ss-line">
              <td className="py-2">
                <Link href={`/deals/${d.id}`} className="underline underline-offset-4 hover:text-ss-accent">
                  {d.name}
                </Link>
              </td>
              <td>{d.owner || <span className="text-ss-muted">nobody</span>}</td>
              <td>
                <Status s={d.stage} />
              </td>
              <td>{d.close_date}</td>
              <td>{d.days_since_activity} days ago</td>
              <td className="text-right">{usd(d.amount)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </Shell>
  );
}
