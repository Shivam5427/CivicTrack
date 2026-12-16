// Compatibility shim for Recharts: re-exports the upstream package so app code
// imports from `recharts` while Vite resolves the real package via `recharts-upstream`.
export * from "recharts-upstream";
