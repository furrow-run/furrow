import Link from "next/link";
import { redirect } from "next/navigation";
import { currentCopy } from "@/lib/session";
import { isOpen } from "@/world";
import { Notice, Shell, usd } from "@/components/ui";

export const dynamic = "force-dynamic";

export default async function CompaniesPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const copy = await currentCopy();
  if (!copy) redirect("/");
  const q = await searchParams;
  const c = copy.data;
  return (
    <Shell company={c.org.name} today={c.org.today}>
      <Notice error={q.error} done={q.done} />
      <h1 className="text-[28px]">Companies</h1>
      <table className="mt-4 w-full text-left text-[14px]">
        <thead className="font-mono text-[11px] uppercase text-ss-muted">
          <tr>
            <th className="py-2">Company</th>
            <th>Domain</th>
            <th>Industry</th>
            <th>Region</th>
            <th>Open deals</th>
            <th className="text-right">Open pipeline</th>
          </tr>
        </thead>
        <tbody>
          {c.companies.map((x) => {
            const open = c.deals.filter((d) => d.companyId === x.id && isOpen(d));
            return (
              <tr key={x.id} className="border-t border-ss-line">
                <td className="py-2">
                  <Link href={`/companies/${x.id}`} className="underline underline-offset-4 hover:text-ss-accent">
                    {x.name}
                  </Link>
                </td>
                <td>{x.domain}</td>
                <td>{x.industry}</td>
                <td>{x.region}</td>
                <td>{open.length}</td>
                <td className="text-right">{usd(open.reduce((s, d) => s + d.amount, 0) / 100)}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </Shell>
  );
}
