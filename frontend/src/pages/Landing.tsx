import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { ArrowRight, Building2, CheckCircle2, FileText, IndianRupee, MapPin, Shield, Siren, Sparkles } from "lucide-react";
import { Show, SignInButton, SignUpButton } from "@clerk/react";
import { apiGet } from "@/lib/api";
import type { PublicStats, Project, Complaint, Paginated } from "@/lib/types";
import { CITY_CENTER, STATUS_COLORS, CATEGORY_COLORS, inrCompact, NUM } from "@/lib/format";
import { Logo } from "@/components/civic";
import { Button } from "@/components/ui/button";
import MapView, { esc, type MapMarker } from "@/components/Mapview";

const FEATURES = [
  { icon: MapPin, title: "Infrastructure map", desc: "See projects and complaints plotted across the city with status at a glance.", to: "/map", color: "bg-sky-100 text-sky-700" },
  { icon: HardHatIcon, title: "Project tracking", desc: "Follow public works from sanction to completion with timelines and updates.", to: "/projects", color: "bg-emerald-100 text-emerald-700" },
  { icon: IndianRupee, title: "Budget transparency", desc: "Sanctioned vs actual spend, with source records and anomaly flags for review.", to: "/budgets", color: "bg-amber-100 text-amber-800" },
  { icon: Siren, title: "Civic complaints", desc: "Report issues with photos and location, then track them to resolution.", to: "/complaints", color: "bg-rose-100 text-rose-700" },
  { icon: Sparkles, title: "Explainable AI alerts", desc: "Delay, budget anomaly and hotspot signals — each with a clear 'why'.", to: "/ai-analytics", color: "bg-violet-100 text-violet-700" },
  { icon: Shield, title: "Accountable by design", desc: "Role-based access, audit trails, and human review for every AI suggestion.", to: "/departments", color: "bg-slate-100 text-slate-700" },
];

function HardHatIcon(props: React.SVGProps<SVGSVGElement>) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" {...props}>
      <path d="M2 18a1 1 0 0 0 1 1h18a1 1 0 0 0 1-1v-2a1 1 0 0 0-1-1H3a1 1 0 0 0-1 1v2z"/><path d="M10 10V5a1 1 0 0 1 1-1h2a1 1 0 0 1 1 1v5"/><path d="M4 15v-3a8 8 0 0 1 16 0v3"/>
    </svg>
  );
}

function Stat({ value, label, testId }: { value: string; label: string; testId?: string }) {
  return (
    <div className="text-center" data-testid={testId}>
      <p className="font-mono text-2xl font-bold text-white md:text-3xl">{value}</p>
      <p className="mt-1 text-xs font-medium tracking-wide text-slate-300 uppercase">{label}</p>
    </div>
  );
}

