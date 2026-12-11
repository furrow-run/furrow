import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { currentCopy } from "@/lib/session";
import { addNote } from "@/lib/actions";
import { activeContacts } from "@/world";
import { dealView } from "@/world/actions";
import { Button, Card, Input, Notice, Shell, Status, usd } from "@/components/ui";

export const dynamic = "force-dynamic";

export default async function CompanyPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<Record<string, string | undefined>> }) {
  const copy = await currentCopy();
  if (!copy) redirect("/");
  const { id } = await params;
  const q = await searchParams;
  const c = copy.data;
  const x = c.companies.find((k) => k.id === id);
  if (!x) notFound();
  const notes = c.notes.filter((n) => n.on === "company" && n.targetId === id);
  return (
    <Shell company={c.org.name} today={c.org.today}>
      <Notice error={q.error} done={q.done} />
      <h1 className="text-[28px]">{x.name}</h1>
      <p className="mt-1 text-[15px] text-ss-body">
        {x.domain} · {x.industry} · {x.region} · {x.size} people
      </p>
      <div className="mt-6 grid items-start gap-6 lg:grid-cols-2">
        <Card title="Deals">
          <ul className="space-y-1 text-[14px]">
            {c.deals
              .filter((d) => d.companyId === id)
              .map((d) => dealView(c, d))
              .map((d) => (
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
        <Card title="Contacts">
          <ul className="space-y-1 text-[14px]">
            {activeContacts(c)
              .filter((k) => k.companyId === id)
              .map((k) => (
                <li key={k.id}>
                  <Link href={`/contacts/${k.id}`} className="underline underline-offset-4">
                    {k.name}
                  </Link>{" "}
                  · {k.title}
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
          <form action={addNote.bind(null, "company", id, `/companies/${id}`)} className="space-y-2" aria-label="Add a note">
            <Input label="Note" name="text" required />
            <Button tone="plain">Add note</Button>
          </form>
        </Card>
      </div>
    </Shell>
  );
}
