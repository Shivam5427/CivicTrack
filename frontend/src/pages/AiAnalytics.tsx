import { useQuery } from "@tanstack/react-query";
import { Lightbulb, Sparkles } from "lucide-react";
import { apiGet } from "@/lib/api";
import type { AlertsResponse } from "@/lib/types";
import { AlertCard } from "@/components/widgets";
import { EmptyState, PageHeader, Panel, Pill, Skeleton } from "@/components/civic";

export default function AiAnalytics() {
  const q = useQuery({ queryKey:["ai-alerts"], queryFn:()=>apiGet<AlertsResponse>("/ai/alerts"), staleTime:120_000, retry:false });
  const d = q.data;
  const counts = (d?.alerts ?? []).reduce<Record<string,number>>((m,a)=>{m[a.severity]=(m[a.severity]??0)+1;return m;},{});
  return (
    <div className="animate-rise">
      <PageHeader title="AI analytics" subtitle="Explainable signals for human review. Every alert shows the data and reasoning behind it." actions={<span className="inline-flex items-center gap-2 rounded-full bg-violet-50 px-3 py-1.5 text-xs font-semibold text-violet-700 ring-1 ring-violet-200"><Sparkles className="size-4" />{d?.alerts.length ?? 0} signals</span>} />
      <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-900" data-testid="ai-disclaimer"><span className="font-semibold">Not a finding of wrongdoing.</span> These are automated statistical signals that require human review</div>
      {q.isLoading?<Skeleton className="h-96" />:!d||d.alerts.length===0?<EmptyState title="No alerts right now" hint="Alerts appear from live project and complaint patterns." />:(
        <>
          <div className="mb-5 flex flex-wrap gap-2">{(["critical","high","medium","low"] as const).map(s=><Pill key={s} tone={s==="critical"?"red":s==="high"?"orange":s==="medium"?"amber":"slate"} testId={`alert-count-${s}`}>{s}: {counts[s]??0}</Pill>)}</div>
          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3" data-testid="ai-alerts-grid">{d.alerts.map(a=><AlertCard key={a.id} alert={a} />)}</div>
          <div className="mt-6"><Panel title="About the models" testId="model-info"><div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{Object.entries(d.model_info).map(([key, info])=><div key={key} className="rounded-lg border border-slate-100 bg-slate-50 p-3"><p className="text-xs font-semibold tracking-wide text-slate-500 uppercase">{key.replaceAll("_"," ")}</p><p className="mt-1 text-sm text-slate-700">{info.type}</p>{info.trained_on&&<p className="mt-1 text-xs text-slate-500">{info.trained_on}</p>}{info.confidence_floor!=null&&<p className="mt-1 font-mono text-xs text-slate-500">Confidence floor: {info.confidence_floor}</p>}{info.caveat&&<p className="mt-1 text-xs text-slate-500">{info.caveat}</p>}</div>)}</div><p className="mt-4 flex items-start gap-2 text-xs text-slate-500"><Lightbulb className="mt-0.5 size-4 shrink-0" />Demo-grade models trained on small fictional datasets. Human review is required for every classification and alert.</p></Panel></div>
        </>
      )}
    </div>
  );
}
