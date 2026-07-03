import { createFileRoute } from "@tanstack/react-router";
import { AppShell } from "@/components/kx/AppShell";
import { formatNaira } from "@/lib/mock-data";
import { Copy, Share2, Users, Gift, CheckCircle2, Clock } from "lucide-react";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { getReferralSummary } from "@/lib/referral.functions";
import { useAuth } from "@/hooks/use-auth";
import { toast } from "sonner";

export const Route = createFileRoute("/referral")({
  ssr: false,
  head: () => ({ meta: [{ title: "Refer & Earn — KuExpress" }] }),
  component: ReferralPage,
});

function ReferralPage() {
  const { user } = useAuth();
  const fn = useServerFn(getReferralSummary);
  const { data, isLoading } = useQuery({ queryKey: ["referral"], queryFn: () => fn(), enabled: !!user });

  if (!user) {
    return (
      <AppShell>
        <div className="mx-auto max-w-md px-4 pt-16 text-center">
          <h1 className="text-2xl font-bold">Refer & Earn</h1>
          <p className="text-sm text-muted-foreground mt-2">Sign in to see your referral code and earnings.</p>
        </div>
      </AppShell>
    );
  }
  if (isLoading || !data) {
    return <AppShell><div className="p-10 text-center text-sm text-muted-foreground">Loading…</div></AppShell>;
  }

  const shareUrl = `${window.location.origin}/auth?ref=${encodeURIComponent(data.code)}`;
  const copyCode = () => { navigator.clipboard.writeText(data.code); toast.success("Code copied"); };
  const share = async () => {
    if (navigator.share) {
      try { await navigator.share({ title: "Join KuExpress", text: `Sign up with my code ${data.code} and get started on KuExpress!`, url: shareUrl }); }
      catch {}
    } else {
      navigator.clipboard.writeText(shareUrl); toast.success("Link copied");
    }
  };

  return (
    <AppShell>
      <div className="mx-auto max-w-4xl px-4 pt-4 md:pt-8 pb-16">
        <h1 className="text-2xl md:text-3xl font-bold">Refer & Earn</h1>
        <p className="text-sm text-muted-foreground">Share your code. Earn a bonus when a friend joins, funds their wallet, and shops on KuExpress.</p>

        <div className="mt-5 rounded-3xl bg-gradient-hero text-primary-foreground p-6 shadow-elevated">
          <div className="text-sm opacity-85">Your referral code</div>
          <div className="mt-2 flex items-center gap-2">
            <div className="rounded-2xl bg-white/15 backdrop-blur px-5 py-3 font-bold tracking-widest text-xl">{data.code || "—"}</div>
            <button onClick={copyCode} className="h-12 w-12 rounded-2xl bg-white/15 grid place-items-center" aria-label="Copy code"><Copy size={16} /></button>
            <button onClick={share} className="h-12 w-12 rounded-2xl bg-accent text-accent-foreground grid place-items-center" aria-label="Share"><Share2 size={16} /></button>
          </div>

          <div className="mt-6 grid grid-cols-3 gap-3">
            <Stat icon={Users} label="Invites" value={String(data.invites_count)} />
            <Stat icon={CheckCircle2} label="Qualified" value={String(data.qualified_count)} />
            <Stat icon={Gift} label="Earned" value={formatNaira(data.total_earned_kobo / 100)} />
          </div>
        </div>

        <div className="mt-6 bg-card rounded-2xl p-5 shadow-card">
          <h2 className="font-semibold mb-2">How it works</h2>
          <ol className="text-sm text-muted-foreground space-y-2 list-decimal pl-4">
            <li>Share your code with friends and family.</li>
            <li>They sign up on KuExpress using your code.</li>
            <li>Once they deposit into their wallet and make a purchase, you get your bonus — automatically credited to your KuExpress wallet.</li>
          </ol>
        </div>

        <div className="mt-6 grid md:grid-cols-2 gap-4">
          <div className="bg-card rounded-2xl p-5 shadow-card">
            <h2 className="font-semibold mb-3">Recent invites</h2>
            {data.invites.length === 0 ? (
              <p className="text-xs text-muted-foreground py-4 text-center">No one has signed up with your code yet. Share it!</p>
            ) : (
              <div className="divide-y divide-border">
                {data.invites.map((i: any) => (
                  <div key={i.id} className="flex items-center gap-2 py-2">
                    <div className="h-8 w-8 rounded-full bg-muted grid place-items-center text-xs font-semibold">
                      {(i.full_name ?? "?").slice(0, 1).toUpperCase()}
                    </div>
                    <div className="flex-1 min-w-0 text-sm truncate">{i.full_name ?? "New user"}</div>
                    <span className={`text-[11px] inline-flex items-center gap-1 ${i.referral_bonus_paid_at ? "text-success" : "text-muted-foreground"}`}>
                      {i.referral_bonus_paid_at ? <><CheckCircle2 size={12} /> Bonus paid</> : <><Clock size={12} /> Pending</>}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="bg-card rounded-2xl p-5 shadow-card">
            <h2 className="font-semibold mb-3">Bonus history</h2>
            {data.recent_bonuses.length === 0 ? (
              <p className="text-xs text-muted-foreground py-4 text-center">Bonuses will appear here.</p>
            ) : (
              <div className="divide-y divide-border">
                {data.recent_bonuses.map((b: any, idx: number) => (
                  <div key={idx} className="flex items-center gap-2 py-2">
                    <Gift size={14} className="text-primary" />
                    <div className="flex-1 min-w-0 text-xs">
                      <div className="font-medium">{b.title}</div>
                      <div className="text-muted-foreground">{new Date(b.created_at).toLocaleDateString()}</div>
                    </div>
                    <div className="text-sm font-semibold text-success">+{formatNaira(Number(b.amount_kobo) / 100)}</div>
                  </div>
                ))}
              </div>
            )}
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
