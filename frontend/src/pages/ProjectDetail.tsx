import { useState } from "react";
import { Link, useParams } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, Building2, ExternalLink, MapPin, Pencil, Plus } from "lucide-react";
import { toast } from "sonner";
import { apiGet, apiPost, errorMessage } from "@/lib/api";
import type { Project } from "@/lib/types";
import { fmtDate, fmtDateTime, inr, titleCase } from "@/lib/format";
import { useMe } from "@/hooks/useMe";
import { ComplaintStatusBadge, EmptyState, KV, PageHeader, Panel, ProgressBar, Skeleton } from "@/components/civic";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { ImageUploader } from "@/components/widgets";
import type { StoredFile } from "@/lib/types";

function BudgetTab({ p }: { p: Project }) {
  const { isAdmin } = useMe();
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const [type, setType] = useState<"sanctioned"|"revised"|"expenditure">("expenditure");
  const [amount, setAmount] = useState("");
  const [notes, setNotes] = useState("");
  const [url, setUrl] = useState("");
  const add = useMutation({ mutationFn: () => apiPost(`/projects/${p.id}/budgets`, { budget_type:type, amount:Number(amount), notes:notes||null, source_document_url:url||null }), onSuccess:()=>{toast.success("Budget record added");qc.invalidateQueries({queryKey:["project",p.id]});setOpen(false);setAmount("");setNotes("");setUrl("");}, onError:e=>toast.error(errorMessage(e)) });
  return (
    <Panel title="Budget ledger" testId="budget-ledger" action={isAdmin?<Button size="sm" onClick={()=>setOpen(v=>!v)} data-testid="add-budget-button"><Plus className="size-4" />Add record</Button>:undefined}>
      {open && <form className="mb-4 grid gap-3 rounded-lg border border-slate-200 bg-slate-50 p-4 sm:grid-cols-2" onSubmit={e=>{e.preventDefault();add.mutate();}}>
        <label className="text-xs font-semibold text-slate-600">Type<select value={type} onChange={e=>setType(e.target.value as typeof type)} className="mt-1 h-9 w-full rounded-md border border-slate-200 bg-white px-2 text-sm"><option value="sanctioned">Sanctioned</option><option value="revised">Revised</option><option value="expenditure">Reported expenditure</option></select></label>
        <label className="text-xs font-semibold text-slate-600">Amount (₹)<Input type="number" min="1" step="0.01" value={amount} onChange={e=>setAmount(e.target.value)} required className="mt-1" data-testid="budget-amount" /></label>
        <label className="text-xs font-semibold text-slate-600 sm:col-span-2">Notes<Input value={notes} onChange={e=>setNotes(e.target.value)} className="mt-1" /></label>
        <label className="text-xs font-semibold text-slate-600 sm:col-span-2">Source document URL<Input value={url} onChange={e=>setUrl(e.target.value)} className="mt-1" /></label>
        <div className="sm:col-span-2"><Button type="submit" size="sm" disabled={add.isPending||!amount}>{add.isPending?"Saving…":"Save record"}</Button></div>
      </form>}
      <div className="grid gap-3 sm:grid-cols-3">
        <div className="rounded-lg bg-slate-50 p-3"><p className="text-xs text-slate-500">Sanctioned</p><p className="font-mono text-lg font-semibold" data-testid="sanctioned-budget">{inr(p.sanctioned_budget)}</p></div>
        <div className="rounded-lg bg-slate-50 p-3"><p className="text-xs text-slate-500">Active budget</p><p className="font-mono text-lg font-semibold" data-testid="active-budget">{inr(p.active_budget)}</p></div>
        <div className="rounded-lg bg-slate-50 p-3"><p className="text-xs text-slate-500">Reported spend</p><p className="font-mono text-lg font-semibold" data-testid="reported-expenditure">{inr(p.reported_expenditure)}</p><p className="text-xs text-slate-500">{p.utilization}% utilized</p></div>
      </div>
      <div className="mt-4 divide-y divide-slate-100">{p.budgets?.length ? p.budgets.map(b=><div key={b.id} className="flex flex-wrap items-center justify-between gap-2 py-3 text-sm"><div><p className="font-medium">{titleCase(b.budget_type)} · <span className="font-mono">{inr(b.amount)}</span></p><p className="text-xs text-slate-500">{fmtDateTime(b.recorded_at)}{b.notes?` · ${b.notes}`:""}</p></div>{b.source_document_url&&<a href={b.source_document_url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-xs font-semibold text-sky-civic">Source <ExternalLink className="size-3" /></a>}</div>) : <p className="py-4 text-sm text-slate-500">No budget records yet.</p>}</div>
      <p className="mt-3 text-xs text-slate-400">Reported expenditure is administrator-entered and not independently audited. Figures are demo data.</p>
    </Panel>
  );
}

export default function ProjectDetail() {
  const { id: projectId } = useParams();
  const { isAdmin, isOfficial, me } = useMe();
  const qc = useQueryClient();
  const q = useQuery({ queryKey:["project",projectId], queryFn:()=>apiGet<Project>(`/projects/${projectId}`), enabled:Boolean(projectId) });
  const [files, setFiles] = useState<StoredFile[]>([]);
  const [updateText, setUpdateText] = useState("");
  const [progress, setProgress] = useState("");
  const canUpdate = isAdmin || (isOfficial && me?.department_id === q.data?.department_id);

  const addUpdate = useMutation({ mutationFn:()=>apiPost(`/projects/${projectId}/updates`,{update_text:updateText,progress:progress===""?null:Number(progress),update_type:"note"}), onSuccess:()=>{toast.success("Update posted");setUpdateText("");qc.invalidateQueries({queryKey:["project",projectId]});}, onError:e=>toast.error(errorMessage(e)) });
  const addImage = useMutation({ mutationFn:(fileId:string)=>apiPost(`/projects/${projectId}/images?file_id=${fileId}&phase=during`), onSuccess:()=>{toast.success("Photo added");setFiles([]);qc.invalidateQueries({queryKey:["project",projectId]});}, onError:e=>toast.error(errorMessage(e)) });

  if (q.isLoading) return <Skeleton className="h-96" />;
  if (!q.data) return <EmptyState title="Project not found" action={<Link to="/projects" className="text-sm font-semibold text-sky-civic">Back to projects →</Link>} />;
  const p = q.data;
  return (
    <div className="animate-rise">
      <Link to="/projects" className="mb-4 inline-flex items-center gap-1 text-sm font-medium text-slate-500 hover:text-navy"><ArrowLeft className="size-4" />All projects</Link>
      <PageHeader title={p.name} subtitle={<span className="flex flex-wrap items-center gap-3"><span className="inline-flex items-center gap-1"><MapPin className="size-4" />{p.location_name}</span><span className="inline-flex items-center gap-1"><Building2 className="size-4" />{p.department_name ?? "Unassigned"}</span></span>} actions={<div className="flex gap-2">{isAdmin&&<Link to={`/projects/${p.id}/edit`}><Button size="sm" variant="outline" data-testid="edit-project-button"><Pencil className="size-4" />Edit</Button></Link>}</div>} />
      <div className="grid gap-5 lg:grid-cols-3">
        <div className="space-y-5 lg:col-span-2">
          <Panel title="Overview">
            <p className="text-sm leading-relaxed text-slate-700">{p.description ?? "No description provided."}</p>
            <div className="mt-5"><div className="flex justify-between text-xs font-medium text-slate-600"><span>Physical progress</span><span className="font-mono text-base font-bold text-navy">{p.progress}%</span></div><ProgressBar value={p.progress} /></div>
            <div className="mt-5 grid gap-x-8 sm:grid-cols-2"><KV k="Status" v={titleCase(p.status)} testId="project-status" /><KV k="Category" v={p.category ?? "—"} /><KV k="Start date" v={fmtDate(p.start_date)} /><KV k="Expected completion" v={fmtDate(p.expected_end_date)} /><KV k="Actual completion" v={fmtDate(p.actual_end_date)} /><KV k="Contractor" v={p.contractor_name ?? "—"} /></div>
          </Panel>
          {canUpdate && <Panel title="Post a progress update" testId="project-update-form"><form className="space-y-3" onSubmit={e=>{e.preventDefault();if(updateText.trim().length>=3)addUpdate.mutate();}}><Textarea rows={3} value={updateText} onChange={e=>setUpdateText(e.target.value)} minLength={3} required placeholder="What changed on site?" data-testid="project-update-text" /><div className="flex flex-wrap items-center gap-3"><label className="text-xs font-semibold text-slate-600">Progress %<Input type="number" min={0} max={100} value={progress} onChange={e=>setProgress(e.target.value)} className="ml-2 w-24" data-testid="project-update-progress" /></label><Button type="submit" size="sm" disabled={addUpdate.isPending||updateText.trim().length<3}>Post update</Button></div></form></Panel>}
          <Panel title="Progress updates" testId="project-updates"><div className="divide-y divide-slate-100">{p.updates?.length ? p.updates.map(u=><div key={u.id} className="py-3"><p className="text-sm text-slate-800">{u.update_text}</p><p className="mt-1 text-xs text-slate-500">{fmtDateTime(u.created_at)} · {titleCase(u.update_type)}{u.progress!=null?` · ${u.progress}%`:""}</p></div>) : <p className="py-3 text-sm text-slate-500">No updates posted yet.</p>}</div></Panel>
          <BudgetTab p={p} />
        </div>
        <div className="space-y-5">
          <Panel title="Photos" testId="project-photos">
            <div className="grid grid-cols-2 gap-2">{p.images?.map(i=>i.url?<a key={i.id} href={i.url} target="_blank" rel="noreferrer"><img src={i.url} alt={i.caption??"Project photo"} className="aspect-square w-full rounded-lg object-cover" /></a>:null)}</div>
            {canUpdate && <div className="mt-4"><ImageUploader files={files} onChange={setFiles} max={4} testId="project-photo-uploader" />{files.length>0&&<Button size="sm" className="mt-3 w-full" disabled={addImage.isPending} onClick={()=>addImage.mutate(files[0].id)}>Add first photo</Button>}</div>}
          </Panel>
          <Panel title={`Linked complaints (${p.linked_complaints?.length ?? 0})`} testId="linked-complaints">
            {p.linked_complaints?.length ? p.linked_complaints.map(c=><Link key={c.id} to={`/complaints/${c.id}`} className="block border-b border-slate-100 py-2 last:border-0"><p className="truncate text-sm font-medium">{c.title}</p><p className="text-xs text-slate-500"><span className="font-mono">{c.complaint_code}</span> · {c.category}</p><ComplaintStatusBadge status={c.status} /></Link>) : <p className="text-sm text-slate-500">No complaints linked to this project.</p>}
          </Panel>
          <Panel title="Location"><p className="text-sm text-slate-700">{p.latitude.toFixed(5)}, {p.longitude.toFixed(5)}</p><Link to="/map" className="mt-2 inline-block text-sm font-semibold text-sky-civic">View on map →</Link></Panel>
        </div>
      </div>
    </div>
  );
}
