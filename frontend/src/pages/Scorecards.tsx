import { useQuery } from "@tanstack/react-query";
import { Award, TrendingDown, TrendingUp } from "lucide-react";
import { apiGet } from "@/lib/api";
import type { WardScorecards } from "@/lib/types";
import { titleCase } from "@/lib/format";
import { EmptyState, PageHeader, Panel, Pill, ProgressBar, Skeleton } from "@/components/civic";

const GRADE_TONE: Record<string, "green"|"blue"|"amber"|"orange"|"red"> = { A:"green", B:"blue", C:"amber", D:"orange", E:"red" };

export default function Scorecards() {
  const q = useQuery({ queryKey: ["ward-scorecards"], queryFn: () => apiGet<WardScorecards>("/scorecards/wards"), staleTime: 120_000 });
  const d = q.data;
  return (
    <div className="animate-rise">
      <PageHeader title="Ward scorecards" subtitle="Transparent ward-level performance on reported civic complaints." />
      <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-900" data-testid="scorecard-method">
        <span className="font-semibold">Method:</span> {d?.method ?? "Score = 50% resolution rate + 30% speed + 20% urgent backlog. Rejected complaints excluded."}
      </div>
      <div className="mt-6">
        {q.isLoading ? <Skeleton className="h-96" /> : !d || d.wards.length===0 ? <EmptyState title="No ward data yet" hint="Ward scorecards appear once complaints with ward information are filed." /> : (
          <Panel title={`Ward rankings · ${d.wards.length} wards`} testId="ward-scorecard-table">
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead><tr className="border-b border-slate-200 text-left text-xs font-semibold tracking-wide text-slate-500 uppercase">
                  <th className="py-3 pr-4">Rank</th><th className="py-3 pr-4">Ward</th><th className="py-3 pr-4">Grade</th><th className="py-3 pr-4">Score</th><th className="py-3 pr-4">Resolved</th><th className="py-3 pr-4">Avg days</th><th className="py-3 pr-4">Top category</th><th className="py-3">Urgent backlog</th>
                </tr></thead>
                <tbody>{d.wards.map(w=>(
                  <tr key={w.ward} className="border-b border-slate-100 last:border-0" data-testid={`ward-row-${w.ward}`}>
                    <td className="py-3 pr-4"><span className="inline-flex items-center gap-1 font-mono font-semibold text-slate-700">#{w.rank}{w.rank<=3&&<Award className="size-3.5 text-amber-500" />}</span></td>
                    <td className="py-3 pr-4"><span className="font-medium text-slate-900">{w.ward}</span>{w.limited_data&&<span className="ml-2 text-[10px] text-slate-400">limited data</span>}</td>
                    <td className="py-3 pr-4"><Pill tone={GRADE_TONE[w.grade]??"slate"} testId="ward-grade">{w.grade}</Pill></td>
                    <td className="py-3 pr-4"><div className="w-28"><span className="font-mono font-semibold">{w.score}</span><ProgressBar value={w.score} /></div></td>
                    <td className="py-3 pr-4 font-mono">{w.resolved}/{w.total} <span className="text-xs text-slate-400">({w.resolution_rate}%)</span></td>
                    <td className="py-3 pr-4 font-mono">{w.avg_resolution_days ?? "—"}</td>
                    <td className="py-3 pr-4">{titleCase(w.top_category)}</td>
                    <td className="py-3">{w.open_urgent===0?<span className="inline-flex items-center gap-1 text-emerald-700"><TrendingUp className="size-3.5" />clear</span>:<span className="inline-flex items-center gap-1 text-orange-700"><TrendingDown className="size-3.5" />{w.open_urgent} open</span>}</td>
                  </tr>
                ))}</tbody>
              </table>
            </div>
          </Panel>
        )}
      </div>
      <p className="mt-4 text-xs text-slate-400">Demo data only — scores are computed from fictional complaint outcomes and are not official government ratings.</p>
    </div>
  );
}
