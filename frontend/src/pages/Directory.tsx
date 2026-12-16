import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link, useParams } from "react-router-dom";
import { ArrowLeft, Briefcase, Building2, Mail, MapPin, Phone, Search } from "lucide-react";
import { useMe } from "@/hooks/useMe";
import { apiGet, apiPost, errorMessage } from "@/lib/api";
import type { Department, Contractor, Paginated, Project } from "@/lib/types";
import { fmtDate, inrCompact } from "@/lib/format";
import { EmptyState, KV, PageHeader, Panel, Pill, Skeleton } from "@/components/civic";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { toast } from "sonner";

export function Departments() {
  const { isAdmin } = useMe();
  const [q, setQ] = useState("");
  const list = useQuery({ queryKey:["departments"], queryFn:()=>apiGet<Department[]>("/departments?page_size=100"), staleTime:120_000 });
  const [formOpen,setFormOpen]=useState(false);
  const [form,setForm]=useState({name:"",code:"",description:"",head_official:"",email:"",phone:""});
  const qc = useQueryClient();
  const save = useMutation({
    mutationFn: () => apiPost("/departments", form),
    onSuccess: () => {
      toast.success("Department added");
      qc.invalidateQueries({ queryKey: ["departments"] });
      setFormOpen(false);
      setForm({name:"",code:"",description:"",head_official:"",email:"",phone:""});
    },
    onError: (e) => toast.error(errorMessage(e)),
  });
  const items=(list.data??[]).filter(d=>`${d.name} ${d.code} ${d.description??""}`.toLowerCase().includes(q.toLowerCase()));
  return (
    <div className="animate-rise">
      <PageHeader title="Departments" subtitle="The city departments responsible for public works and complaint resolution." actions={isAdmin?<Button size="sm" onClick={()=>setFormOpen(v=>!v)} data-testid="new-department-button">Add department</Button>:undefined} />
      {formOpen&&<Panel title="New department" className="mb-5"><form className="grid gap-3 sm:grid-cols-2" onSubmit={e=>{e.preventDefault();save.mutate();}}><Input placeholder="Name" required value={form.name} onChange={e=>setForm({...form,name:e.target.value})} /><Input placeholder="Code (e.g. MC-ROAD)" required value={form.code} onChange={e=>setForm({...form,code:e.target.value})} /><Input placeholder="Head official" value={form.head_official} onChange={e=>setForm({...form,head_official:e.target.value})} /><Input placeholder="Phone" value={form.phone} onChange={e=>setForm({...form,phone:e.target.value})} /><Input placeholder="Email" type="email" value={form.email} onChange={e=>setForm({...form,email:e.target.value})} /><Textarea placeholder="Description" rows={2} className="sm:col-span-2" value={form.description} onChange={e=>setForm({...form,description:e.target.value})} /><Button type="submit" size="sm" className="sm:col-span-2" disabled={save.isPending}>Save department</Button></form></Panel>}
      <label className="relative mb-5 block max-w-sm"><Search className="absolute top-1/2 left-3 size-4 -translate-y-1/2 text-slate-400" /><input value={q} onChange={e=>setQ(e.target.value)} placeholder="Search departments..." data-testid="department-search" className="h-10 w-full rounded-lg border border-slate-200 bg-white pr-3 pl-9 text-sm" /></label>
      {list.isLoading?<Skeleton className="h-64" />:items.length===0?<EmptyState title="No departments found" />:(
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3" data-testid="departments-grid">{items.map(d=><Link key={d.id} to={`/departments/${d.id}`} data-testid={`department-card-${d.id}`} className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm transition-all hover:-translate-y-0.5 hover:border-sky-300 hover:shadow-md"><div className="flex items-start justify-between"><span className="grid size-10 place-items-center rounded-lg bg-navy text-white"><Building2 className="size-5" /></span><Pill tone="blue">{d.code}</Pill></div><h3 className="mt-4 font-heading text-lg font-semibold text-navy">{d.name}</h3><p className="mt-1 line-clamp-2 text-sm text-slate-600">{d.description ?? "No description provided."}</p><div className="mt-4 grid grid-cols-3 gap-2 border-t border-slate-100 pt-3 text-center"><div><p className="font-mono text-lg font-bold text-navy">{d.project_count}</p><p className="text-[11px] text-slate-500">Projects</p></div><div><p className="font-mono text-lg font-bold text-orange-600">{d.open_complaints}</p><p className="text-[11px] text-slate-500">Open</p></div><div><p className="font-mono text-lg font-bold text-emerald-700">{inrCompact(d.total_budget)}</p><p className="text-[11px] text-slate-500">Budget</p></div></div></Link>)}</div>
      )}
    </div>
  );
}

