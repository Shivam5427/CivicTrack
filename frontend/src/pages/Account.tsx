import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { useAuth, useUser } from "@clerk/react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useMe } from "@/hooks/useMe";
import { apiPatch, errorMessage } from "@/lib/api";
import type { Me } from "@/lib/types";
import { fmtDate } from "@/lib/format";
import { KV, PageHeader, Panel, Pill } from "@/components/civic";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { toast } from "sonner";

export function Profile() {
  const { user } = useUser();
  const { me } = useMe();
  return (
    <div className="animate-rise">
      <PageHeader title="My profile" subtitle="Your CivicTrack account and role." />
      <div className="grid gap-5 lg:grid-cols-3">
        <Panel title="Account" className="lg:col-span-2"><div className="divide-y divide-slate-100"><KV k="Name" v={me?.full_name ?? user?.fullName ?? "—"} /><KV k="Email" v={me?.email ?? user?.primaryEmailAddress?.emailAddress ?? "—"} /><KV k="Role" v={<Pill tone={me?.role==="admin"?"red":me?.role==="official"?"blue":"slate"}>{me?.role??"—"}</Pill>} /><KV k="Department" v={me?.department_name ?? "—"} /><KV k="Joined" v={fmtDate(me?.created_at)} /><KV k="Auth environment" v={me?.env ?? "—"} /></div></Panel>
        <Panel title="Avatar"><div className="flex flex-col items-center gap-3"><div className="grid size-20 place-items-center rounded-full bg-navy font-heading text-2xl font-bold text-white">{(me?.full_name ?? user?.fullName ?? "U").slice(0,1).toUpperCase()}</div><p className="text-sm text-slate-600">Your profile is managed by Clerk (sign-in provider).</p></div></Panel>
      </div>
    </div>
  );
}

export function Settings() {
  const { me, role } = useMe();
  const { user } = useUser();
  const { signOut } = useAuth();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const [name,setName]=useState(user?.fullName ?? me?.full_name ?? "");
  const save=useMutation({mutationFn:()=>apiPatch<Me>("/users/me",{full_name:name}),onSuccess:()=>{toast.success("Profile updated");qc.invalidateQueries({queryKey:["me"]});},onError:e=>toast.error(errorMessage(e))});
  return (
    <div className="animate-rise">
      <PageHeader title="Settings" subtitle="Manage your CivicTrack profile and account." />
      <div className="grid gap-5 lg:grid-cols-3">
        <Panel title="Profile" className="lg:col-span-2"><form className="max-w-md space-y-4" onSubmit={e=>{e.preventDefault();save.mutate();}}><label className="block text-xs font-semibold text-slate-600">Full name<Input className="mt-1" value={name} onChange={e=>setName(e.target.value)} minLength={1} maxLength={160} data-testid="settings-name" /></label><Button type="submit" size="sm" disabled={save.isPending||!name.trim()}>Save changes</Button></form><div className="mt-6 border-t border-slate-100 pt-5"><p className="text-xs font-semibold tracking-wide text-slate-500 uppercase">Role</p><p className="mt-1 text-sm text-slate-700">{role} {role==="admin"?"— you can manage users in the API.":""}</p></div></Panel>
        <Panel title="Account actions"><div className="space-y-3"><Button variant="outline" className="w-full" onClick={()=>navigate("/profile")}>View profile</Button><Button variant="destructive" className="w-full" onClick={()=>signOut(()=>navigate("/"))} data-testid="sign-out-button">Sign out</Button></div></Panel>
      </div>
    </div>
  );
}
