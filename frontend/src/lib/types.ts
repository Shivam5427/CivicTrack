/** TS mirrors of backend Pydantic schemas (backend/models/schemas.py). Keep in sync manually. */

export type Role = "admin" | "official" | "citizen";
export type ProjectStatus = "proposed" | "approved" | "in_progress" | "delayed" | "completed" | "cancelled";
export type ComplaintStatus = "submitted" | "under_review" | "assigned" | "in_progress" | "resolved" | "rejected";
export type Priority = "low" | "medium" | "high" | "critical";
export type ComplaintCategory =
  | "Road/Pothole"
  | "Drainage"
  | "Garbage/Waste Management"
  | "Streetlight"
  | "Water Supply"
  | "Public Property Damage"
  | "Other";

export interface Me {
  user_id: string;
  email: string | null;
  full_name: string | null;
  role: Role;
  department_id: string | null;
  department_name: string | null;
  env?: string | null;
  created_at?: string;
}

export interface Department {
  id: string;
  name: string;
  code: string;
  description: string | null;
  head_official: string | null;
  email: string | null;
  phone: string | null;
  created_at: string;
  project_count: number;
  open_complaints: number;
  total_budget: number;
}

export interface Contractor {
  id: string;
  name: string;
  registration_no: string | null;
  contact_person: string | null;
  email: string | null;
  phone: string | null;
  address: string | null;
  rating: number | null;
  blacklisted: boolean;
  created_at: string;
  project_count: number;
  total_value: number;
}

export interface ProjectBudget {
  id: string;
  project_id: string;
  budget_type: "sanctioned" | "revised" | "expenditure";
  amount: number;
  notes: string | null;
  source_document_url: string | null;
  recorded_at: string;
}

export interface ProjectUpdate {
  id: string;
  project_id: string;
  update_text: string;
  progress: number | null;
  update_type: "note" | "milestone" | "delay";
  created_at: string;
}

export interface ProjectImage {
  id: string;
  project_id: string;
  url: string | null;
  phase: "before" | "during" | "after";
  caption: string | null;
  created_at: string;
}

export interface Project {
  id: string;
  name: string;
  description: string | null;
  category: string | null;
  location_name: string;
  latitude: number;
  longitude: number;
  department_id: string | null;
  department_name: string | null;
  department_code: string | null;
  contractor_id: string | null;
  contractor_name: string | null;
  sanctioned_budget: number;
  revised_budget: number | null;
  reported_expenditure: number;
  start_date: string | null;
  expected_end_date: string | null;
  actual_end_date: string | null;
  progress: number;
  status: ProjectStatus;
  created_at: string;
  active_budget: number;
  remaining_budget: number;
  utilization: number;
  updates?: ProjectUpdate[];
  budgets?: ProjectBudget[];
  images?: ProjectImage[];
  linked_complaints?: { id: string; complaint_code: string; title: string; status: ComplaintStatus; category: string }[];
}

export interface ComplaintImage {
  id: string;
  complaint_id: string;
  url: string | null;
  image_type: "evidence" | "resolution";
  created_at: string;
}

export interface StatusHistory {
  id: string;
  complaint_id: string;
  old_status: ComplaintStatus | null;
  new_status: ComplaintStatus;
  changed_by: string | null;
  note: string | null;
  created_at: string;
}

export interface Comment {
  id: string;
  complaint_id: string;
  user_id: string | null;
  author_name: string | null;
  author_role: Role | null;
  comment: string;
  created_at: string;
}

export interface Verification {
  id: string;
  complaint_id: string;
  user_id: string;
  verdict: "verified" | "not_resolved";
  feedback: string | null;
  created_at: string;
}

export interface Assignment {
  id: string;
  complaint_id: string;
  department_id: string | null;
  official_id: string | null;
  note: string | null;
  created_at: string;
}

