import Link from "next/link";
import { redirect } from "next/navigation";
import { currentCopy } from "@/lib/session";
import { createContact } from "@/lib/actions";
import { activeContacts } from "@/world";
import { contactView } from "@/world/actions";
import { Button, Card, Input, Notice, Shell } from "@/components/ui";

export const dynamic = "force-dynamic";

export default async function ContactsPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const copy = await currentCopy();
  if (!copy) redirect("/");
  const q = await searchParams;
  const c = copy.data;
  const search = (q.q ?? "").toLowerCase();
  const rows = activeContacts(c)
    .filter((x) => !search || x.name.toLowerCase().includes(search) || x.email.toLowerCase().includes(search))
    .filter((x) => q.owner !== "none" || !x.ownerId)
    .map((x) => contactView(c, x));
  return (
    <Shell company={c.org.name} today={c.org.today}>
      <Notice error={q.error} done={q.done} />
      <div className="grid items-start gap-6 lg:grid-cols-[1fr_320px]">
        <div>
          <div className="flex flex-wrap items-end justify-between gap-4">
            <h1 className="text-[28px]">Contacts</h1>
            <form className="flex items-end gap-3" role="search">
              <select name="owner" defaultValue={q.owner ?? ""} className="ss-field" aria-label="Owner filter">
                <option value="">Everyone</option>
                <option value="none">No owner</option>
              </select>
              <input name="q" defaultValue={q.q ?? ""} className="ss-field" placeholder="Name or email" aria-label="Search contacts" />
              <button type="submit" className="px-btn px-btn-plain h-10 px-4 text-[13px]">
                Search
              </button>
            </form>
          </div>
          <table className="mt-4 w-full text-left text-[14px]">
            <thead className="font-mono text-[11px] uppercase text-ss-muted">
              <tr>
                <th className="py-2">Name</th>
                <th>Company</th>
                <th>Email</th>
                <th>Owner</th>
                <th>Region</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((x) => (
                <tr key={x.id} className="border-t border-ss-line">
                  <td className="py-2">
                    <Link href={`/contacts/${x.id}`} className="underline underline-offset-4 hover:text-ss-accent">
                      {x.name}
                    </Link>
                  </td>
                  <td>{x.company || <span className="text-ss-muted">none</span>}</td>
                  <td>{x.email || <span className="text-ss-muted">none</span>}</td>
                  <td>{x.owner || <span className="text-ss-muted">nobody</span>}</td>
                  <td>{x.region}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <Card title="New contact">
          <form action={createContact} className="space-y-3" aria-label="New contact">
            <Input label="Name" name="name" required />
            <Input label="Email" name="email" type="email" />
            <Input label="Phone" name="phone" />
            <Input label="Title" name="title" />
            <label className="block">
              <span className="mb-1 block font-mono text-[11px] uppercase text-ss-muted">Company</span>
              <select name="company_id" className="ss-field" aria-label="Company" defaultValue="">
                <option value="">None</option>
                {c.companies.map((x) => (
                  <option key={x.id} value={x.id}>
                    {x.name}
                  </option>
                ))}
              </select>
            </label>
            <Button>Add contact</Button>
          </form>
        </Card>
      </div>
    </Shell>
  );
}
