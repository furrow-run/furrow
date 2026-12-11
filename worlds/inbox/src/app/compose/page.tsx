import { redirect } from "next/navigation";
import { currentCopy } from "@/lib/session";
import { sendEmail } from "@/lib/actions";
import { Button, Card, Input, Notice, Shell, TextArea } from "@/components/ui";

export const dynamic = "force-dynamic";

// A new email. Several addresses: separate them with commas.
export default async function Compose({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const copy = await currentCopy();
  if (!copy) redirect("/");
  const q = await searchParams;
  const b = copy.data;
  return (
    <Shell company={`${b.owner.name} <${b.owner.email}>`} today={b.today}>
      <Notice error={q.error} />
      <h1 className="mb-6 text-[30px]">New email</h1>
      <div className="max-w-[680px]">
        <Card title={`From ${b.owner.email}`}>
          <form action={sendEmail} className="space-y-3" aria-label="New email">
            <Input label="To" name="to" placeholder="name@example.com, other@example.com" required />
            <Input label="Cc" name="cc" />
            <Input label="Subject" name="subject" required />
            <TextArea label="Message" name="body" required />
            <Button>Send</Button>
          </form>
        </Card>
      </div>
    </Shell>
  );
}