export default function Landing() {
  const stats = useQuery({ queryKey: ["public-stats"], queryFn: () => apiGet<PublicStats>("/public-stats"), staleTime: 60_000 });
  const s = stats.data;
  const projects = useQuery({ queryKey: ["landing-projects"], queryFn: () => apiGet<Paginated<Project>>("/projects?page_size=48"), staleTime: 60_000 });
  const complaints = useQuery({ queryKey: ["landing-complaints"], queryFn: () => apiGet<Paginated<Complaint>>("/complaints?page_size=48"), staleTime: 60_000 });
  const markers: MapMarker[] = [];
  for (const p of projects.data?.items ?? []) {
    markers.push({ id: p.id, lat: p.latitude, lng: p.longitude, color: STATUS_COLORS[p.status] ?? "#0284c7", kind: "project", popupHtml: `<strong>${esc(p.name)}</strong><br>${esc(p.location_name)}` });
  }
  for (const c of complaints.data?.items ?? []) {
    markers.push({ id: c.id, lat: c.latitude, lng: c.longitude, color: CATEGORY_COLORS[c.category] ?? "#64748b", kind: "complaint", popupHtml: `<strong>${esc(c.title)}</strong><br>${esc(c.complaint_code)}` });
  }

  return (
    <div className="min-h-svh bg-white text-slate-900">
      <header className="sticky top-0 z-40 border-b border-slate-200/80 bg-white/90 backdrop-blur">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-4 px-4 sm:px-6">
          <Link to="/" aria-label="CivicTrack home"><Logo /></Link>
          <nav className="hidden items-center gap-6 text-sm font-medium text-slate-600 md:flex">
            <Link to="/map" className="hover:text-navy">Map</Link>
            <Link to="/projects" className="hover:text-navy">Projects</Link>
            <Link to="/budgets" className="hover:text-navy">Budgets</Link>
            <Link to="/complaints" className="hover:text-navy">Complaints</Link>
            <Link to="/scorecards" className="hover:text-navy">Ward scorecards</Link>
          </nav>
          <div className="flex items-center gap-2">
            <Show when="signed-out">
              <SignInButton><Button variant="ghost" data-testid="landing-sign-in">Sign in</Button></SignInButton>
              <SignUpButton><Button data-testid="landing-sign-up">Get started</Button></SignUpButton>
            </Show>
            <Show when="signed-in">
              <Link to="/dashboard"><Button data-testid="landing-go-dashboard">Go to dashboard <ArrowRight className="size-4" /></Button></Link>
            </Show>
          </div>
        </div>
      </header>

      <section className="relative overflow-hidden bg-navy-deep text-white">
        <div className="absolute inset-0 opacity-20" style={{backgroundImage:"radial-gradient(circle at 1px 1px, #94a3b8 1px, transparent 0)", backgroundSize:"28px 28px"}} />
        <div className="absolute -top-24 -right-24 size-96 rounded-full bg-sky-500/20 blur-3xl" />
        <div className="relative mx-auto grid max-w-7xl gap-10 px-4 py-16 sm:px-6 lg:grid-cols-2 lg:items-center lg:py-24">
          <div className="animate-rise">
            <p className="inline-flex items-center gap-2 rounded-full bg-white/10 px-3 py-1 text-xs font-semibold tracking-wide text-sky-200 ring-1 ring-white/15">
              <span className="size-1.5 rounded-full bg-emerald-400" /> Chandigarh · Public transparency demo
            </p>
            <h1 className="mt-5 font-heading text-4xl font-bold leading-tight tracking-tight md:text-5xl lg:text-6xl">
              See how your city
              <span className="text-sky-400"> builds &amp; responds.</span>
            </h1>
            <p className="mt-5 max-w-xl text-base leading-relaxed text-slate-300 md:text-lg">
              CivicTrack brings public infrastructure projects, budgets, and civic complaints into one transparent view — with explainable AI signals that flag delays, budget anomalies, and recurring issues for human review.
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Link to="/map"><Button size="lg" className="bg-sky-civic text-white hover:bg-sky-600" data-testid="hero-explore-map">Explore the map <MapPin className="size-4" /></Button></Link>
              <Link to="/complaints"><Button size="lg" variant="outline" className="border-white/30 bg-transparent text-white hover:bg-white/10" data-testid="hero-report-issue">Report an issue</Button></Link>
            </div>
            <p className="mt-5 flex items-center gap-2 text-xs text-slate-400"><CheckCircle2 className="size-4 text-emerald-400" />All data shown is fictional demo data for Chandigarh — not official government information.</p>
          </div>
          <div className="animate-rise rounded-2xl border border-white/10 bg-white/5 p-6 backdrop-blur" style={{animationDelay:"80ms"}}>
            <div className="grid grid-cols-2 gap-4">
              <div className="rounded-xl bg-white/5 p-4 ring-1 ring-white/10"><p className="text-xs text-slate-400 uppercase tracking-wide">Open projects</p><p className="mt-2 font-mono text-2xl font-bold">{s ? NUM.format(s.projects_total - s.projects_completed) : "—"}</p><p className="mt-1 text-xs text-slate-400">being tracked publicly</p></div>
              <div className="rounded-xl bg-white/5 p-4 ring-1 ring-white/10"><p className="text-xs text-slate-400 uppercase tracking-wide">Complaints resolved</p><p className="mt-2 font-mono text-2xl font-bold text-emerald-300">{s ? NUM.format(s.complaints_resolved) : "—"}</p><p className="mt-1 text-xs text-slate-400">of {s ? NUM.format(s.complaints_total) : "—"} filed</p></div>
              <div className="rounded-xl bg-white/5 p-4 ring-1 ring-white/10"><p className="text-xs text-slate-400 uppercase tracking-wide">Budget tracked</p><p className="mt-2 font-mono text-2xl font-bold">{s ? inrCompact(s.total_sanctioned) : "—"}</p><p className="mt-1 text-xs text-slate-400">sanctioned across projects</p></div>
              <div className="rounded-xl bg-white/5 p-4 ring-1 ring-white/10"><p className="text-xs text-slate-400 uppercase tracking-wide">Departments</p><p className="mt-2 font-mono text-2xl font-bold">{s ? NUM.format(s.departments_count) : "—"}</p><p className="mt-1 text-xs text-slate-400">connected on the platform</p></div>
            </div>
            <div className="mt-4 flex items-center gap-3 rounded-xl bg-sky-500/10 px-4 py-3 ring-1 ring-sky-400/20">
              <Sparkles className="size-5 text-sky-300" />
              <p className="text-sm text-slate-200">AI flags delays &amp; anomalies — <span className="text-sky-300">every alert explains why.</span></p>
            </div>
          </div>
        </div>
        <div className="border-t border-white/10 bg-black/10">
          <div className="mx-auto grid max-w-7xl grid-cols-2 gap-6 px-4 py-6 sm:px-6 md:grid-cols-4">
            <Stat testId="landing-stat-projects" value={s ? NUM.format(s.projects_total) : "—"} label="Projects tracked" />
            <Stat testId="landing-stat-complaints" value={s ? NUM.format(s.complaints_total) : "—"} label="Complaints filed" />
            <Stat value={s ? inrCompact(s.total_sanctioned) : "—"} label="Budget sanctioned" />
            <Stat value={s ? NUM.format(s.contractors_count) : "—"} label="Contractors listed" />
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-7xl px-4 py-14 sm:px-6" data-testid="landing-map-section">
        <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
          <div>
            <p className="text-xs font-semibold tracking-[0.12em] text-sky-civic uppercase">Live civic map</p>
            <h2 className="mt-2 text-2xl font-bold text-navy md:text-3xl">What's happening across Chandigarh</h2>
            <p className="mt-2 text-sm text-slate-600">Projects and complaints plotted from the same public records you can track on CivicTrack.</p>
          </div>
          <Link to="/map" className="inline-flex items-center gap-1 text-sm font-semibold text-sky-civic hover:underline">Open full map <ArrowRight className="size-4" /></Link>
        </div>
        <div className="overflow-hidden rounded-2xl border border-slate-200 shadow-sm">
          <MapView markers={markers} height={420} center={CITY_CENTER} zoom={12} fitToMarkers testId="landing-map" />
        </div>
      </section>

      <section className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:py-20">
        <div className="max-w-2xl">
          <p className="text-xs font-semibold tracking-[0.12em] text-sky-civic uppercase">What CivicTrack does</p>
          <h2 className="mt-2 text-3xl font-bold text-navy md:text-4xl">Transparency that citizens can actually use.</h2>
          <p className="mt-3 text-slate-600">One place to follow public work, understand spending, and raise issues that get tracked to resolution.</p>
        </div>
        <div className="mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {FEATURES.map((f) => (
            <Link key={f.title} to={f.to} className="group rounded-2xl border border-slate-200 bg-white p-6 shadow-sm transition-all duration-200 hover:-translate-y-0.5 hover:shadow-md">
              <span className={`grid size-11 place-items-center rounded-xl ${f.color}`}><f.icon className="size-5" /></span>
              <h3 className="mt-4 font-heading text-lg font-semibold text-navy">{f.title}</h3>
              <p className="mt-2 text-sm leading-relaxed text-slate-600">{f.desc}</p>
              <span className="mt-4 inline-flex items-center gap-1 text-sm font-semibold text-sky-civic">Explore <ArrowRight className="size-4 transition-transform group-hover:translate-x-0.5" /></span>
            </Link>
          ))}
        </div>
      </section>

      <section className="border-y border-slate-200 bg-slate-50">
        <div className="mx-auto grid max-w-7xl gap-8 px-4 py-14 sm:px-6 lg:grid-cols-3">
          <div className="flex gap-4"><span className="grid size-10 shrink-0 place-items-center rounded-lg bg-navy text-white"><FileText className="size-5" /></span><div><h3 className="font-semibold text-navy">Track every complaint</h3><p className="mt-1 text-sm text-slate-600">A clear lifecycle from submission to verified resolution, with status history.</p></div></div>
          <div className="flex gap-4"><span className="grid size-10 shrink-0 place-items-center rounded-lg bg-navy text-white"><Building2 className="size-5" /></span><div><h3 className="font-semibold text-navy">Department accountability</h3><p className="mt-1 text-sm text-slate-600">Issues route to the responsible department, with official responses on record.</p></div></div>
          <div className="flex gap-4"><span className="grid size-10 shrink-0 place-items-center rounded-lg bg-navy text-white"><Shield className="size-5" /></span><div><h3 className="font-semibold text-navy">Human-reviewed AI</h3><p className="mt-1 text-sm text-slate-600">AI suggests and flags — people decide. No automated accusations, ever.</p></div></div>
        </div>
      </section>

      <footer className="bg-navy-deep text-slate-300">
        <div className="mx-auto flex max-w-7xl flex-col items-start justify-between gap-6 px-4 py-10 sm:px-6 md:flex-row md:items-center">
          <div>
            <Logo light />
            <p className="mt-3 max-w-md text-sm text-slate-400">A public infrastructure transparency &amp; grievance management demo for Chandigarh. Built for clarity, accountability, and trust.</p>
          </div>
          <div className="text-sm text-slate-400">
            <p>Demo data only · Not an official government portal</p>
            <p className="mt-1">For emergencies call <span className="font-semibold text-white">112</span></p>
          </div>
        </div>
      </footer>
    </div>
  );
}
