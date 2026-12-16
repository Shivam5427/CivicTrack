import { useAuth, useUser } from "@clerk/react";
import { useQuery } from "@tanstack/react-query";
import { apiGet } from "@/lib/api";
import type { Me, Role } from "@/lib/types";

/** Current signed-in app user (role comes from backend /users/me). Safe when signed out. */
export function useMe() {
  const { isSignedIn, isLoaded } = useAuth();
  const { user } = useUser();
  const q = useQuery({
    queryKey: ["me"],
    queryFn: () => apiGet<Me>("/users/me"),
    enabled: Boolean(isLoaded && isSignedIn),
    staleTime: 60_000,
    retry: false,
  });
  const me = q.data ?? null;
  const role: Role | null = me?.role ?? null;
  const displayName = me?.full_name || user?.fullName || user?.primaryEmailAddress?.emailAddress || "Account";
  return {
    me,
    role,
    isSignedIn: Boolean(isSignedIn),
    isLoaded,
    isLoading: q.isLoading,
    displayName,
    isAdmin: role === "admin",
    isOfficial: role === "official",
    isCitizen: role === "citizen",
  };
}
