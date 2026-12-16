import { useState } from "react";
import { Link, useParams } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, CheckCircle2, MapPin, ShieldAlert, XCircle } from "lucide-react";
import { toast } from "sonner";
import { apiGet, apiPost, errorMessage } from "@/lib/api";
import { useMe } from "@/hooks/useMe";
import type { Complaint, Department, User } from "@/lib/types";
import { fmtDate, fmtDateTime, titleCase } from "@/lib/format";
import { ComplaintStatusBadge, EmptyState, KV, PageHeader, Panel, Pill, PriorityBadge, Skeleton } from "@/components/civic";
import { RemoveComplaintPanel } from "@/components/ComplaintRemoval";
import { ImageUploader } from "@/components/widgets";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import type { StoredFile } from "@/lib/types";

export default function ComplaintDetail() {
  const { id } = useParams();
  const { me, isAdmin, isOfficial, isSignedIn } = useMe();
  const qc = useQueryClient();
  const q = useQuery({queryKey:["complaint",id],queryFn:()=>apiGet<Complaint>(`/complaints/${id}`),enabled:Boolean(id)});
  const depts = useQuery({queryKey:["departments"],queryFn:()=>apiGet<Department[]>("/departments?page_size=100"),staleTime:300_000});
  const officials = useQuery({queryKey:["users"],queryFn:async()=>{const r=await apiGet<{users:User[]}>("/users");return r.users;},staleTime:120_000,enabled:isAdmin});
  const [comment,setComment]=useState("");
  const [note,setNote]=useState("");
  const [status,setStatus]=useState("");
  const [dept,setDept]=useState("");
  const [official,setOfficial]=useState("");
  const [files,setFiles]=useState<StoredFile[]>([]);

  const invalidate=()=>{qc.invalidateQueries({queryKey:["complaint",id]});qc.invalidateQueries({queryKey:["complaints"]});qc.invalidateQueries({queryKey:["dashboard"]});};
  const commentMut=useMutation({mutationFn:()=>apiPost(`/complaints/${id}/comments`,{comment}),onSuccess:()=>{setComment("");invalidate();toast.success("Comment posted");},onError:e=>toast.error(errorMessage(e))});
  const statusMut=useMutation({mutationFn:()=>apiPost(`/complaints/${id}/status`,{status,note:note||null,resolution_note:status==="resolved"?note||null:null}),onSuccess:()=>{setStatus("");setNote("");invalidate();toast.success("Status updated");},onError:e=>toast.error(errorMessage(e))});
  const assignMut=useMutation({mutationFn:()=>apiPost(`/complaints/${id}/assign`,{department_id:dept,official_id:official||null}),onSuccess:()=>{invalidate();toast.success("Assigned");},onError:e=>toast.error(errorMessage(e))});
  const verifyMut=useMutation({mutationFn:(verdict:"verified"|"not_resolved")=>apiPost(`/complaints/${id}/verify`,{verdict,feedback:note||null}),onSuccess:()=>{setNote("");invalidate();toast.success("Feedback recorded");},onError:e=>toast.error(errorMessage(e))});
  const imageMut=useMutation({mutationFn:(fileId:string)=>apiPost(`/complaints/${id}/images?file_id=${fileId}&image_type=${me?.user_id===q.data?.user_id?"evidence":"resolution"}`),onSuccess:()=>{setFiles([]);invalidate();toast.success("Photo attached");},onError:e=>toast.error(errorMessage(e))});

  if(q.isLoading) return <Skeleton className="h-96" />;
  if(!q.data) return <EmptyState title="Complaint not found" action={<Link to="/complaints" className="text-sm font-semibold text-sky-civic">Back to complaints →</Link>} />;
  const c=q.data;
  const canAssign=isAdmin && (c.status==="submitted"||c.status==="under_review");
  const canStatus=isAdmin || (isOfficial && me?.department_id===c.department_id);
  const isOwner=isSignedIn && me?.user_id===c.user_id;
  return (
    <div className="animate-rise">
      <Link to="/complaints" className="mb-4 inline-flex items-center gap-1 text-sm font-medium text-slate-500"><ArrowLeft className="size-4" />All complaints</Link>
      <PageHeader title={c.title} subtitle={<span className="flex flex-wrap items-center gap-2"><span className="font-mono text-xs text-slate-500">{c.complaint_code}</span><ComplaintStatusBadge status={c.status} /><PriorityBadge priority={c.priority} /><Pill tone="slate">{c.category}</Pill></span>} actions={c.status==="resolved"&&isOwner?<div className="flex gap-2"><Button size="sm" variant="outline" data-testid="verify-resolved" onClick={()=>verifyMut.mutate("verified")}><CheckCircle2 className="size-4" />Confirm fixed</Button><Button size="sm" variant="destructive" data-testid="reject-resolved" onClick={()=>verifyMut.mutate("not_resolved")}><XCircle className="size-4" />Not resolved</Button></div>:undefined} />
      <div className="grid gap-5 lg:grid-cols-3">
        <div className="space-y-5 lg:col-span-2">
          <Panel title="Description"><p className="whitespace-pre-wrap text-sm leading-relaxed text-slate-700">{c.description}</p><div className="mt-4 flex flex-wrap gap-x-6 gap-y-1 text-xs text-slate-500"><span className="flex items-center gap-1"><MapPin className="size-3.5" />{c.location_name}</span><span>Filed {fmtDate(c.created_at)} by {c.reporter_name??"Anonymous"}</span>{c.ward&&<span>Ward: {c.ward}</span>}</div></Panel>
          {(c.images?.length??0)>0&&<Panel title="Photos"><div className="grid grid-cols-2 gap-2 sm:grid-cols-3">{c.images?.map(i=>i.url&&<a key={i.id} href={i.url} target="_blank" rel="noreferrer"><img src={i.url} alt={i.image_type} className="aspect-square w-full rounded-lg object-cover" /></a>)}</div></Panel>}
          {isSignedIn&&<Panel title="Add a photo"><ImageUploader files={files} onChange={setFiles} max={4} testId="complaint-detail-uploader" />{files.length>0&&<Button size="sm" className="mt-3" disabled={imageMut.isPending} onClick={()=>imageMut.mutate(files[0].id)}>Attach first photo</Button>}</Panel>}
          <Panel title={`Status history (${c.history?.length??0})`} testId="complaint-history"><ol className="space-y-3">{c.history?.map(h=><li key={h.id} className="flex gap-3"><span className="mt-1.5 size-2 shrink-0 rounded-full bg-sky-civic" /><div><p className="text-sm font-medium text-slate-800">{titleCase(h.new_status)}{h.note?` — ${h.note}`:""}</p><p className="text-xs text-slate-500">{fmtDateTime(h.created_at)}</p></div></li>)}</ol></Panel>
          <Panel title={`Discussion (${c.comments?.length??0})`} testId="complaint-comments">
            <div className="space-y-3">{c.comments?.length?c.comments.map(m=><div key={m.id} className="rounded-lg bg-slate-50 px-3 py-2"><p className="text-sm text-slate-800">{m.comment}</p><p className="mt-1 text-xs text-slate-500">{m.author_name??"User"} · {m.author_role} · {fmtDateTime(m.created_at)}</p></div>):<p className="text-sm text-slate-500">No comments yet.</p>}</div>
            {isSignedIn&&<form className="mt-4 flex gap-2" onSubmit={e=>{e.preventDefault();if(comment.trim())commentMut.mutate();}}><Input value={comment} onChange={e=>setComment(e.target.value)} placeholder="Add a comment…" data-testid="comment-input" /><Button type="submit" disabled={commentMut.isPending||!comment.trim()}>Post</Button></form>}
          </Panel>
        </div>
        <div className="space-y-5">
          <Panel title="Details"><div className="divide-y divide-slate-100"><KV k="Filed" v={fmtDateTime(c.created_at)} /><KV k="Category" v={String(c.category)} /><KV k="Priority source" v={c.priority_source==="ai"?"AI suggestion (human reviewed)":"Administrator override"} /><KV k="Department" v={c.department_name??"Awaiting assignment"} /><KV k="Official" v={c.assigned_official_name??"Not assigned"} /><KV k="Ward" v={c.ward??"—"} />{c.resolved_at&&<KV k="Resolved" v={fmtDateTime(c.resolved_at)} />}</div>{c.resolution_note&&<div className="mt-3 rounded-lg bg-emerald-50 p-3 text-sm text-emerald-900"><span className="font-semibold">Resolution note: </span>{c.resolution_note}</div>}</Panel>
          {canAssign&&<Panel title="Assign complaint" testId="assign-panel"><div className="space-y-3"><label className="block text-xs font-semibold text-slate-600">Department<select value={dept} onChange={e=>setDept(e.target.value)} className="mt-1 h-9 w-full rounded-md border border-slate-200 bg-white px-2 text-sm" data-testid="assign-department"><option value="">Select…</option>{(depts.data??[]).map(d=><option key={d.id} value={d.id}>{d.name}</option>)}</select></label><label className="block text-xs font-semibold text-slate-600">Official (optional)<select value={official} onChange={e=>setOfficial(e.target.value)} className="mt-1 h-9 w-full rounded-md border border-slate-200 bg-white px-2 text-sm" data-testid="assign-official"><option value="">Unassigned</option>{(officials.data??[]).filter(u=>u.role==="official"&&(!dept||u.department_id===dept)).map(u=><option key={u.user_id} value={u.user_id}>{u.full_name||u.email}</option>)}</select></label><Button size="sm" className="w-full" disabled={!dept||assignMut.isPending} onClick={()=>assignMut.mutate()} data-testid="assign-submit">Assign</Button></div></Panel>}
          {canStatus&&<Panel title="Change status" testId="status-panel"><div className="space-y-3"><label className="block text-xs font-semibold text-slate-600">New status<select value={status} onChange={e=>setStatus(e.target.value)} className="mt-1 h-9 w-full rounded-md border border-slate-200 bg-white px-2 text-sm" data-testid="status-select"><option value="">Select…</option>{["under_review","assigned","in_progress","resolved","rejected"].map(s=><option key={s} value={s}>{titleCase(s)}</option>)}</select></label><Textarea rows={2} value={note} onChange={e=>setNote(e.target.value)} placeholder="Note / resolution note (required to resolve)" data-testid="status-note" /><Button size="sm" className="w-full" disabled={!status||statusMut.isPending||(status==="resolved"&&!note.trim())} onClick={()=>statusMut.mutate()} data-testid="status-submit">Update status</Button>{!isAdmin&&<p className="text-xs text-slate-500">Officials may only advance assigned complaints from assigned → in progress → resolved.</p>}</div></Panel>}
          {isAdmin&&<RemoveComplaintPanel id={c.id} code={c.complaint_code} />}
          <Panel title="Map location"><p className="text-sm font-mono text-slate-700">{c.latitude.toFixed(5)}, {c.longitude.toFixed(5)}</p><Link to="/map" className="mt-2 inline-block text-sm font-semibold text-sky-civic">View on map →</Link></Panel>
          <div className="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900"><ShieldAlert className="mt-0.5 size-4 shrink-0" /><p><span className="font-semibold">If there is immediate danger</span> (fire, crime, medical emergency, live wire), call 112 — complaints here are not monitored in real time.</p></div>
        </div>
      </div>
    </div>
  );
}
