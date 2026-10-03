import { createFileRoute, redirect } from "@tanstack/react-router";

/** Legacy address — the recharge experience now lives inside Bills. */
export const Route = createFileRoute("/_authenticated/vtu")({
  validateSearch: (search: Record<string, unknown>): { service?: "airtime" | "data" | "electricity" } => {
    const s = search["service"];
    return s === "airtime" || s === "data" || s === "electricity" ? { service: s } : {};
  },
  beforeLoad: ({ search }) => {
    throw redirect({ to: "/bills", search: search.service ? { service: search.service } : {} });
  },
});
