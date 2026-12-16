import { useState } from "react";
import { Link, NavLink, Outlet, useNavigate } from "react-router-dom";
import { Show, SignInButton, UserButton } from "@clerk/react";
import { useQuery } from "@tanstack/react-query";
import {
  AlertCircle, Bell, Briefcase, Building2, HardHat, IndianRupee, LayoutDashboard, MapPin, Menu, Search, Sliders, Sparkles, Trophy, UserRound,
} from "lucide-react";
import { Sheet, SheetContent, SheetTitle } from "@/components/ui/sheet";
import { DropdownMenu, DropdownMenuContent, DropdownMenuGroup, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Logo, Pill, SeverityBadge } from "@/components/civic";
import { useMe } from "@/hooks/useMe";
import { apiGet } from "@/lib/api";
import type { AlertsResponse } from "@/lib/types";
import { cn } from "@/lib/utils";

const NAV = [
  { id: "nav-dashboard", label: "Dashboard", to: "/dashboard", icon: LayoutDashboard },
  { id: "nav-infrastructure-map", label: "Infrastructure Map", to: "/map", icon: MapPin },
  { id: "nav-projects", label: "Projects", to: "/projects", icon: HardHat },
  { id: "nav-budget-transparency", label: "Budget Transparency", to: "/budgets", icon: IndianRupee },
  { id: "nav-civic-complaints", label: "Civic Complaints", to: "/complaints", icon: AlertCircle },
  { id: "nav-ward-scorecards", label: "Ward Scorecards", to: "/scorecards", icon: Trophy },
  { id: "nav-ai-analytics", label: "AI Analytics", to: "/ai-analytics", icon: Sparkles },
  { id: "nav-departments", label: "Departments", to: "/departments", icon: Building2 },
  { id: "nav-contractors", label: "Contractors", to: "/contractors", icon: Briefcase },
  { id: "nav-settings", label: "Settings", to: "/settings", icon: Sliders },
];

const ROLE_LABEL = { admin: "Administrator", official: "Dept. Official", citizen: "Citizen" } as const;

function SideNav({ onNavigate }: { onNavigate?: () => void }) {
  return (
    <nav className="flex flex-col gap-1 p-3" aria-label="Main navigation">
      {NAV.map(({ id, label, to, icon: Icon }) => (
        <NavLink
          key={id}
          to={to}
          data-testid={id}
          onClick={onNavigate}
          className={({ isActive }) =>
            cn(
              "flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors duration-150 focus-visible:ring-2 focus-visible:ring-sky-500 focus-visible:outline-none",
              isActive ? "bg-navy text-white shadow-sm" : "text-slate-600 hover:bg-slate-100 hover:text-navy",
            )
          }
        >
          <Icon className="size-4.5 shrink-0" aria-hidden="true" />
          {label}
        </NavLink>
      ))}
    </nav>
  );
}

