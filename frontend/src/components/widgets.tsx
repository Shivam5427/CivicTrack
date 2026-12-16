import { useRef, useState } from "react";
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { ImagePlus, Loader2, X } from "lucide-react";
import { toast } from "sonner";
import { apiUpload, errorMessage } from "@/lib/api";
import type { StoredFile } from "@/lib/types";
import { Button } from "@/components/ui/button";
import { ChevronLeft, ChevronRight, Sparkles } from "lucide-react";
import { SeverityBadge } from "@/components/civic";
import type { AiAlert } from "@/lib/types";
import { Link } from "react-router-dom";

/** Multi-image uploader: uploads each file immediately and reports the stored files. */
export function ImageUploader({ files, onChange, max = 4, testId = "image-uploader" }: {
  files: StoredFile[]; onChange: (f: StoredFile[]) => void; max?: number; testId?: string;
}) {
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);

  const pick = async (list: FileList | null) => {
    if (!list?.length) return;
    setBusy(true);
    const next = [...files];
    for (const f of Array.from(list).slice(0, max - files.length)) {
      if (f.size > 6 * 1024 * 1024) {
        toast.error(`${f.name} is larger than 6 MB`);
        continue;
      }
      try {
        next.push(await apiUpload<StoredFile>(f));
      } catch (e) {
        toast.error(errorMessage(e, `Could not upload ${f.name}`));
      }
    }
    onChange(next);
    setBusy(false);
    if (input.current) input.current.value = "";
  };

  return (
    <div data-testid={testId} className="space-y-3">
      <div className="flex flex-wrap gap-3">
        {files.map((f) => (
          <div key={f.id} className="group relative size-24 overflow-hidden rounded-lg border border-slate-200">
            <img src={f.url} alt={f.filename} className="size-full object-cover" />
            <button
              type="button"
              aria-label={`Remove ${f.filename}`}
              data-testid="image-remove-button"
              onClick={() => onChange(files.filter((x) => x.id !== f.id))}
              className="absolute top-1 right-1 grid size-6 place-items-center rounded-full bg-black/60 text-white opacity-90 hover:bg-black/80"
            >
              <X className="size-3.5" />
            </button>
          </div>
        ))}
        {files.length < max && (
          <button
            type="button"
            data-testid="image-add-button"
            onClick={() => input.current?.click()}
            disabled={busy}
            className="grid size-24 place-items-center rounded-lg border-2 border-dashed border-slate-300 text-slate-500 transition-colors hover:border-sky-civic hover:text-sky-civic disabled:opacity-60"
          >
            {busy ? <Loader2 className="size-5 animate-spin" /> : <span className="flex flex-col items-center gap-1 text-xs"><ImagePlus className="size-5" />Add photo</span>}
          </button>
        )}
      </div>
      <input ref={input} type="file" accept="image/jpeg,image/png,image/webp,image/heic" multiple hidden data-testid="image-file-input" onChange={(e) => pick(e.target.files)} />
      <p className="text-xs text-slate-500">JPEG, PNG, WebP or HEIC · up to 6 MB each · max {max}</p>
    </div>
  );
}

export function Pagination({ page, pageSize, total, onPage }: { page: number; pageSize: number; total: number; onPage: (p: number) => void }) {
  const pages = Math.max(1, Math.ceil(total / pageSize));
  if (total <= pageSize) return null;
  return (
    <div className="mt-5 flex items-center justify-between gap-3 text-sm text-slate-600" data-testid="pagination">
      <span>Page {page} of {pages} · {total} records</span>
      <div className="flex gap-2">
        <Button variant="outline" size="sm" disabled={page <= 1} onClick={() => onPage(page - 1)} data-testid="pagination-prev"><ChevronLeft className="size-4" />Prev</Button>
        <Button variant="outline" size="sm" disabled={page >= pages} onClick={() => onPage(page + 1)} data-testid="pagination-next">Next<ChevronRight className="size-4" /></Button>
      </div>
    </div>
  );
}

