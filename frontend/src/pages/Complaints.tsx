import { useState } from "react";
import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { AlertCircle, Plus, Search } from "lucide-react";
import { useMe } from "@/hooks/useMe";
import { apiGet } from "@/lib/api";
import type { Complaint, Paginated } from "@/lib/types";
import { fmtDate, titleCase } from "@/lib/format";
import { ComplaintStatusBadge, EmptyState, PageHeader, PriorityBadge, Skeleton } from "@/components/civic";
import { Pagination } from "@/components/widgets";

export default function Complaints() {
  const { isSignedIn } = useMe();
  const [page,setPage]=useState(1);
  const [q,setQ]=useState("");
  const [query,setQuery]=useState("");
  const [status,setStatus]=useState("");
  const [category,setCategory]=useState("");
  const [mine,setMine]=useState(false);
  const list=useQuery({queryKey:["complaints",page,query,status,category,mine],queryFn:()=>apiGet<Paginated<Complaint>>(`/complaints?page=${page}${query?`&q=${encodeURIComponent(query)}`:""}${status?`&status=${status}`:""}${category?`&category=${encodeURIComponent(category)}`:""}${mine?"&mine=1":""}`),staleTime:20_000});
  const apply=(e:React.FormEvent)=>{e.preventDefault();setPage(1);setQuery(q);};
  return (
    <div className="animate-rise">
      <PageHeader title="Civic complaints" subtitle="Report an issue, follow complaints through their lifecycle, and see what's happening in your area." actions={<Link to="/complaints/new" data-testid="new-complaint-button"><span className="inline-flex items-center gap-2 rounded-lg bg-sky-civic px-4 py-2 text-sm font-semibold text-white hover:bg-sky-700"><Plus className="size-4" />Report an issue</span></Link>} />
      <form onSubmit={apply} className="mb-5 flex flex-wrap items-center gap-3">
        <label className="relative min-w-56 flex-1"><Search className="absolute top-1/2 left-3 size-4 -translate-y-1/2 text-slate-400" /><input value={q} onChange={e=>setQ(e.target.value)} placeholder="Search by code, title or keyword..." data-testid="complaint-search" className="h-10 w-full rounded-lg border border-slate-200 bg-white pr-3 pl-9 text-sm" /></label>
        <select value={status} onChange={e=>{setStatus(e.target.value);setPage(1);}} data-testid="complaint-status-filter" className="h-10 rounded-lg border border-slate-200 bg-white px-3 text-sm"><option value="">All statuses</option>{["submitted","under_review","assigned","in_progress","resolved","rejected"].map(s=><option key={s} value={s}>{titleCase(s)}</option>)}</select>
        <select value={category} onChange={e=>{setCategory(e.target.value);setPage(1);}} data-testid="complaint-category-filter" className="h-10 rounded-lg border border-slate-200 bg-white px-3 text-sm"><option value="">All categories</option>{["Road/Pothole","Drainage","Garbage/Waste Management","Streetlight","Water Supply","Public Property Damage","Other"].map(c=><option key={c} value={c}>{c}</option>)}</select>
        {isSignedIn&&<label className="flex items-center gap-2 text-sm font-medium text-slate-700"><input type="checkbox" checked={mine} onChange={e=>{setMine(e.target.checked);setPage(1);}} data-testid="mine-filter" />Only mine</label>}
        <button type="submit" className="h-10 rounded-lg bg-navy px-4 text-sm font-semibold text-white">Search</button>
      </form>
      <div className="mb-4 flex items-center justify-between text-sm text-slate-500"><span>{list.data?`${list.data.total} complaint${list.data.total===1?"":"s"} found`:"Loading…"}</span><span className="flex items-center gap-1"><AlertCircle className="size-4" />Public transparency view</span></div>
      {list.isLoading?<div className="space-y-3">{[1,2,3,4].map(i=><Skeleton key={i} className="h-24" />)}</div>:list.data?.items.length===0?<EmptyState title="No complaints found" hint="Try adjusting your filters or report a new issue." />:(
        <div className="space-y-3" data-testid="complaints-list">{list.data?.items.map(c=><Link key={c.id} to={`/complaints/${c.id}`} data-testid={`complaint-card-${c.id}`} className="block rounded-xl border border-slate-200 bg-white p-5 shadow-sm transition-all hover:-translate-y-0.5 hover:border-sky-300 hover:shadow-md"><div className="flex flex-wrap items-start justify-between gap-3"><div className="min-w-0"><div className="flex flex-wrap items-center gap-2"><h3 className="font-heading text-base font-semibold text-navy">{c.title}</h3><ComplaintStatusBadge status={c.status} /><PriorityBadge priority={c.priority} /></div><p className="mt-1.5 line-clamp-2 text-sm text-slate-600">{c.description}</p></div><span className="shrink-0 font-mono text-xs text-slate-500">{c.complaint_code}</span></div><div className="mt-3 flex flex-wrap gap-x-5 gap-y-1 text-xs text-slate-500"><span>{c.category}</span><span>{c.location_name}</span><span>Filed {fmtDate(c.created_at)}</span><span>{c.department_name??"Awaiting assignment"}</span></div></Link>)}</div>
      )}
      {list.data&&<Pagination page={page} pageSize={list.data.page_size} total={list.data.total} onPage={setPage} />}
    </div>
  );
}
