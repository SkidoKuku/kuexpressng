import { createFileRoute } from "@tanstack/react-router";
import { AppShell } from "@/components/kx/AppShell";
import { BillPay, type BillService } from "@/components/kx/BillPay";

const SERVICES: BillService[] = ["airtime", "data", "electricity", "tv", "internet", "betting"];

export const Route = createFileRoute("/bills")({
  validateSearch: (search: Record<string, unknown>): { service?: BillService } => {
    const s = search["service"];
    return typeof s === "string" && (SERVICES as string[]).includes(s) ? { service: s as BillService } : {};
  },
  head: () => ({
    meta: [
      { title: "Bills & Recharge — Airtime, Data, Electricity | KuExpress" },
      { name: "description", content: "Buy airtime and data bundles, pay electricity, TV, internet and betting from your KuExpress wallet." },
      { property: "og:title", content: "Bills & Recharge — KuExpress" },
      { property: "og:description", content: "Data plans in GB with validity, airtime top-ups and electricity tokens, paid instantly from your wallet." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: BillsPage,
});

function BillsPage() {
  const { service } = Route.useSearch();
  return (
    <AppShell>
      <BillPay key={service ?? "airtime"} initial={service ?? "airtime"} />
    </AppShell>
  );
}
