import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { AlertCircle, ArrowRight, BriefcaseBusiness, CheckCircle2, Clock3, FolderKanban, IndianRupee, UserRound } from "lucide-react";
import { useMe } from "@/hooks/useMe";
import { apiGet } from "@/lib/api";
import type { Complaint, Dashboard, Project } from "@/lib/types";
import { inrCompact, fmtDate, titleCase } from "@/lib/format";
import { ComplaintStatusBadge, EmptyState, PageHeader, Panel, ProgressBar, Skeleton, StatCard } from "@/components/civic";

function ComplaintRow({ c }: { c: Complaint }) {
  return (
    <Link to={`/complaints/${c.id}`} className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 py-3 last:border-0 hover:bg-slate-50/60">
      <div className="min-w-0">
        <p className="truncate text-sm font-medium text-slate-900">{c.title}</p>
        <p className="mt-0.5 text-xs text-slate-500"><span className="font-mono">{c.complaint_code}</span> · {c.location_name} · {fmtDate(c.created_at)}</p>
      </div>
      <ComplaintStatusBadge status={c.status} />
    </Link>
  );
}

export default function DashboardPage() {
  const { role, me } = useMe();
  const q = useQuery({ queryKey: ["dashboard"], queryFn: () => apiGet<Dashboard>("/dashboard"), staleTime: 30_000 });
  const d = q.data;

  if (q.isLoading) return <div className="space-y-4"><Skeleton className="h-10 w-64" /><div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">{[1,2,3,4].map(i=><Skeleton key={i} className="h-28" />)}</div><Skeleton className="h-72" /></div>;
  if (!d) return <EmptyState title="Couldn't load dashboard" hint="Please try again shortly." />;

  const greeting = me?.full_name?.split(" ")[0] || "there";
  return (
    <div className="animate-rise">
      <PageHeader
        title={role === "admin" ? "Administrator dashboard" : role === "official" ? "Department dashboard" : "My civic dashboard"}
        subtitle={<span>Welcome back, {greeting} — your {role === "admin" ? "city-wide" : role === "official" ? "department" : "personal"} overview of CivicTrack activity.</span>}
        actions={role === "citizen" ? <Link to="/complaints/new"><span className="inline-flex items-center gap-2 rounded-lg bg-sky-civic px-4 py-2 text-sm font-semibold text-white hover:bg-sky-700">Report an issue <ArrowRight className="size-4" /></span></Link> : undefined}
      />

      {d.role === "citizen" && (
        <>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <StatCard testId="kpi-total" label="My complaints" value={d.kpis.my_total} icon={<FolderKanban className="size-4" />} />
            <StatCard testId="kpi-open" label="Open" value={d.kpis.my_open} icon={<Clock3 className="size-4" />} accent="#d97706" />
            <StatCard testId="kpi-resolved" label="Resolved" value={d.kpis.my_resolved} icon={<CheckCircle2 className="size-4" />} accent="#16a34a" />
            <StatCard testId="kpi-verified" label="Verified" value={d.kpis.my_verified} icon={<UserRound className="size-4" />} accent="#0284c7" />
          </div>
          <div className="mt-6 grid gap-6 lg:grid-cols-3">
            <Panel title="My recent complaints" testId="my-complaints" className="lg:col-span-2">
              {d.my_complaints.length === 0 ? <EmptyState title="No complaints yet" hint="Report your first civic issue to see it here." action={<Link to="/complaints/new" className="text-sm font-semibold text-sky-civic">Report an issue →</Link>} /> : d.my_complaints.map(c=><ComplaintRow key={c.id} c={c} />)}
            </Panel>
            <Panel title="Recent projects" testId="recent-projects">
              {d.recent_projects.length === 0 ? <p className="text-sm text-slate-500">No projects yet.</p> : d.recent_projects.map(p=><Link key={p.id} to={`/projects/${p.id}`} className="block border-b border-slate-100 py-3 last:border-0"><p className="truncate text-sm font-medium">{p.name}</p><p className="text-xs text-slate-500">{p.location_name} · {titleCase(p.status)}</p><ProgressBar value={p.progress} /></Link>)}
            </Panel>
          </div>
        </>
      )}

      {d.role === "official" && (
        <>
          <div className="rounded-xl border border-sky-200 bg-sky-50 px-5 py-3 text-sm text-sky-900" data-testid="department-banner">
            Department: <span className="font-semibold">{d.department.name ?? d.department.code ?? "—"}</span> ({d.department.code})
          </div>
          <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <StatCard testId="kpi-assigned" label="Assigned complaints" value={d.kpis.assigned_total} icon={<FolderKanban className="size-4" />} />
            <StatCard testId="kpi-open" label="Open" value={d.kpis.open} icon={<Clock3 className="size-4" />} accent="#d97706" />
            <StatCard testId="kpi-resolved" label="Resolved" value={d.kpis.resolved} icon={<CheckCircle2 className="size-4" />} accent="#16a34a" />
            <StatCard testId="kpi-projects" label="Dept. projects" value={d.kpis.projects} icon={<BriefcaseBusiness className="size-4" />} accent="#0284c7" />
          </div>
          <div className="mt-6 grid gap-6 lg:grid-cols-3">
            <Panel title="Department complaints" testId="recent-complaints" className="lg:col-span-2">
              {d.recent_complaints.length === 0 ? <EmptyState title="Nothing assigned yet" hint="Complaints assigned to your department will appear here." /> : d.recent_complaints.map(c=><ComplaintRow key={c.id} c={c} />)}
            </Panel>
            <Panel title="Department projects" testId="recent-projects">
              {d.recent_projects.length === 0 ? <p className="text-sm text-slate-500">No projects assigned.</p> : d.recent_projects.map(p=><Link key={p.id} to={`/projects/${p.id}`} className="block border-b border-slate-100 py-3 last:border-0"><p className="truncate text-sm font-medium">{p.name}</p><p className="text-xs text-slate-500">{titleCase(p.status)} · {p.progress}%</p></Link>)}
            </Panel>
          </div>
        </>
      )}

      {d.role === "admin" && (
        <>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <StatCard testId="kpi-projects" label="Projects" value={d.kpis.projects_total} hint={`${d.kpis.projects_active} active · ${d.kpis.projects_delayed} delayed`} icon={<FolderKanban className="size-4" />} />
            <StatCard testId="kpi-complaints" label="Complaints" value={d.kpis.complaints_total} hint={`${d.kpis.complaints_open} open · ${d.kpis.complaints_resolved} resolved`} icon={<AlertCircle className="size-4" />} accent="#d97706" />
            <StatCard testId="kpi-budget" label="Total sanctioned" value={inrCompact(d.kpis.total_sanctioned)} hint={`${inrCompact(d.kpis.total_expenditure)} spent · ${d.kpis.utilization_pct}% used`} icon={<IndianRupee className="size-4" />} accent="#16a34a" />
            <StatCard testId="kpi-users" label="Registered users" value={d.kpis.users_count} icon={<UserRound className="size-4" />} accent="#0284c7" />
          </div>
          <div className="mt-6 grid gap-6 lg:grid-cols-3">
            <Panel title="Recent complaints" testId="recent-complaints" className="lg:col-span-2" action={<Link to="/complaints" className="text-sm font-semibold text-sky-civic">View all →</Link>}>
              {d.recent_complaints.length === 0 ? <EmptyState title="No complaints yet" /> : d.recent_complaints.map(c=><ComplaintRow key={c.id} c={c} />)}
            </Panel>
            <div className="space-y-6">
              <Panel title="AI alerts" testId="admin-alerts" action={<Link to="/ai-analytics" className="text-sm font-semibold text-sky-civic">View all →</Link>}>
                {d.alerts.length === 0 ? <p className="text-sm text-slate-500">No alerts right now.</p> : d.alerts.slice(0,4).map(a=><div key={a.id} className="border-b border-slate-100 py-2 last:border-0"><p className="text-sm font-medium">{a.title}</p><p className="text-xs text-slate-500 line-clamp-2">{a.description}</p></div>)}
              </Panel>
              <Panel title="Budget by department" testId="dept-budget">
                {d.dept_budget.length === 0 ? <p className="text-sm text-slate-500">No budget data.</p> : d.dept_budget.map(b=><div key={b.name} className="py-2"><div className="flex justify-between text-xs"><span className="font-medium">{b.name}</span><span className="font-mono">{inrCompact(b.expenditure)} / {inrCompact(b.budget)}</span></div><ProgressBar value={b.budget ? Math.round(b.expenditure/b.budget*100) : 0} /></div>)}
              </Panel>
            </div>
          </div>
          <div className="mt-6">
            <Panel title="Recent projects" testId="recent-projects" action={<Link to="/projects" className="text-sm font-semibold text-sky-civic">View all →</Link>}>
              {d.recent_projects.length === 0 ? <EmptyState title="No projects yet" /> : (
                <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-3">{d.recent_projects.map((p:Project)=><Link key={p.id} to={`/projects/${p.id}`} className="rounded-lg border border-slate-200 p-3 transition-colors hover:border-sky-300"><p className="truncate text-sm font-medium">{p.name}</p><p className="text-xs text-slate-500">{p.location_name}</p><ProgressBar value={p.progress} /></Link>)}</div>
              )}
            </Panel>
          </div>
        </>
      )}
    </div>
  );
}
