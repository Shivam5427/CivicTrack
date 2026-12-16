import { Navigate, Route, Routes } from "react-router-dom";
import { Show } from "@clerk/react";
import ClerkAuthProvider from "@/components/auth/ClerkAuthProvider";
import AppShell from "@/components/AppShell";
import HelpDock from "@/components/HelpDock";
import Scorecards from "@/pages/Scorecards";
import { Toaster } from "@/components/ui/sonner";
import Landing from "@/pages/Landing";
import { SignInPage, SignUpPage } from "@/pages/AuthPages";
import Dashboard from "@/pages/Dashboard";
import MapPage from "@/pages/MapPage";
import Projects from "@/pages/Projects";
import ProjectDetail from "@/pages/ProjectDetail";
import ProjectForm from "@/pages/ProjectForm";
import Budgets from "@/pages/Budgets";
import Complaints from "@/pages/Complaints";
import ComplaintNew from "@/pages/ComplaintNew";
import ComplaintDetail from "@/pages/ComplaintDetail";
import AiAnalytics from "@/pages/AiAnalytics";
import { Contractors, DepartmentDetail, Departments } from "@/pages/Directory";
import { Profile, Settings } from "@/pages/Account";

function Protected({ children }: { children: React.ReactNode }) {
  return (
    <>
      <Show when="signed-in">{children}</Show>
      <Show when="signed-out"><Navigate to="/sign-in" replace /></Show>
    </>
  );
}

// One <Route> per page; BrowserRouter already wraps this in main.tsx.
export default function App() {
  return (
    <ClerkAuthProvider>
      <Routes>
        <Route path="/" element={<Landing />} />
        <Route path="/sign-in/*" element={<SignInPage />} />
        <Route path="/sign-up/*" element={<SignUpPage />} />
        <Route element={<AppShell />}>
          {/* Public transparency pages */}
          <Route path="/map" element={<MapPage />} />
          <Route path="/projects" element={<Projects />} />
          <Route path="/projects/:id" element={<ProjectDetail />} />
          <Route path="/budgets" element={<Budgets />} />
          <Route path="/complaints" element={<Complaints />} />
          <Route path="/complaints/new" element={<ComplaintNew />} />
          <Route path="/complaints/:id" element={<ComplaintDetail />} />
          <Route path="/scorecards" element={<Scorecards />} />
          <Route path="/ai-analytics" element={<AiAnalytics />} />
          <Route path="/departments" element={<Departments />} />
          <Route path="/departments/:id" element={<DepartmentDetail />} />
          <Route path="/contractors" element={<Contractors />} />
          {/* Signed-in pages */}
          <Route path="/dashboard" element={<Protected><Dashboard /></Protected>} />
          <Route path="/projects/new" element={<Protected><ProjectForm /></Protected>} />
          <Route path="/projects/:id/edit" element={<Protected><ProjectForm /></Protected>} />
          <Route path="/profile" element={<Protected><Profile /></Protected>} />
          <Route path="/settings" element={<Protected><Settings /></Protected>} />
        </Route>
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
      <HelpDock />
      <Toaster richColors />
    </ClerkAuthProvider>
  );
}
