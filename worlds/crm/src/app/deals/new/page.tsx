import { redirect } from "next/navigation";
import { currentCopy } from "@/lib/session";
import { createDeal } from "@/lib/actions";
import { activeContacts, OPEN_STAGES } from "@/world";
import { Button, Card, Input, Notice, Shell } from "@/components/ui";

export const dynamic = "force-dynamic";

export default async function NewDealPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const copy = await currentCopy();
  if (!copy) redirect("/");
  const q = await searchParams;
  const c = copy.data;
  const sel = (label: string, name: string, options: { v: string; t: string }[], required = false) => (
    <label className="block">
      <span className="mb-1 block font-mono text-[11px] uppercase text-ss-muted">{label}</span>
      <select name={name} className="ss-field" aria-label={label} defaultValue="" required={required}>
        <option value="">{required ? "Pick one" : "None"}</option>
        {options.map((o) => (
          <option key={o.v} value={o.v}>
            {o.t}
          </option>
        ))}
      </select>
    </label>
  );
  return (
    <Shell company={c.org.name} today={c.org.today}>
      <Notice error={q.error} />
      <h1 className="text-[28px]">New deal</h1>
      <div className="mt-6 max-w-[640px]">
        <Card title="Deal">
          <form action={createDeal} className="space-y-3" aria-label="New deal">
            <Input label="Name" name="name" required />
            {sel("Company", "company_id", c.companies.map((x) => ({ v: x.id, t: x.name })), true)}
            {sel("Contact", "contact_id", activeContacts(c).map((x) => ({ v: x.id, t: x.name })))}
            {sel("Owner", "owner_id", c.owners.map((x) => ({ v: x.id, t: x.name })))}
            {sel("Stage", "stage", OPEN_STAGES.map((s) => ({ v: s, t: s })))}
            <Input label="Amount" name="amount" />
            <Input label="Expected close" name="close_date" type="date" />
            <Button>Create deal</Button>
          </form>
        </Card>
      </div>
    </Shell>
  );
}
