import { useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { ChevronLeft, ChevronRight, MapPin, Plus, Search } from "lucide-react";
import { apiGet } from "@/lib/api";
import type { Paginated, Project } from "@/lib/types";
import { fmtDate, inrCompact, titleCase } from "@/lib/format";
import { EmptyState, PageHeader, ProgressBar, ProjectStatusBadge, Skeleton } from "@/components/civic";
import { useMe } from "@/hooks/useMe";

export default function Projects() {
  const [params, setParams] = useSearchParams();
  const { isAdmin } = useMe();
  const page = Number(params.get("page") || 1);
  const q = params.get("q") || "";
  const [search, setSearch] = useState(q);
  const [status, setStatus] = useState(params.get("status") || "");

  const query = useQuery({
    queryKey: ["projects", page, q, status],
    queryFn: () => apiGet<Paginated<Project>>(`/projects?page=${page}${q?`&q=${encodeURIComponent(q)}`:""}${status?`&status=${encodeURIComponent(status)}`:""}`),
    staleTime: 30_000,
  });

  const setFilter = (k:string,v:string) => { const n=new URLSearchParams(params); if(v) n.set(k,v); else n.delete(k); if(k!=="page") n.delete("page"); setParams(n); };
  const items = query.data?.items ?? [];

  return (
    <div className="animate-rise">
      <PageHeader title="Public projects" subtitle="Track infrastructure work, budgets, and physical progress across the city." actions={isAdmin ? <Link to="/projects/new"><span className="inline-flex items-center gap-2 rounded-lg bg-sky-civic px-4 py-2 text-sm font-semibold text-white hover:bg-sky-700" data-testid="new-project-button"><Plus className="size-4" />New project</span></Link> : undefined} />
      <form onSubmit={e=>{e.preventDefault();setFilter("q",search.trim());}} className="mb-5 flex flex-wrap gap-3">
        <label className="relative flex-1 min-w-56"><Search className="absolute top-1/2 left-3 size-4 -translate-y-1/2 text-slate-400" /><input value={search} onChange={e=>setSearch(e.target.value)} placeholder="Search projects or locations..." data-testid="project-search" className="h-10 w-full rounded-lg border border-slate-200 bg-white pr-3 pl-9 text-sm focus:border-sky-500 focus:ring-2 focus:ring-sky-500/30 focus:outline-none" /></label>
        <select value={status} onChange={e=>setStatus(e.target.value)} data-testid="project-status-filter" className="h-10 rounded-lg border border-slate-200 bg-white px-3 text-sm">
          <option value="">All statuses</option>{["proposed","approved","in_progress","delayed","completed","cancelled"].map(s=><option key={s} value={s}>{titleCase(s)}</option>)}
        </select>
        <button type="submit" className="h-10 rounded-lg bg-navy px-4 text-sm font-semibold text-white hover:bg-navy-soft">Apply</button>
      </form>

      {query.isLoading ? <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">{[1,2,3,4,5,6].map(i=><Skeleton key={i} className="h-60" />)}</div> : items.length===0 ? <EmptyState title="No projects found" hint="Try a different search or status filter." /> : (
        <>
          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3" data-testid="projects-grid">
            {items.map(p=>(
              <Link key={p.id} to={`/projects/${p.id}`} data-testid={`project-card-${p.id}`} className="group flex flex-col rounded-xl border border-slate-200 bg-white p-5 shadow-sm transition-all duration-200 hover:-translate-y-0.5 hover:border-sky-300 hover:shadow-md">
                <div className="flex items-start justify-between gap-3"><h3 className="font-heading text-base font-semibold text-navy group-hover:text-sky-700">{p.name}</h3><ProjectStatusBadge status={p.status} /></div>
                <p className="mt-2 flex items-center gap-1 text-xs text-slate-500"><MapPin className="size-3.5" />{p.location_name}</p>
                <p className="mt-1 text-xs text-slate-400">{p.department_name ?? "Department not assigned"}{p.category?` · ${p.category}`:""}</p>
                <div className="mt-4"><div className="flex justify-between text-xs text-slate-600"><span>Progress</span><span className="font-mono font-semibold">{p.progress}%</span></div><ProgressBar value={p.progress} /></div>
                <div className="mt-auto grid grid-cols-2 gap-3 pt-4 text-xs"><div><p className="text-slate-400">Sanctioned</p><p className="font-mono font-semibold text-slate-800">{inrCompact(p.active_budget)}</p></div><div><p className="text-slate-400">Spent</p><p className="font-mono font-semibold text-slate-800">{inrCompact(p.reported_expenditure)} <span className="font-sans font-normal text-slate-400">({p.utilization}%)</span></p></div></div>
                <p className="mt-3 text-[11px] text-slate-400">Started {fmtDate(p.start_date)} · Target {fmtDate(p.expected_end_date)}</p>
              </Link>
            ))}
          </div>
          {query.data && query.data.total > query.data.page_size && (
            <div className="mt-6 flex items-center justify-center gap-3">
              <button disabled={page<=1} onClick={()=>setFilter("page",String(page-1))} className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-medium disabled:opacity-50"><ChevronLeft className="size-4" />Previous</button>
              <span className="text-sm text-slate-600">Page {page} of {Math.ceil(query.data.total/query.data.page_size)}</span>
              <button disabled={page*query.data.page_size>=query.data.total} onClick={()=>setFilter("page",String(page+1))} className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-medium disabled:opacity-50">Next<ChevronRight className="size-4" /></button>
            </div>
          )}
        </>
      )}
      <p className="mt-6 text-xs text-slate-400">All project records are fictional demo data for Chandigarh.</p>
    </div>
  );
}
