import { useState } from "react";
import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { Filter, Layers3, List, Map as MapIcon } from "lucide-react";
import { apiGet } from "@/lib/api";
import type { Paginated, Project, Complaint, Department } from "@/lib/types";
import { CITY_CENTER, CATEGORY_COLORS, STATUS_COLORS } from "@/lib/format";
import MapView, { esc, type MapMarker } from "@/components/Mapview";
import { PageHeader, Panel } from "@/components/civic";
import { Button } from "@/components/ui/button";

export default function MapPage() {
  const [showProjects, setShowProjects] = useState(true);
  const [showComplaints, setShowComplaints] = useState(true);
  const [listView, setListView] = useState(false);
  const [departmentId, setDepartmentId] = useState("");

  const projects = useQuery({ queryKey: ["map-projects"], queryFn: () => apiGet<Paginated<Project>>("/projects?page_size=48"), staleTime: 60_000 });
  const complaints = useQuery({ queryKey: ["map-complaints"], queryFn: () => apiGet<Paginated<Complaint>>("/complaints?page_size=48"), staleTime: 60_000 });
  const departments = useQuery({ queryKey: ["departments"], queryFn: () => apiGet<Department[]>("/departments?page_size=100"), staleTime: 300_000 });

  const visibleProjects = (projects.data?.items ?? []).filter((p) => !departmentId || p.department_id === departmentId);
  const visibleComplaints = complaints.data?.items ?? [];
  const shownProjects = showProjects ? visibleProjects.length : 0;
  const shownComplaints = showComplaints ? visibleComplaints.length : 0;

  const markers: MapMarker[] = [];
  if (showProjects) for (const p of visibleProjects) {
    markers.push({ id: p.id, lat: p.latitude, lng: p.longitude, color: STATUS_COLORS[p.status] ?? "#0284c7", kind: "project", popupHtml: `<strong>${esc(p.name)}</strong><br>${esc(p.location_name)}<br>Status: ${esc(p.status)} · ${p.progress}%` });
  }
  if (showComplaints) for (const c of visibleComplaints) {
    markers.push({ id: c.id, lat: c.latitude, lng: c.longitude, color: CATEGORY_COLORS[c.category] ?? "#64748b", kind: "complaint", popupHtml: `<strong>${esc(c.title)}</strong><br>${esc(c.location_name)}<br>${esc(c.complaint_code)} · ${esc(c.status)}` });
  }

  return (
    <div className="animate-rise">
      <PageHeader
        title="Infrastructure map"
        subtitle={`${shownProjects} projects · ${shownComplaints} complaints shown`}
        actions={
          <Button variant="outline" size="sm" data-testid="list-view-toggle" onClick={() => setListView((v) => !v)}>
            {listView ? <MapIcon className="size-4" /> : <List className="size-4" />}
            {listView ? "Map view" : "List view"}
          </Button>
        }
      />
      <div className="mb-4 flex flex-wrap items-center gap-4">
        <label className="flex items-center gap-2 text-sm font-medium text-slate-700"><input type="checkbox" checked={showProjects} onChange={e=>setShowProjects(e.target.checked)} data-testid="map-filter-projects" /> Projects</label>
        <label className="flex items-center gap-2 text-sm font-medium text-slate-700"><input type="checkbox" checked={showComplaints} onChange={e=>setShowComplaints(e.target.checked)} data-testid="map-filter-complaints" /> Complaints</label>
        <select value={departmentId} onChange={(e) => setDepartmentId(e.target.value)} data-testid="map-department-filter" aria-label="Filter projects by department" className="h-9 max-w-56 rounded-lg border border-slate-200 bg-white px-2 text-sm">
          <option value="">All departments</option>
          {(departments.data ?? []).map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
        </select>
        <span className="ml-auto flex items-center gap-1 text-xs text-slate-500"><Filter className="size-3.5" /> Showing latest 48 of each</span>
      </div>

      {listView ? (
        <div data-testid="map-list-view" className="overflow-hidden rounded-xl border border-slate-200 bg-white">
          <div className="grid gap-0 md:grid-cols-2">
            <div className="p-4 md:border-r md:border-slate-200">
              <h3 className="mb-2 flex items-center gap-2 text-sm font-semibold text-navy"><Layers3 className="size-4" />Projects ({shownProjects})</h3>
              {showProjects && visibleProjects.length > 0 ? visibleProjects.map((p) => (
                <Link key={p.id} to={`/projects/${p.id}`} className="block border-b border-slate-100 py-2.5 last:border-0 hover:bg-slate-50">
                  <p className="truncate text-sm font-medium text-slate-800">{p.name}</p>
                  <p className="text-xs text-slate-500">{p.location_name} · {p.progress}% · {p.status.replaceAll("_", " ")}</p>
                </Link>
              )) : <p className="py-3 text-sm text-slate-500">No projects to show.</p>}
            </div>
            <div className="p-4">
              <h3 className="mb-2 text-sm font-semibold text-navy">Complaints ({shownComplaints})</h3>
              {showComplaints && visibleComplaints.length > 0 ? visibleComplaints.map((c) => (
                <Link key={c.id} to={`/complaints/${c.id}`} className="block border-b border-slate-100 py-2.5 last:border-0 hover:bg-slate-50">
                  <p className="truncate text-sm font-medium text-slate-800">{c.title}</p>
                  <p className="text-xs text-slate-500">{c.complaint_code} · {c.location_name} · {c.status.replaceAll("_", " ")}</p>
                </Link>
              )) : <p className="py-3 text-sm text-slate-500">No complaints to show.</p>}
            </div>
          </div>
        </div>
      ) : (
        <MapView markers={markers} height={560} center={CITY_CENTER} zoom={12} fitToMarkers />
      )}

      <div className="mt-4 grid gap-4 sm:grid-cols-2">
        <Panel title="Project status"><div className="flex flex-wrap gap-3">{Object.entries(STATUS_COLORS).map(([k,v])=><span key={k} className="inline-flex items-center gap-1.5 text-xs text-slate-600"><span className="size-3 rounded-full" style={{background:v}} />{k.replaceAll("_"," ")}</span>)}</div></Panel>
        <Panel title="Complaint categories"><div className="flex flex-wrap gap-3">{Object.entries(CATEGORY_COLORS).map(([k,v])=><span key={k} className="inline-flex items-center gap-1.5 text-xs text-slate-600"><span className="size-3 rounded-full" style={{background:v}} />{k}</span>)}</div></Panel>
      </div>
    </div>
  );
}
