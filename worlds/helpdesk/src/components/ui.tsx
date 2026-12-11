import Link from "next/link";
import type { ReactNode } from "react";

// The helpdesk's screens: plain, labelled forms (so people and browser agents can find every control by name).

export const usd = (n: number) => `$${n.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

export function Shell({ company, today, children }: { company: string; today: string; children: ReactNode }) {
  return (
    <div className="min-h-full">
      <header className="border-b border-ss-outline bg-ss-paper">
        <nav className="mx-auto flex h-[56px] w-full max-w-[1100px] items-center gap-6 px-6" aria-label="Main">
          <Link href="/" className="text-[17px] font-semibold">
            Helpdesk
          </Link>
          <Link href="/" className="text-[14px] hover:text-ss-accent">
            Tickets
          </Link>
          <Link href="/tickets/new" className="text-[14px] hover:text-ss-accent">
            New ticket
          </Link>
          <Link href="/customers" className="text-[14px] hover:text-ss-accent">
            Customers
          </Link>
          <span className="ml-auto font-mono text-[12px] text-ss-muted">
            {company} · today {today}
          </span>
        </nav>
      </header>
      <main className="mx-auto w-full max-w-[1100px] px-6 py-8">{children}</main>
    </div>
  );
}

export function Notice({ error, done }: { error?: string; done?: string }) {
  if (error)
    return (
      <p role="alert" className="mb-6 border-l-[3px] border-[#b4412c] bg-[#fbeee9] px-3 py-2 text-[14px] text-[#7a2a1b]">
        {error}
      </p>
    );
  if (done)
    return (
      <p role="status" className="mb-6 border-l-[3px] border-ss-accent bg-ss-sky px-3 py-2 text-[14px]">
        Done: {done.replace(/_/g, " ")}.
      </p>
    );
  return null;
}

export function Card({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="rounded-2xl border border-ss-outline bg-ss-paper" aria-label={title}>
      <h2 className="border-b border-ss-outline px-5 py-3 font-mono text-[12px] uppercase tracking-[0.6px]">{title}</h2>
      <div className="px-5 py-4">{children}</div>
    </section>
  );
}

export function Input({ label, ...rest }: { label: string } & React.InputHTMLAttributes<HTMLInputElement>) {
  return (
    <label className="block">
      <span className="mb-1 block font-mono text-[11px] uppercase text-ss-muted">{label}</span>
      <input className="ss-field" aria-label={label} {...rest} />
    </label>
  );
}

export function Button({ children, tone = "primary" }: { children: ReactNode; tone?: "primary" | "plain" | "danger" }) {
  const cls = tone === "primary" ? "px-btn px-btn-primary" : tone === "danger" ? "px-btn border border-[#b4412c] bg-[#b4412c] text-white" : "px-btn px-btn-plain";
  return (
    <button type="submit" className={`${cls} h-10 px-4 text-[13px]`}>
      {children}
    </button>
  );
}

export const statusTone: Record<string, string> = {
  new: "bg-ss-sky text-ss-tint-ink",
  urgent: "bg-[#fbeee9] text-[#7a2a1b]",
  high: "bg-ss-warn-bg text-ss-warn",
  solved: "bg-ss-tint text-ss-tint-ink",
  breached: "bg-[#fbeee9] text-[#7a2a1b]",
};

export function Status({ s }: { s: string }) {
  return <span className={`rounded-md px-2 py-0.5 font-mono text-[11px] uppercase ${statusTone[s] ?? "bg-ss-grey"}`}>{s}</span>;
}

export function Select({ label, name, options, defaultValue, required }: { label: string; name: string; options: (string | [string, string])[]; defaultValue?: string; required?: boolean }) {
  return (
    <label className="block">
      <span className="mb-1 block font-mono text-[11px] uppercase text-ss-muted">{label}</span>
      <select name={name} className="ss-field" defaultValue={defaultValue} aria-label={label} required={required}>
        {options.map((o) => {
          const [v, l] = typeof o === "string" ? [o, o] : o;
          return (
            <option key={v} value={v}>
              {l}
            </option>
          );
        })}
      </select>
    </label>
  );
}

export function TextArea({ label, ...rest }: { label: string } & React.TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return (
    <label className="block">
      <span className="mb-1 block font-mono text-[11px] uppercase text-ss-muted">{label}</span>
      <textarea className="ss-field min-h-[96px] py-2" aria-label={label} {...rest} />
    </label>
  );
}
