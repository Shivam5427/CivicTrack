import { cn } from "@/lib/utils";
import { COMPLAINT_STATUS, PRIORITY, PROJECT_STATUS, SEVERITY_TONE, TONE_CLASSES } from "@/lib/format";
import type { ComplaintStatus, Priority, ProjectStatus } from "@/lib/types";

export function Logo({ light = false, className }: { light?: boolean; className?: string }) {
  return (
    <span className={cn("flex items-center gap-2.5", className)} data-testid="brand-logo">
      <svg viewBox="0 0 32 32" className="size-8 shrink-0" aria-hidden="true">
        <rect width="32" height="32" rx="8" fill={light ? "#0284C7" : "#0F1E36"} />
        <path d="M16 6.5a7 7 0 0 0-7 7c0 5.2 7 12 7 12s7-6.8 7-12a7 7 0 0 0-7-7Z" fill="none" stroke="#fff" strokeWidth="2" />
        <path d="m12.8 13.6 2.3 2.3 4.3-4.6" fill="none" stroke="#38BDF8" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
      <span className={cn("font-heading text-lg font-bold tracking-tight", light ? "text-white" : "text-navy")}>
        Civic<span className="text-sky-civic">Track</span>
      </span>
    </span>
  );
}

export function Pill({ tone, children, className, testId }: { tone: keyof typeof TONE_CLASSES; children: React.ReactNode; className?: string; testId?: string }) {
  return (
    <span
      data-testid={testId}
      className={cn("inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-semibold ring-1 ring-inset whitespace-nowrap", TONE_CLASSES[tone], className)}
    >
      {children}
    </span>
  );
}

export const ProjectStatusBadge = ({ status }: { status: ProjectStatus }) => (
  <Pill tone={PROJECT_STATUS[status]?.tone ?? "slate"} testId="project-status-badge">{PROJECT_STATUS[status]?.label ?? status}</Pill>
);

export const ComplaintStatusBadge = ({ status }: { status: ComplaintStatus }) => (
  <Pill tone={COMPLAINT_STATUS[status]?.tone ?? "slate"} testId="complaint-status-badge">{COMPLAINT_STATUS[status]?.label ?? status}</Pill>
);

export const PriorityBadge = ({ priority }: { priority: Priority }) => (
  <Pill tone={PRIORITY[priority]?.tone ?? "slate"} testId="priority-badge">
    <span className="size-1.5 rounded-full bg-current" />
    {PRIORITY[priority]?.label ?? priority}
  </Pill>
);

export const SeverityBadge = ({ severity }: { severity: string }) => (
  <Pill tone={SEVERITY_TONE[severity] ?? "slate"} testId="severity-badge">{severity.toUpperCase()}</Pill>
);

export const DemoBadge = () => (
  <Pill tone="orange" testId="demo-data-badge">DEMO DATA</Pill>
);

export function ProgressBar({ value, tone = "#0284C7" }: { value: number; tone?: string }) {
  return (
    <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100" role="progressbar" aria-valuenow={value} aria-valuemin={0} aria-valuemax={100}>
      <div className="h-full rounded-full transition-[width] duration-500 ease-out" style={{ width: `${Math.min(100, Math.max(0, value))}%`, background: tone }} />
    </div>
  );
}

export function StatCard({ label, value, hint, icon, testId, accent = "#0F1E36", delay = 0 }: {
  label: string; value: React.ReactNode; hint?: React.ReactNode; icon?: React.ReactNode; testId: string; accent?: string; delay?: number;
}) {
  return (
    <div
      data-testid={testId}
      className="animate-rise rounded-xl border border-slate-200 bg-white p-5 shadow-sm transition-[transform,box-shadow] duration-200 hover:-translate-y-0.5 hover:shadow-md"
      style={{ animationDelay: `${delay}ms` }}
    >
      <div className="flex items-start justify-between gap-3">
        <p className="text-xs font-semibold tracking-[0.08em] text-slate-500 uppercase">{label}</p>
        {icon && <span className="grid size-9 place-items-center rounded-lg text-white" style={{ background: accent }}>{icon}</span>}
      </div>
      <p className="mt-2 font-mono text-2xl font-bold tracking-tight text-slate-900">{value}</p>
      {hint && <p className="mt-1 text-xs text-slate-500">{hint}</p>}
    </div>
  );
}

export function Panel({ title, action, children, className, testId, hint }: { title?: React.ReactNode; action?: React.ReactNode; children: React.ReactNode; className?: string; testId?: string; hint?: React.ReactNode }) {
  return (
    <section data-testid={testId} className={cn("rounded-xl border border-slate-200 bg-white shadow-sm", className)}>
      {(title || action) && (
        <header className="flex items-center justify-between gap-3 border-b border-slate-100 px-5 py-3.5">
          <div><h2 className="font-heading text-base font-semibold text-slate-900">{title}</h2>{hint&&<p className="mt-0.5 text-xs text-slate-500">{hint}</p>}</div>
          {action}
        </header>
      )}
      <div className="p-5">{children}</div>
    </section>
  );
}

export function EmptyState({ title, hint, action, testId = "empty-state" }: { title: string; hint?: string; action?: React.ReactNode; testId?: string }) {
  return (
    <div data-testid={testId} className="flex flex-col items-center justify-center rounded-xl border border-dashed border-slate-300 bg-slate-50/60 px-6 py-10 text-center">
      <p className="font-heading font-semibold text-slate-800">{title}</p>
      {hint && <p className="mt-1 max-w-sm text-sm text-slate-500">{hint}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export function Skeleton({ className }: { className?: string }) {
  return <div className={cn("animate-pulse rounded-lg bg-slate-200/70", className)} />;
}

export function Field({ label, children, hint, htmlFor, className }: { label: string; children: React.ReactNode; hint?: string; htmlFor?: string; className?: string }) {
  return (
    <div className={cn("space-y-1.5", className)}>
      <label htmlFor={htmlFor} className="text-xs font-semibold tracking-[0.06em] text-slate-600 uppercase">{label}</label>
      {children}
      {hint && <p className="text-xs text-slate-500">{hint}</p>}
    </div>
  );
}

export function KV({ k, v, testId }: { k: string; v: React.ReactNode; testId?: string }) {
  return (
    <div className="flex items-start justify-between gap-4 py-2 text-sm">
      <span className="text-slate-500">{k}</span>
      <span data-testid={testId} className="text-right font-medium text-slate-900">{v}</span>
    </div>
  );
}

export function PageHeader({ title, subtitle, actions }: { title: string; subtitle?: React.ReactNode; actions?: React.ReactNode }) {
  return (
    <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
      <div>
        <h1 data-testid="page-title" className="text-2xl font-bold text-slate-900 md:text-3xl">{title}</h1>
        {subtitle && <p className="mt-1 text-sm text-slate-600 md:text-base">{subtitle}</p>}
      </div>
      {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
    </div>
  );
}