export function DepartmentDetail() {
  const { id } = useParams();
  const q = useQuery({queryKey:["department",id],queryFn:()=>apiGet<Department>(`/departments/${id}`),enabled:Boolean(id)});
  const projects = useQuery({queryKey:["department-projects",id],queryFn:()=>apiGet<Paginated<Project>>(`/projects?department_id=${id}&page_size=48`),enabled:Boolean(id)});
  const d=q.data;
  return (
    <div className="animate-rise">
      <Link to="/departments" className="mb-4 inline-flex items-center gap-1 text-sm font-medium text-slate-500"><ArrowLeft className="size-4" />All departments</Link>
      {q.isLoading?<Skeleton className="h-64" />:!d?<EmptyState title="Department not found" />:(
        <>
          <PageHeader title={d.name} subtitle={<span className="flex items-center gap-2"><Pill tone="blue">{d.code}</Pill>{d.head_official?`Head: ${d.head_official}`:""}</span>} />
          <div className="grid gap-6 lg:grid-cols-3">
            <div className="space-y-5 lg:col-span-2">
              <Panel title="About"><p className="text-sm leading-relaxed text-slate-700">{d.description ?? "No description provided."}</p></Panel>
              <Panel title={`Projects (${projects.data?.total ?? 0})`} testId="department-projects">{projects.data?.items.length?projects.data.items.map(p=><Link key={p.id} to={`/projects/${p.id}`} className="block border-b border-slate-100 py-3 last:border-0"><p className="text-sm font-medium">{p.name}</p><p className="text-xs text-slate-500">{p.location_name} · {p.progress}% · {p.status}</p></Link>):<p className="text-sm text-slate-500">No projects for this department.</p>}</Panel>
            </div>
            <Panel title="Contact &amp; stats"><div className="divide-y divide-slate-100"><KV k="Projects" v={d.project_count} /><KV k="Open complaints" v={d.open_complaints} /><KV k="Total budget" v={inrCompact(d.total_budget)} /><KV k="Head official" v={d.head_official ?? "—"} /><KV k="Email" v={d.email ?? "—"} /><KV k="Phone" v={d.phone ?? "—"} /><KV k="Added" v={fmtDate(d.created_at)} /></div></Panel>
          </div>
        </>
      )}
    </div>
  );
}

export function Contractors() {
  const { isAdmin } = useMe();
  const [q,setQ]=useState("");
  const list=useQuery({queryKey:["contractors"],queryFn:()=>apiGet<Contractor[]>("/contractors?page_size=100"),staleTime:120_000});
  const items=(list.data??[]).filter(c=>`${c.name} ${c.registration_no??""}`.toLowerCase().includes(q.toLowerCase()));
  return (
    <div className="animate-rise">
      <PageHeader title="Contractors" subtitle="Organisations delivering public infrastructure projects." />
      <label className="relative mb-5 block max-w-sm"><Search className="absolute top-1/2 left-3 size-4 -translate-y-1/2 text-slate-400" /><input value={q} onChange={e=>setQ(e.target.value)} placeholder="Search contractors..." data-testid="contractor-search" className="h-10 w-full rounded-lg border border-slate-200 bg-white pr-3 pl-9 text-sm" /></label>
      {list.isLoading?<Skeleton className="h-64" />:items.length===0?<EmptyState title="No contractors found" />:(
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3" data-testid="contractors-grid">{items.map(c=><div key={c.id} className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm"><div className="flex items-start justify-between"><span className="grid size-10 place-items-center rounded-lg bg-navy-soft text-white"><Briefcase className="size-5" /></span>{c.blacklisted?<Pill tone="red">Blacklisted</Pill>:<Pill tone="green">Active</Pill>}</div><h3 className="mt-4 font-heading text-lg font-semibold text-navy">{c.name}</h3><p className="text-xs text-slate-500">{c.registration_no ?? "No registration no."}</p><div className="mt-4 space-y-1.5 text-xs text-slate-600">{c.contact_person&&<p className="flex items-center gap-2"><Briefcase className="size-3.5" />{c.contact_person}</p>}{c.phone&&<p className="flex items-center gap-2"><Phone className="size-3.5" />{c.phone}</p>}{c.email&&<p className="flex items-center gap-2"><Mail className="size-3.5" />{c.email}</p>}{c.address&&<p className="flex items-start gap-2"><MapPin className="mt-0.5 size-3.5 shrink-0" />{c.address}</p>}</div><div className="mt-4 grid grid-cols-3 gap-2 border-t border-slate-100 pt-3 text-center"><div><p className="font-mono text-lg font-bold">{c.project_count}</p><p className="text-[11px] text-slate-500">Projects</p></div><div><p className="font-mono text-lg font-bold">{c.rating??"—"}</p><p className="text-[11px] text-slate-500">Rating</p></div><div><p className="font-mono text-lg font-bold">{inrCompact(c.total_value)}</p><p className="text-[11px] text-slate-500">Value</p></div></div></div>)}</div>
      )}
      {isAdmin&&<p className="mt-5 text-xs text-slate-400">Admin: contractor records are managed via seed scripts or the API.</p>}
    </div>
  );
}

