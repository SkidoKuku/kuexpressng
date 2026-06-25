import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { AppShell } from "@/components/kx/AppShell";
import {
  User, MapPin, Bell, Settings, Receipt, Heart, Gift, Store,
  Shield, LogOut, ChevronRight, BarChart3,
} from "lucide-react";
import { useAuth } from "@/hooks/use-auth";
import { supabase } from "@/integrations/supabase/client";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { getWalletSummary } from "@/lib/wallet.functions";
import { toast } from "sonner";

export const Route = createFileRoute("/profile")({
  head: () => ({ meta: [{ title: "Profile — KuExpress" }] }),
  component: ProfilePage,
});

const sections = [
  {
    title: "Account",
    items: [
      { icon: User, label: "Personal info", to: "/profile" },
      { icon: MapPin, label: "Addresses", to: "/profile" },
      { icon: Receipt, label: "Transaction history", to: "/wallet" },
      { icon: Heart, label: "Wishlist", to: "/marketplace" },
    ],
  },
  {
    title: "Earn & sell",
    items: [
      { icon: Gift, label: "Referral & rewards", to: "/referral" },
      { icon: Store, label: "Seller dashboard", to: "/seller" },
      { icon: BarChart3, label: "Admin dashboard", to: "/admin" },
    ],
  },
  {
    title: "Preferences",
    items: [
      { icon: Bell, label: "Notifications", to: "/profile" },
      { icon: Shield, label: "Security", to: "/profile" },
      { icon: Settings, label: "Settings", to: "/profile" },
    ],
  },
];

function ProfilePage() {
  const { user, loading } = useAuth();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const fetchSummary = useServerFn(getWalletSummary);

  const { data: summary } = useQuery({
    queryKey: ["wallet-summary"],
    queryFn: () => fetchSummary(),
    enabled: !!user,
  });

  async function signOut() {
    await qc.cancelQueries();
    qc.clear();
    await supabase.auth.signOut();
    toast.success("Signed out");
    navigate({ to: "/auth", replace: true });
  }

  if (!loading && !user) {
    return (
      <AppShell>
        <div className="mx-auto max-w-md px-4 pt-12 text-center">
          <h1 className="text-2xl font-bold">You're signed out</h1>
          <p className="text-sm text-muted-foreground mt-2">Sign in to view your profile, wallet and orders.</p>
          <Link to="/auth" className="inline-block mt-5 rounded-full bg-primary text-primary-foreground px-6 py-3 text-sm font-semibold">Sign in</Link>
        </div>
      </AppShell>
    );
  }

  const name = (user?.user_metadata?.full_name as string) || user?.email?.split("@")[0] || "KuExpress User";
  const initials = name.split(/\s+/).filter(Boolean).slice(0, 2).map((s) => s[0]?.toUpperCase()).join("");

  return (
    <AppShell>
      <div className="mx-auto max-w-3xl px-4 pt-4 md:pt-8">
        <div className="bg-gradient-hero text-primary-foreground rounded-3xl p-6 shadow-elevated flex items-center gap-4">
          <div className="h-16 w-16 rounded-full bg-white/20 grid place-items-center text-2xl font-bold">{initials || "KX"}</div>
          <div className="flex-1 min-w-0">
            <div className="text-xl font-bold truncate">{name}</div>
            <div className="text-xs opacity-85 truncate">{user?.email}</div>
            <div className="mt-1 inline-block text-[11px] font-semibold bg-accent text-accent-foreground px-2 py-0.5 rounded-full">
              {summary?.wallet_code || "KuExpress Member"}
            </div>
          </div>
        </div>

        <div className="mt-6 space-y-5">
          {sections.map((s) => (
            <div key={s.title}>
              <h3 className="text-xs font-bold uppercase tracking-wide text-muted-foreground mb-2">{s.title}</h3>
              <div className="bg-card rounded-2xl shadow-card divide-y divide-border">
                {s.items.map((it) => (
                  <Link key={it.label} to={it.to} className="flex items-center gap-3 p-4 hover:bg-muted/50">
                    <div className="h-9 w-9 rounded-xl bg-primary-soft text-primary grid place-items-center">
                      <it.icon size={16} />
                    </div>
                    <span className="flex-1 text-sm font-medium">{it.label}</span>
                    <ChevronRight size={16} className="text-muted-foreground" />
                  </Link>
                ))}
              </div>
            </div>
          ))}

          <button onClick={signOut} className="w-full flex items-center justify-center gap-2 bg-card rounded-2xl p-4 shadow-card text-destructive text-sm font-semibold">
            <LogOut size={16} /> Log out
          </button>
        </div>
      </div>
    </AppShell>
  );
}
