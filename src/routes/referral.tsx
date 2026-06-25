import { createFileRoute } from "@tanstack/react-router";
import { AppShell } from "@/components/kx/AppShell";
import { formatNaira } from "@/lib/mock-data";
import { Copy, Share2, Users, Gift, Trophy } from "lucide-react";

export const Route = createFileRoute("/referral")({
  head: () => ({ meta: [{ title: "Referral — KuExpress" }] }),
  component: ReferralPage,
});

const leaderboard = [
  { name: "Tunde A.", refs: 142, earned: 71000 },
  { name: "Chioma E.", refs: 98, earned: 49000 },
  { name: "Bola O.", refs: 76, earned: 38000 },
  { name: "You", refs: 12, earned: 6000 },
];

function ReferralPage() {
  return (
    <AppShell>
      <div className="mx-auto max-w-4xl px-4 pt-4 md:pt-8">
        <h1 className="text-2xl md:text-3xl font-bold">Refer & Earn</h1>
        <p className="text-sm text-muted-foreground">Earn ₦500 for every friend that signs up and funds their wallet</p>

        <div className="mt-5 rounded-3xl bg-gradient-hero text-primary-foreground p-6 shadow-elevated">
          <div className="text-sm opacity-85">Your referral code</div>
          <div className="mt-2 flex items-center gap-2">
            <div className="rounded-2xl bg-white/15 backdrop-blur px-5 py-3 font-bold tracking-widest text-xl">AMAKA500</div>
            <button className="h-12 w-12 rounded-2xl bg-white/15 grid place-items-center"><Copy size={16} /></button>
            <button className="h-12 w-12 rounded-2xl bg-accent text-accent-foreground grid place-items-center"><Share2 size={16} /></button>
          </div>

          <div className="mt-6 grid grid-cols-3 gap-3">
            <Stat icon={Users} label="Invites" value="12" />
            <Stat icon={Gift} label="Earned" value={formatNaira(6000)} />
            <Stat icon={Trophy} label="Rank" value="#42" />
          </div>
        </div>

        <div className="mt-6 bg-card rounded-2xl p-5 shadow-card">
          <h2 className="font-semibold mb-3">Leaderboard</h2>
          <div className="divide-y divide-border">
            {leaderboard.map((l, i) => (
              <div key={l.name} className={`flex items-center gap-3 py-3 ${l.name === "You" ? "font-semibold" : ""}`}>
                <div className={`h-8 w-8 rounded-full grid place-items-center text-xs font-bold ${i === 0 ? "bg-accent text-accent-foreground" : "bg-muted"}`}>
                  {i + 1}
                </div>
                <div className="flex-1 text-sm">{l.name}</div>
                <div className="text-xs text-muted-foreground">{l.refs} refs</div>
                <div className="text-sm">{formatNaira(l.earned)}</div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </AppShell>
  );
}

function Stat({ icon: Icon, label, value }: { icon: React.ComponentType<{ size?: number }>; label: string; value: string }) {
  return (
    <div className="rounded-2xl bg-white/10 backdrop-blur p-3">
      <Icon size={16} />
      <div className="text-lg font-bold mt-1">{value}</div>
      <div className="text-[11px] opacity-80">{label}</div>
    </div>
  );
}
