import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { ClerkProvider, useAuth } from "@clerk/react";
import { useQueryClient } from "@tanstack/react-query";
import { setTokenGetter } from "@/lib/api";

// Brand Clerk once: styles sign-in, sign-up and the user menu.
const appearance = {
  variables: {
    colorPrimary: "#0F1E36",
    colorPrimaryForeground: "#FFFFFF",
    colorForeground: "#0F172A",
    colorBackground: "#FFFFFF",
    colorInput: "#FFFFFF",
    colorInputForeground: "#0F172A",
    colorBorder: "#E2E8F0",
    fontFamily: '"Plus Jakarta Sans Variable", system-ui, sans-serif',
    borderRadius: "0.6rem",
  },
};

interface ClerkConfig {
  enabled: boolean;
  publishable_key: string;
  proxy_url: string;
}

/** Hands Clerk's getToken to the fetch layer and drops cached data on account change. */
function AuthTokenBridge() {
  const { getToken, isSignedIn, userId } = useAuth();
  const qc = useQueryClient();
  useEffect(() => {
    setTokenGetter(isSignedIn ? () => getToken() : null);
    qc.invalidateQueries();
  }, [getToken, isSignedIn, userId, qc]);
  return null;
}

// Starts Clerk from the backend's runtime config, so deploy's live keys need no rebuild.
export default function ClerkAuthProvider({ children }: { children: React.ReactNode }) {
  const navigate = useNavigate();
  const [config, setConfig] = useState<ClerkConfig | null>(null);
  const [unavailable, setUnavailable] = useState(false);

  // Retries while the backend restarts: Clerk components crash without <ClerkProvider>.
  useEffect(() => {
    let cancelled = false;
    const load = async (attempt = 0) => {
      try {
        const cfg = (await (await fetch("https://civictrack-jbbg.onrender.com/api/clerk/config")).json()) as ClerkConfig;
        if (cfg.enabled) {
          if (!cancelled) setConfig(cfg);
          return;
        }
      } catch {
        /* retry below */
      }
      if (cancelled) return;
      if (attempt >= 20) {
        setUnavailable(true);
        return;
      }
      setTimeout(() => load(attempt + 1), 1500);
    };
    load();
    return () => {
      cancelled = true;
    };
  }, []);

  if (unavailable)
    return <p style={{ padding: 24 }}>Sign-in is unavailable right now. Refresh the page to try again.</p>;
  if (!config) return null;
  return (
    <ClerkProvider
      publishableKey={config.publishable_key}
      proxyUrl={config.proxy_url || undefined}
      appearance={appearance}
      routerPush={(to: string) => navigate(to)}
      routerReplace={(to: string) => navigate(to, { replace: true })}
      signInUrl="/sign-in"
      signUpUrl="/sign-up"
      signInFallbackRedirectUrl="/dashboard"
      signUpFallbackRedirectUrl="/dashboard"
      afterSignOutUrl="/"
    >
      <AuthTokenBridge />
      {children}
    </ClerkProvider>
  );
}