function Notifications() {
  const { role } = useMe();
  const navigate = useNavigate();
  const { data } = useQuery({ queryKey: ["ai-alerts"], queryFn: () => apiGet<AlertsResponse>("/ai/alerts"), staleTime: 120_000, retry: false });
  const alerts = data?.alerts ?? [];
  const urgent = alerts.filter((a) => a.severity === "critical" || a.severity === "high").length;
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        data-testid="notification-center"
        aria-label={`Notifications, ${urgent} urgent AI alerts`}
        className="relative grid size-10 place-items-center rounded-full bg-white/10 text-white transition-colors hover:bg-white/20 focus-visible:ring-2 focus-visible:ring-sky-400 focus-visible:outline-none"
      >
        <Bell className="size-4.5" />
        {urgent > 0 && (
          <span data-testid="notification-count" className="absolute -top-0.5 -right-0.5 grid min-w-5 place-items-center rounded-full bg-red-600 px-1 text-[10px] font-bold text-white">
            {urgent}
          </span>
        )}
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-80">
        <DropdownMenuGroup>
          <DropdownMenuLabel>AI alerts · require human review</DropdownMenuLabel>
        </DropdownMenuGroup>
        <DropdownMenuSeparator />
        {alerts.length === 0 && <p className="px-2 py-3 text-sm text-slate-500">No alerts right now.</p>}
        {alerts.slice(0, 5).map((a) => (
          <DropdownMenuItem
            key={a.id}
            data-testid={`notification-item-${a.alert_type}`}
            onClick={() => navigate(a.reference_type === "project" ? `/projects/${a.reference_id}` : role ? "/ai-analytics" : "/ai-analytics")}
            className="flex flex-col items-start gap-1 py-2"
          >
            <span className="flex items-center gap-2"><SeverityBadge severity={a.severity} /></span>
            <span className="line-clamp-2 text-sm font-medium">{a.title}</span>
          </DropdownMenuItem>
        ))}
        <DropdownMenuSeparator />
        <DropdownMenuItem data-testid="notification-view-all" onClick={() => navigate("/ai-analytics")}>View all AI alerts →</DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

export default function AppShell() {
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const navigate = useNavigate();
  const { me } = useMe();

  const onSearch = (e: React.FormEvent) => {
    e.preventDefault();
    if (q.trim()) navigate(`/projects?q=${encodeURIComponent(q.trim())}`);
  };

  return (
    <div className="min-h-svh bg-slate-50">
      <header className="sticky top-0 z-40 flex h-16 items-center gap-3 border-b border-slate-800 bg-navy-deep px-4 lg:px-6">
        <button
          type="button"
          data-testid="mobile-nav-toggle"
          aria-label="Open navigation menu"
          onClick={() => setOpen(true)}
          className="grid size-10 place-items-center rounded-lg text-white hover:bg-white/10 lg:hidden"
        >
          <Menu className="size-5" />
        </button>
        <Link to="/" aria-label="CivicTrack home"><Logo light /></Link>
        <span className="ml-1 hidden rounded-full bg-slate-800 px-2.5 py-0.5 text-[11px] font-semibold text-sky-300 xl:inline">Chandigarh · Demo</span>
        <form onSubmit={onSearch} className="ml-auto hidden w-full max-w-sm md:block" role="search">
          <label className="relative block">
            <span className="sr-only">Search projects</span>
            <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-slate-400" />
            <input
              data-testid="global-search"
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Search projects, locations…"
              className="h-10 w-full rounded-lg border border-slate-700 bg-white/5 pr-3 pl-9 text-sm text-white placeholder:text-slate-400 focus:border-sky-400 focus:ring-2 focus:ring-sky-400/40 focus:outline-none"
            />
          </label>
        </form>
        <div className="ml-auto flex items-center gap-2 md:ml-2">
          <Notifications />
          <Show when="signed-in">
            {me && (
              <Link to="/profile" data-testid="user-profile-menu" className="hidden items-center gap-2 rounded-full bg-white/10 py-1 pr-3 pl-1 text-white hover:bg-white/15 sm:flex">
                <span className="grid size-8 place-items-center rounded-full bg-sky-civic"><UserRound className="size-4" /></span>
                <span className="flex flex-col leading-tight">
                  <span className="max-w-32 truncate text-xs font-semibold">{me.full_name || me.email}</span>
                  <span data-testid="user-role-label" className="text-[10px] text-sky-300">{ROLE_LABEL[me.role]}</span>
                </span>
              </Link>
            )}
            <UserButton />
          </Show>
          <Show when="signed-out">
            <SignInButton>
              <button data-testid="header-sign-in-button" className="h-10 rounded-lg bg-sky-civic px-4 text-sm font-semibold text-white transition-colors hover:bg-sky-700">Sign in</button>
            </SignInButton>
          </Show>
        </div>
      </header>

      <div className="flex">
        <aside className="sticky top-16 hidden h-[calc(100svh-4rem)] w-64 shrink-0 overflow-y-auto border-r border-slate-200 bg-white lg:block">
          <SideNav />
          <div className="mx-3 mt-4 rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
            <Pill tone="orange">DEMO DATA</Pill>
            <p className="mt-2 leading-relaxed">Projects, budgets and complaints shown are fictional demo records for Chandigarh — not official government information.</p>
          </div>
        </aside>
        <Sheet open={open} onOpenChange={setOpen}>
          <SheetContent side="left" className="w-72 p-0" data-testid="mobile-nav-sheet">
            <SheetTitle className="border-b border-slate-100 px-4 py-4"><Logo /></SheetTitle>
            <SideNav onNavigate={() => setOpen(false)} />
          </SheetContent>
        </Sheet>
        <main className="min-w-0 flex-1 p-4 pb-24 sm:p-6 sm:pb-24 lg:p-8 lg:pb-24">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
