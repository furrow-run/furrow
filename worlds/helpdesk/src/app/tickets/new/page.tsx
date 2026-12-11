import { redirect } from "next/navigation";
import { currentCopy } from "@/lib/session";
import { PRIORITIES } from "@/world";
import { createTicket } from "@/lib/actions";
import { Button, Card, Input, Notice, Select, Shell, TextArea } from "@/components/ui";

export const dynamic = "force-dynamic";

// Open a ticket for a customer (a phone call, an email).
export default async function NewTicket({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const copy = await currentCopy();
  if (!copy) redirect("/");
  const q = await searchParams;
  const h = copy.data;
  return (
    <Shell company={h.org.name} today={h.org.today}>
      <Notice error={q.error} />
      <h1 className="mb-6 text-[30px]">New ticket</h1>
      <div className="max-w-[640px]">
        <Card title="Ticket">
          <form action={createTicket} className="space-y-3" aria-label="New ticket">
            <Select
              label="Customer"
              name="customer_id"
              defaultValue={q.customer ?? ""}
              options={[["", "Pick a customer"], ...h.customers.map((c) => [c.id, `${c.name} (${c.email})`] as [string, string])]}
              required
            />
            <Input label="Subject" name="subject" required />
            <TextArea label="What they said" name="body" required />
            <Select label="Priority" name="priority" defaultValue="normal" options={PRIORITIES} />
            <Input label="Tags (comma separated)" name="tags" />
            <Button>Create ticket</Button>
          </form>
        </Card>
      </div>
    </Shell>
  );
}