const ALERT_STYLE: Record<string, string> = {
  critical: "border-red-200 bg-red-50",
  high: "border-orange-200 bg-orange-50",
  medium: "border-amber-200 bg-amber-50",
  low: "border-slate-200 bg-slate-50",
};
const TYPE_LABEL: Record<string, string> = { delay: "Delay detection", budget_anomaly: "Budget anomaly", recurring: "Recurring complaints" };

/** AI alert with an expandable "why was this generated?" explanation. */
export function AlertCard({ alert }: { alert: AiAlert }) {
  const [open, setOpen] = useState(false);
  return (
    <article data-testid={`ai-alert-${alert.alert_type}`} className={`rounded-xl border p-4 transition-shadow duration-200 hover:shadow-sm ${ALERT_STYLE[alert.severity]}`}>
      <div className="flex flex-wrap items-center gap-2">
        <SeverityBadge severity={alert.severity} />
        <span className="flex items-center gap-1 text-[11px] font-semibold tracking-wide text-slate-600 uppercase"><Sparkles className="size-3" />{TYPE_LABEL[alert.alert_type]}</span>
      </div>
      <h3 className="mt-2 text-sm font-semibold text-slate-900">{alert.title}</h3>
      <p className="mt-1 text-xs text-slate-600">{alert.description}</p>
      <div className="mt-2 flex flex-wrap items-center gap-3">
        <button type="button" data-testid="ai-alert-explain-toggle" onClick={() => setOpen((o) => !o)} className="text-xs font-semibold text-sky-700 hover:underline" aria-expanded={open}>
          {open ? "Hide reasoning" : "Why this alert?"}
        </button>
        {alert.reference_type === "project" && (
          <Link to={`/projects/${alert.reference_id}`} data-testid="ai-alert-open-project" className="text-xs font-semibold text-slate-700 hover:underline">Open project →</Link>
        )}
        {alert.reference_type === "complaint_cluster" && (
          <Link to={`/complaints/${alert.reference_id}`} data-testid="ai-alert-open-complaint" className="text-xs font-semibold text-slate-700 hover:underline">Open a complaint →</Link>
        )}
      </div>
      {open && (
        <p data-testid="ai-alert-explanation" className="mt-2 rounded-lg border border-white/80 bg-white/80 p-3 text-xs leading-relaxed text-slate-700">
          <span className="font-semibold">AI analysis explanation: </span>{alert.explanation}
          <span className="mt-1 block text-slate-500">Automated signal for human review — not a finding of wrongdoing.</span>
        </p>
      )}
    </article>
  );
}


import { inrCompact } from "@/lib/format";

/** Simple budget utilisation chart for the Budgets page. */
export function ReChart({ items }: { items: { name: string; active_budget: number; reported_expenditure: number }[] }) {
  const data = items.slice(0, 12).map((p) => ({ name: p.name.length > 16 ? p.name.slice(0, 15) + "…" : p.name, budget: Math.round(p.active_budget), spent: Math.round(p.reported_expenditure) }));
  if (data.length === 0) return <p className="py-10 text-center text-sm text-slate-500">No chart data.</p>;
  return (
    <div className="h-72 w-full" data-testid="budget-chart-canvas">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} margin={{ top: 8, right: 8, bottom: 70, left: 8 }}>
          <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
          <XAxis dataKey="name" angle={-35} textAnchor="end" interval={0} tick={{ fontSize: 10, fill: "#64748b" }} />
          <YAxis tickFormatter={(v: number) => inrCompact(v)} tick={{ fontSize: 10, fill: "#64748b" }} width={64} />
          <Tooltip formatter={(v, name) => [inrCompact(Number(v ?? 0)), String(name) === "budget" ? "Sanctioned" : "Reported spend"]} />
          <Bar dataKey="budget" fill="#0f1e36" radius={[4, 4, 0, 0]} />
          <Bar dataKey="spent" fill="#0284c7" radius={[4, 4, 0, 0]} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
