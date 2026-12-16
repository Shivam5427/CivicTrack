import { useQuery } from "@tanstack/react-query";
import { IndianRupee, TrendingDown, TrendingUp } from "lucide-react";
import { apiGet } from "@/lib/api";
import type { Paginated, Project } from "@/lib/types";
import { inrCompact } from "@/lib/format";
import { EmptyState, PageHeader, Panel, ProgressBar, Skeleton, StatCard } from "@/components/civic";
import { ReChart } from "@/components/widgets";

export default function Budgets() {
  const q = useQuery({ queryKey:["budgets-projects"], queryFn:()=>apiGet<Paginated<Project>>("/projects?page_size=48"), staleTime:60_000 });
  const items = q.data?.items ?? [];
  const sanctioned = items.reduce((s,p)=>s+p.active_budget,0);
  const spent = items.reduce((s,p)=>s+p.reported_expenditure,0);
  const util = sanctioned ? Math.round(spent/sanctioned*100) : 0;
  return (
    <div className="animate-rise">
      <PageHeader title="Budget transparency" subtitle="Sanctioned budgets, reported expenditure, and utilisation across public projects." />
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard testId="budget-total-sanctioned" label="Sanctioned" value={inrCompact(sanctioned)} icon={<IndianRupee className="size-4" />} />
        <StatCard testId="budget-total-spent" label="Reported spend" value={inrCompact(spent)} icon={<TrendingDown className="size-4" />} accent="#d97706" />
        <StatCard testId="budget-utilization" label="Utilisation" value={`${util}%`} icon={<TrendingUp className="size-4" />} accent="#16a34a" />
        <StatCard testId="budget-projects" label="Projects" value={items.length} icon={<IndianRupee className="size-4" />} accent="#0284c7" />
      </div>
      <div className="mt-6 grid gap-6 lg:grid-cols-2">
        <Panel title="Utilisation by project" testId="budget-by-project">
          {q.isLoading?<Skeleton className="h-64" />:items.length===0?<EmptyState title="No budget data" />:(
            <div className="max-h-96 space-y-4 overflow-y-auto pr-1">{items.map(p=><div key={p.id}><div className="flex justify-between gap-3 text-xs"><span className="truncate font-medium text-slate-700">{p.name}</span><span className="shrink-0 font-mono text-slate-500">{inrCompact(p.reported_expenditure)} / {inrCompact(p.active_budget)}</span></div><ProgressBar value={Math.min(100,p.utilization)} tone={p.utilization>100?"#dc2626":"#0284c7"} /></div>)}</div>
          )}
        </Panel>
        <Panel title="Spend distribution" testId="budget-chart"><ReChart items={items} /></Panel>
      </div>
      <p className="mt-5 text-xs text-slate-400">Reported expenditure is entered by administrators and is not independently audited. All figures are fictional demo data.</p>
    </div>
  );
}
