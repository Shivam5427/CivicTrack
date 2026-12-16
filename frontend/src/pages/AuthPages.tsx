import { SignIn, SignUp } from "@clerk/react";
import { Link } from "react-router-dom";
import { Logo } from "@/components/civic";

function AuthShell({ children, title, subtitle }: { children: React.ReactNode; title: string; subtitle: string }) {
  return (
    <div className="min-h-svh bg-slate-50">
      <header className="flex h-16 items-center border-b border-slate-200 bg-white px-6">
        <Link to="/" aria-label="CivicTrack home"><Logo /></Link>
      </header>
      <main className="mx-auto flex max-w-6xl flex-col items-center gap-8 px-4 py-10 lg:flex-row lg:items-start lg:justify-center lg:gap-16 lg:py-16">
        <div className="max-w-md">
          <p className="text-xs font-semibold tracking-[0.12em] text-sky-civic uppercase">CivicTrack · Chandigarh</p>
          <h1 className="mt-3 text-3xl font-bold text-navy md:text-4xl">{title}</h1>
          <p className="mt-3 text-slate-600 leading-relaxed">{subtitle}</p>
          <div className="mt-6 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
            <span className="font-semibold">Demo environment.</span> Records shown in this app are fictional and for demonstration only.
          </div>
        </div>
        <div className="w-full max-w-md">{children}</div>
      </main>
    </div>
  );
}

export function SignInPage() {
  return (
    <AuthShell title="Sign in to CivicTrack" subtitle="Track your complaints, follow projects in your area, and participate in transparent civic governance.">
      <div data-testid="sign-in-page">
        <SignIn routing="path" path="/sign-in" signUpUrl="/sign-up" fallbackRedirectUrl="/dashboard" />
      </div>
    </AuthShell>
  );
}

export function SignUpPage() {
  return (
    <AuthShell title="Create your account" subtitle="Join CivicTrack to report civic issues, track resolutions, and see how public projects are progressing.">
      <div data-testid="sign-up-page">
        <SignUp routing="path" path="/sign-up" signInUrl="/sign-in" fallbackRedirectUrl="/dashboard" />
      </div>
    </AuthShell>
  );
}
