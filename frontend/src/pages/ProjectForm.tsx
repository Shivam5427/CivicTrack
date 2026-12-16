import { useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft } from "lucide-react";
import { toast } from "sonner";
import { apiGet, apiPatch, apiPost, errorMessage } from "@/lib/api";
import type { Department, Project, Contractor, Paginated } from "@/lib/types";
import { CITY_CENTER } from "@/lib/format";
import MapView from "@/components/Mapview";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Field, PageHeader, Panel } from "@/components/civic";

const empty = { name:"", description:"", category:"", location_name:"", latitude:String(CITY_CENTER[0]), longitude:String(CITY_CENTER[1]), department_id:"", contractor_id:"", sanctioned_budget:"0", start_date:"", expected_end_date:"", status:"proposed", progress:"0" };

export default function ProjectForm() {
  const { id } = useParams();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const [form, setForm] = useState<Record<string,string>>({ ...empty });
  const [loaded, setLoaded] = useState(false);
  const depts = useQuery({ queryKey:["departments"], queryFn:()=>apiGet<Paginated<Department>>("/departments?page_size=100"), staleTime:300_000 });
  const contractors = useQuery({ queryKey:["contractors"], queryFn:()=>apiGet<Paginated<Contractor>>("/contractors?page_size=100"), staleTime:300_000 });

  useQuery({ queryKey:["project-form",id], enabled:Boolean(id), queryFn:async()=>{ const p=await apiGet<Project>(`/projects/${id}`); setForm({ name:p.name, description:p.description??"", category:p.category??"", location_name:p.location_name, latitude:String(p.latitude), longitude:String(p.longitude), department_id:p.department_id??"", contractor_id:p.contractor_id??"", sanctioned_budget:String(p.sanctioned_budget), start_date:p.start_date??"", expected_end_date:p.expected_end_date??"", status:p.status, progress:String(p.progress) }); setLoaded(true); return p; } });

  const save = useMutation({
    mutationFn:()=> {
      const body = { ...form, latitude:Number(form.latitude), longitude:Number(form.longitude), sanctioned_budget:Number(form.sanctioned_budget), progress:Number(form.progress), department_id:form.department_id||null, contractor_id:form.contractor_id||null, start_date:form.start_date||null, expected_end_date:form.expected_end_date||null };
      return id ? apiPatch<Project>(`/projects/${id}`, body) : apiPost<Project>("/projects", body);
    },
    onSuccess:(p)=>{toast.success(id?"Project updated":"Project created");qc.invalidateQueries({queryKey:["projects"]});navigate(`/projects/${p.id}`);},
    onError:e=>toast.error(errorMessage(e)),
  });

  if (id && !loaded) return <p className="text-sm text-slate-500">Loading project…</p>;
  const set = (k:string,v:string)=>setForm(f=>({...f,[k]:v}));
  const deptList = Array.isArray(depts.data) ? depts.data : depts.data?.items ?? [];
  const contractorList = Array.isArray(contractors.data) ? contractors.data : contractors.data?.items ?? [];

  return (
    <div className="animate-rise">
      <button onClick={()=>navigate(-1)} className="mb-4 inline-flex items-center gap-1 text-sm font-medium text-slate-500 hover:text-navy"><ArrowLeft className="size-4" />Back</button>
      <PageHeader title={id?"Edit project":"New project"} subtitle="All fields marked with * are required. Demo data only." />
      <form onSubmit={e=>{e.preventDefault();save.mutate();}} className="grid gap-5 lg:grid-cols-3">
        <Panel title="Project details" className="lg:col-span-2" testId="project-form">
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Project name *"><Input value={form.name} onChange={e=>set("name",e.target.value)} minLength={3} required data-testid="project-name" /></Field>
            <Field label="Category"><Input value={form.category} onChange={e=>set("category",e.target.value)} placeholder="e.g. Roads" /></Field>
            <Field label="Location name *" className="sm:col-span-2"><Input value={form.location_name} onChange={e=>set("location_name",e.target.value)} minLength={2} required data-testid="project-location" /></Field>
            <Field label="Description" hint="Briefly describe scope and expected outcomes."><Textarea rows={4} value={form.description} onChange={e=>set("description",e.target.value)} /></Field>
            <div className="space-y-4">
              <Field label="Responsible department"><select value={form.department_id} onChange={e=>set("department_id",e.target.value)} className="h-9 w-full rounded-md border border-slate-200 bg-white px-2 text-sm"><option value="">— Unassigned —</option>{deptList.map(d=><option key={d.id} value={d.id}>{d.name}</option>)}</select></Field>
              <Field label="Contractor"><select value={form.contractor_id} onChange={e=>set("contractor_id",e.target.value)} className="h-9 w-full rounded-md border border-slate-200 bg-white px-2 text-sm"><option value="">— None —</option>{contractorList.map(c=><option key={c.id} value={c.id}>{c.name}</option>)}</select></Field>
            </div>
          </div>
        </Panel>
        <div className="space-y-5">
          <Panel title="Budget &amp; schedule">
            <div className="space-y-4">
              <Field label="Sanctioned budget (₹)"><Input type="number" min={0} step="0.01" value={form.sanctioned_budget} onChange={e=>set("sanctioned_budget",e.target.value)} data-testid="project-budget" /></Field>
              <Field label="Start date"><Input type="date" value={form.start_date} onChange={e=>set("start_date",e.target.value)} /></Field>
              <Field label="Expected completion"><Input type="date" value={form.expected_end_date} onChange={e=>set("expected_end_date",e.target.value)} /></Field>
              <Field label="Status"><select value={form.status} onChange={e=>set("status",e.target.value)} className="h-9 w-full rounded-md border border-slate-200 bg-white px-2 text-sm">{["proposed","approved","in_progress","delayed","completed","cancelled"].map(s=><option key={s} value={s}>{s.replaceAll("_"," ")}</option>)}</select></Field>
              <Field label="Progress %"><Input type="number" min={0} max={100} value={form.progress} onChange={e=>set("progress",e.target.value)} /></Field>
            </div>
          </Panel>
          <Panel title="Map location" hint="Click the map to set a pin.">
            <MapView markers={[{id:"draft",lat:Number(form.latitude),lng:Number(form.longitude),color:"#0284c7",kind:"project",popupHtml:"Project site"}]} center={[Number(form.latitude)||CITY_CENTER[0],Number(form.longitude)||CITY_CENTER[1]]} height={260} onPick={(lat,lng)=>{set("latitude",String(lat));set("longitude",String(lng));}} picked={[Number(form.latitude),Number(form.longitude)]} testId="project-form-map" />
            <div className="mt-3 grid grid-cols-2 gap-2"><Field label="Latitude"><Input value={form.latitude} onChange={e=>set("latitude",e.target.value)} data-testid="project-latitude" /></Field><Field label="Longitude"><Input value={form.longitude} onChange={e=>set("longitude",e.target.value)} data-testid="project-longitude" /></Field></div>
          </Panel>
          <div className="flex gap-2"><Button type="submit" disabled={save.isPending} data-testid="project-save" className="flex-1">{save.isPending?"Saving…":id?"Save changes":"Create project"}</Button><Button type="button" variant="outline" onClick={()=>navigate(-1)}>Cancel</Button></div>
        </div>
      </form>
    </div>
  );
}
