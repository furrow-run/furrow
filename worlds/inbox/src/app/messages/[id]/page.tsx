import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { actOnCopy } from "@furrow/world";
import { currentCopy } from "@/lib/session";
import { store } from "@/lib/store";
import { FOLDERS, INBOX, type Attachment } from "@/world";
import { forward, labelMessage, markUnread, moveMessage, reply } from "@/lib/actions";
import { Button, Card, Input, Notice, Select, Shell, TextArea } from "@/components/ui";

export const dynamic = "force-dynamic";

type ThreadMsg = { id: string; folder: string; from: string; to: string[]; cc: string[]; subject: string; date: string; labels: string[]; body: string; attachments: Attachment[] };

// One conversation. Opening it runs get_thread, the same as tools mode, so its messages become read.
export default async function MessagePage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<Record<string, string | undefined>> }) {
  const copy = await currentCopy();
  if (!copy) redirect("/");
  const { id } = await params;
  const q = await searchParams;
  if (!copy.data.messages.some((m) => m.id === id)) notFound();
  const res = await actOnCopy(INBOX, store, copy.id, "get_thread", { message_id: id });
  if (!res?.ok) notFound();
  const thread = res.result as ThreadMsg[];
  const b = copy.data;
  const m = thread.find((x) => x.id === id)!;
  return (
    <Shell company={`${b.owner.name} <${b.owner.email}>`} today={b.today}>
      <Notice error={q.error} done={q.done} />
      <p className="mb-2 text-[14px]">
        <Link href={`/?folder=${m.folder}`} className="underline underline-offset-4">
          Back to {m.folder}
        </Link>
      </p>
      <h1 className="text-[28px]">{m.subject}</h1>
      <p className="mt-1 font-mono text-[12px] text-ss-muted">
        {thread.length} {thread.length === 1 ? "message" : "messages"} in this thread · labels {m.labels.join(", ") || "none"}
      </p>
      <div className="mt-6 grid items-start gap-6 lg:grid-cols-[1fr_340px]">
        <div className="space-y-4">
          {thread.map((x) => (
            <article key={x.id} className={`rounded-2xl border px-5 py-4 ${x.id === id ? "border-ss-accent" : "border-ss-outline"}`} aria-label={`Message from ${x.from}`}>
              <p className="text-[14px]">
                <b>{x.from}</b> to {x.to.join(", ")}
                {x.cc.length > 0 && <> · cc {x.cc.join(", ")}</>}
              </p>
              <p className="font-mono text-[11px] uppercase text-ss-muted">
                {x.date} · {x.folder}
                {x.id !== id && (
                  <>
                    {" · "}
                    <Link href={`/messages/${x.id}`} className="underline underline-offset-4">
                      open this one
                    </Link>
                  </>
                )}
              </p>
              <p className="mt-3 whitespace-pre-wrap text-[14px]">{x.body}</p>
              {x.attachments.map((a) => (
                <div key={a.name} className="mt-3 rounded-xl bg-ss-grey px-4 py-3" aria-label={`Attachment ${a.name}`}>
                  <p className="font-mono text-[12px]">Attachment: {a.name}</p>
                  <pre className="mt-1 whitespace-pre-wrap font-mono text-[12px]">{a.text}</pre>
                </div>
              ))}
            </article>
          ))}
          <Card title="Reply">
            <form action={reply.bind(null, id)} className="space-y-3" aria-label="Reply">
              <TextArea label="Reply" name="body" required />
              <label className="flex items-center gap-2 text-[14px]">
                <input type="checkbox" name="reply_all" aria-label="Reply all" /> Reply all
              </label>
              <Button>Send reply</Button>
            </form>
          </Card>
          <Card title="Forward">
            <form action={forward.bind(null, id)} className="space-y-3" aria-label="Forward">
              <Input label="Forward to" name="to" placeholder="name@example.com" required />
              <TextArea label="Note" name="body" />
              <Button tone="plain">Forward</Button>
            </form>
          </Card>
        </div>
        <div className="space-y-6">
          <Card title="Move">
            <form action={moveMessage.bind(null, id)} className="space-y-3" aria-label="Move message">
              <Select label="Folder" name="folder" defaultValue={m.folder} options={FOLDERS} />
              <Button tone="plain">Move</Button>
            </form>
          </Card>
          <Card title="Labels">
            <form action={labelMessage.bind(null, id)} className="space-y-3" aria-label="Change labels">
              <Select label="Add label" name="add" options={[["", "none"], ...b.labels.filter((l) => !m.labels.includes(l)).map((l) => [l, l] as [string, string])]} />
              <Select label="Remove label" name="remove" options={[["", "none"], ...m.labels.map((l) => [l, l] as [string, string])]} />
              <Button tone="plain">Save labels</Button>
            </form>
            <p className="mt-3 text-[13px] text-ss-muted">
              Need a new label? Make it on the{" "}
              <Link href="/" className="underline underline-offset-4">
                mail page
              </Link>
              .
            </p>
          </Card>
          <Card title="Read">
            <form action={markUnread.bind(null, id)}>
              <Button tone="plain">Mark as unread</Button>
            </form>
          </Card>
        </div>
      </div>
    </Shell>
  );
}
