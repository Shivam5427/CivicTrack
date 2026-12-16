import type { ComplaintStatus, Priority, ProjectStatus } from "./types";

export const CITY_CENTER: [number, number] = [30.7333, 76.7794]; // Chandigarh

export const INR = new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 });
export const INR_COMPACT = new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", notation: "compact", maximumFractionDigits: 2 });
export const NUM = new Intl.NumberFormat("en-IN");

export function inr(n: number | null | undefined): string {
  if (n == null || Number.isNaN(n)) return "₹0";
  return INR.format(n);
}

export function inrCompact(n: number | null | undefined): string {
  if (n == null || Number.isNaN(n)) return "₹0";
  return INR_COMPACT.format(n);
}

export function fmtDate(value: string | null | undefined): string {
  if (!value) return "—";
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return value;
  return d.toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" });
}

export function fmtDateTime(value: string | null | undefined): string {
  if (!value) return "—";
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return value;
  return d.toLocaleString("en-IN", { day: "2-digit", month: "short", year: "numeric", hour: "numeric", minute: "2-digit", hour12: true });
}

export function shortDate(value: string | null | undefined): string {
  if (!value) return "—";
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return value;
  return d.toLocaleDateString("en-IN", { day: "2-digit", month: "short" });
}

export function daysBetween(from: string | null | undefined, to: string | null | undefined): number | null {
  if (!from || !to) return null;
  const a = new Date(from).getTime();
  const b = new Date(to).getTime();
  if (Number.isNaN(a) || Number.isNaN(b)) return null;
  return Math.round((b - a) / 86400000);
}

export function pct(value: number, total: number): number {
  if (!total) return 0;
  return Math.round((value / total) * 100);
}

export const PROJECT_STATUS: Record<ProjectStatus, { label: string; tone: string }> = {
  proposed: { label: "Proposed", tone: "slate" },
  approved: { label: "Approved", tone: "blue" },
  in_progress: { label: "In progress", tone: "sky" },
  delayed: { label: "Delayed", tone: "orange" },
  completed: { label: "Completed", tone: "green" },
  cancelled: { label: "Cancelled", tone: "red" },
};

export const COMPLAINT_STATUS: Record<ComplaintStatus, { label: string; tone: string }> = {
  submitted: { label: "Submitted", tone: "slate" },
  under_review: { label: "Under review", tone: "blue" },
  assigned: { label: "Assigned", tone: "indigo" },
  in_progress: { label: "In progress", tone: "amber" },
  resolved: { label: "Resolved", tone: "green" },
  rejected: { label: "Rejected", tone: "red" },
};

export const PRIORITY: Record<Priority, { label: string; tone: string }> = {
  low: { label: "Low", tone: "slate" },
  medium: { label: "Medium", tone: "blue" },
  high: { label: "High", tone: "orange" },
  critical: { label: "Critical", tone: "red" },
};

export const SEVERITY_TONE: Record<string, string> = {
  low: "slate",
  medium: "amber",
  high: "orange",
  critical: "red",
};

export const TONE_CLASSES: Record<string, string> = {
  slate: "bg-slate-100 text-slate-700 ring-slate-200",
  blue: "bg-blue-50 text-blue-700 ring-blue-200",
  sky: "bg-sky-50 text-sky-700 ring-sky-200",
  indigo: "bg-indigo-50 text-indigo-700 ring-indigo-200",
  amber: "bg-amber-50 text-amber-800 ring-amber-200",
  orange: "bg-orange-50 text-orange-700 ring-orange-200",
  red: "bg-red-50 text-red-700 ring-red-200",
  green: "bg-emerald-50 text-emerald-700 ring-emerald-200",
};

export const CATEGORY_COLORS: Record<string, string> = {
  "Road/Pothole": "#ea580c",
  Drainage: "#0284c7",
  "Garbage/Waste Management": "#16a34a",
  Streetlight: "#ca8a04",
  "Water Supply": "#2563eb",
  "Public Property Damage": "#9333ea",
  Other: "#64748b",
};

export const STATUS_COLORS: Record<string, string> = {
  proposed: "#64748b",
  approved: "#2563eb",
  in_progress: "#0284c7",
  delayed: "#ea580c",
  completed: "#16a34a",
  cancelled: "#dc2626",
  submitted: "#64748b",
  under_review: "#2563eb",
  assigned: "#4f46e5",
  resolved: "#16a34a",
  rejected: "#dc2626",
};

export function titleCase(s: string): string {
  return s.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
}
