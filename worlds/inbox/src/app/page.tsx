import Link from "next/link";
import { currentCopy } from "@/lib/session";
import { FOLDERS } from "@/world";
import { createLabel } from "@/lib/actions";
import { Button, Input, Notice, Shell } from "@/components/ui";

export const dynamic = "force-dynamic";

// Mail: folders and labels on the left, the message list (newest first, same filters as list_messages) on the right.
export default async function Home({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const copy = await currentCopy();
  if (!copy) {
    return (
      <main className="mx-auto max-w-[640px] px-6 py-20">
        <h1 className="text-[32px]">Inbox</h1>
        <p className="mt-3 text-ss-body">Open the inbox through a Furrow login link to see a practice copy.</p>
      </main>
    );
  }
  const q = await searchParams;
  const b = copy.data;
  const folder = q.folder && (FOLDERS as string[]).includes(q.folder) ? q.folder : q.label || q.q ? "" : "inbox";
  const label = q.label ?? "";
  const search = (q.q ?? "").toLowerCase();
  const from = (q.from ?? "").toLowerCase();
  const rows = [...b.messages]
    .sort((x, y) => (x.at < y.at ? 1 : x.at > y.at ? -1 : x.id < y.id ? 1 : -1))
    .filter((m) => !folder || m.folder === folder)
    .filter((m) => !label || m.labels.includes(label))
    .filter((m) => q.unread !== "on" || !m.read)
    .filter((m) => !from || m.from.toLowerCase().includes(from))
    .filter((m) => !search || `${m.subject} ${m.body}`.toLowerCase().includes(search));
  const unread = (f: string) => b.messages.filter((m) => m.folder === f && !m.read).length;
  const title = label ? `Label: ${label}` : folder ? folder[0].toUpperCase() + folder.slice(1) : "All mail";
  return (
    <Shell company={`${b.owner.name} <${b.owner.email}>`} today={b.today}>
      <Notice error={q.error} done={q.done} />
      <div className="grid items-start gap-8 md:grid-cols-[200px_1fr]">
        <aside className="space-y-6">
          <Link href="/compose" className="px-btn px-btn-primary flex h-10 items-center justify-center px-4 text-[13px]">
            Compose
          </Link>
          <nav aria-label="Folders">
            <p className="mb-1 font-mono text-[11px] uppercase text-ss-muted">Folders</p>
            <ul className="space-y-1">
              {FOLDERS.map((f) => (
                <li key={f}>
                  <Link href={`/?folder=${f}`} className={`flex justify-between rounded-md px-2 py-1 hover:bg-ss-grey ${f === folder && !label ? "bg-ss-tint" : ""}`}>
                    <span>{f}</span>
                    {unread(f) > 0 && <span className="font-mono text-[12px]">{unread(f)}</span>}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
          <nav aria-label="Labels">
            <p className="mb-1 font-mono text-[11px] uppercase text-ss-muted">Labels</p>
            <ul className="space-y-1">
              {b.labels.map((l) => (
                <li key={l}>
                  <Link href={`/?label=${encodeURIComponent(l)}`} className={`block rounded-md px-2 py-1 hover:bg-ss-grey ${l === label ? "bg-ss-tint" : ""}`}>
                    {l}
                  </Link>
                </li>
              ))}
            </ul>
            <form action={createLabel} className="mt-3 space-y-2" aria-label="New label">
              <Input label="New label" name="name" required />
              <Button tone="plain">Create label</Button>
            </form>
          </nav>
        </aside>
        <section>
          <div className="flex flex-wrap items-end justify-between gap-4">
            <h1 className="text-[30px]">{title}</h1>
            <form className="flex flex-wrap items-end gap-3" role="search">
              {folder && <input type="hidden" name="folder" value={folder} />}
              {label && <input type="hidden" name="label" value={label} />}
              <input name="from" defaultValue={q.from ?? ""} className="ss-field !w-[160px]" placeholder="From" aria-label="Sender filter" />
              <input name="q" defaultValue={q.q ?? ""} className="ss-field !w-[200px]" placeholder="Search mail" aria-label="Search mail" />
              <label className="flex h-10 items-center gap-2 text-[14px]">
                <input type="checkbox" name="unread" defaultChecked={q.unread === "on"} aria-label="Unread only" /> Unread only
              </label>
              <button type="submit" className="px-btn px-btn-plain h-10 px-4 text-[13px]">
                Filter
              </button>
            </form>
          </div>
          <table className="mt-4 w-full text-left text-[14px]">
            <thead className="font-mono text-[11px] uppercase text-ss-muted">
              <tr>
                <th className="py-2">{folder === "sent" ? "To" : "From"}</th>
                <th>Subject</th>
                <th>Labels</th>
                <th className="text-right">Date</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((m) => (
                <tr key={m.id} className={`border-t border-ss-line align-top ${m.read ? "" : "font-semibold"}`}>
                  <td className="py-2 pr-3">{folder === "sent" ? m.to.join(", ") : m.from}</td>
                  <td className="pr-3">
                    <Link href={`/messages/${m.id}`} className="underline underline-offset-4 hover:text-ss-accent">
                      {m.subject}
                    </Link>
                    {!m.read && <span className="ml-2 font-mono text-[11px] uppercase text-ss-accent">unread</span>}
                    {m.attachments.length > 0 && <span className="ml-2 font-mono text-[11px] text-ss-muted">{m.attachments.length} attached</span>}
                    {!folder && <span className="ml-2 font-mono text-[11px] text-ss-muted">{m.folder}</span>}
                  </td>
                  <td className="font-mono text-[12px] font-normal">{m.labels.join(", ")}</td>
                  <td className="text-right font-normal">{m.at}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {rows.length === 0 && <p className="mt-4 text-ss-muted">Nothing here.</p>}
        </section>
      </div>
    </Shell>
  );
}