export interface Complaint {
  id: string;
  complaint_code: string;
  title: string;
  description: string;
  category: ComplaintCategory | string;
  priority: Priority;
  priority_source: "ai" | "admin";
  status: ComplaintStatus;
  location_name: string;
  latitude: number;
  longitude: number;
  ward: string | null;
  user_id: string | null;
  project_id: string | null;
  department_id: string | null;
  department_name: string | null;
  official_id: string | null;
  resolution_note: string | null;
  resolved_at: string | null;
  ai_category: string | null;
  ai_confidence: number | null;
  created_at: string;
  updated_at: string;
  reporter_name?: string;
  assigned_official_name?: string | null;
  images?: ComplaintImage[];
  history?: StatusHistory[];
  comments?: Comment[];
  verifications?: Verification[];
  assignment?: Assignment | null;
  ai_suggestion?: ClassifyResult;
}

export interface ComplaintRemoval {
  id: string;
  complaint_id: string;
  complaint_code: string;
  title: string;
  category: string | null;
  ward: string | null;
  status_at_removal: string;
  reason: string;
  removed_by_name: string | null;
  created_at: string;
}

export interface ComplaintRemoveIn {
  reason: string;
}

export interface Paginated<T> {
  items: T[];
  total: number;
  page: number;
  page_size: number;
}

export interface StoredFile {
  id: string;
  filename: string;
  content_type: string;
  size: number;
  url: string;
  created_at: string;
}

export interface ClassifyResult {
  category: ComplaintCategory | string;
  confidence: number;
  suggested_priority: Priority;
  method: string;
  suggested_department_code: string | null;
  fallback_reason: string | null;
  priority_reasons: string[];
  top_terms?: string[];
  matched_keywords?: string[];
}

export interface AiAlert {
  id: string;
  alert_type: "delay" | "budget_anomaly" | "recurring";
  severity: "low" | "medium" | "high" | "critical";
  title: string;
  description: string;
  explanation: string;
  reference_type: "project" | "complaint_cluster";
  reference_id: string;
  created_at?: string;
  meta?: Record<string, unknown>;
}

export interface ModelInfoEntry {
  type: string;
  confidence_floor?: number;
  trained_on?: string;
  fallback?: string;
  caveat?: string;
  config?: string;
}

export interface AlertsResponse {
  alerts: AiAlert[];
  generated_at: string;
  model_info: Record<string, ModelInfoEntry>;
}

export interface DashboardCitizen {
  role: "citizen";
  kpis: { my_total: number; my_open: number; my_resolved: number; my_verified: number };
  complaints_by_status: Record<string, number>;
  my_complaints: Complaint[];
  recent_projects: Project[];
}

export interface DashboardOfficial {
  role: "official";
  department: { id: string; name: string | null; code: string | null };
  kpis: { assigned_total: number; open: number; resolved: number; projects: number };
  complaints_by_status: Record<string, number>;
  recent_complaints: Complaint[];
  recent_projects: Project[];
}

export interface DashboardAdmin {
  role: "admin";
  kpis: {
    projects_total: number;
    projects_active: number;
    projects_delayed: number;
    complaints_total: number;
    complaints_open: number;
    complaints_resolved: number;
    total_sanctioned: number;
    total_expenditure: number;
    utilization_pct: number;
    users_count: number;
  };
  projects_by_status: Record<string, number>;
  complaints_by_status: Record<string, number>;
  complaints_by_category: Record<string, number>;
  dept_budget: { name: string; budget: number; expenditure: number }[];
  monthly_expenditure: { month: string; amount: number }[];
  recent_complaints: Complaint[];
  recent_projects: Project[];
  alerts: AiAlert[];
}

export type Dashboard = DashboardCitizen | DashboardOfficial | DashboardAdmin;

export interface PublicStats {
  projects_total: number;
  projects_completed: number;
  complaints_total: number;
  complaints_resolved: number;
  total_sanctioned: number;
  departments_count: number;
  contractors_count: number;
}

export interface WardScore {
  ward: string;
  total: number;
  resolved: number;
  open: number;
  open_urgent: number;
  resolution_rate: number;
  avg_resolution_days: number | null;
  score: number;
  grade: string;
  top_category: string;
  limited_data: boolean;
  rank: number;
}

export interface WardScorecards {
  wards: WardScore[];
  method: string;
}

export interface ChatMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
}

export interface ChatIn {
  session_id: string;
  message: string;
}

/** Minimal shape of a user record returned by /users for assignment UI. */
export interface User extends Me {
  created_at?: string;
}
