import { redirect } from "next/navigation";
import { currentCopy } from "@/lib/session";
import { createInvoice } from "@/lib/actions";
import { activeCustomers, addDays } from "@/world";
import { Button, Card, Input, Notice, Shell } from "@/components/ui";

export const dynamic = "force-dynamic";

export default async function NewInvoicePage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const copy = await currentCopy();
  if (!copy) redirect("/");
  const q = await searchParams;
  const l = copy.data;
  return (
    <Shell company={l.company.name} today={l.company.today}>
      <Notice error={q.error} />
      <h1 className="text-[30px]">New invoice</h1>
      <div className="mt-6 max-w-[760px]">
        <Card title="Invoice">
          <form action={createInvoice} className="space-y-4" aria-label="New invoice">
            <label className="block">
              <span className="mb-1 block font-mono text-[11px] uppercase text-ss-muted">Customer</span>
              <select name="customer_id" className="ss-field" aria-label="Customer" defaultValue={q.customer ?? ""} required>
                <option value="" disabled>
                  Pick a customer
                </option>
                {activeCustomers(l).map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </label>
            {[0, 1, 2, 3, 4].map((i) => (
              <div key={i} className="grid grid-cols-[1fr_80px_120px] gap-2">
                <Input label={`Line ${i + 1} item`} name={`line_desc_${i}`} />
                <Input label={`Line ${i + 1} quantity`} name={`line_qty_${i}`} type="number" step="any" defaultValue="1" />
                <Input label={`Line ${i + 1} unit price`} name={`line_price_${i}`} />
              </div>
            ))}
            <div className="grid grid-cols-2 gap-2">
              <Input label="Tax rate (%)" name="tax_rate" defaultValue={String(l.company.defaultTaxRate)} />
              <Input label="Due date" name="due_at" type="date" defaultValue={addDays(l.company.today, l.company.paymentTermsDays)} />
            </div>
            <Input label="Memo" name="memo" />
            <label className="flex items-center gap-2 text-[14px]">
              <input type="checkbox" name="draft" aria-label="Save as draft" /> Save as a draft (don&apos;t send yet)
            </label>
            <Button>Create invoice</Button>
          </form>
        </Card>
      </div>
    </Shell>
  );
}
