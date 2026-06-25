import { createFileRoute, Link } from "@tanstack/react-router";
import { AppShell } from "@/components/kx/AppShell";
import {
  User, MapPin, Bell, Settings, Receipt, Heart, Gift, Store,
  Shield, LogOut, ChevronRight, BarChart3,
} from "lucide-react";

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
  return (
    <AppShell>
      <div className="mx-auto max-w-3xl px-4 pt-4 md:pt-8">
        <div className="bg-gradient-hero text-primary-foreground rounded-3xl p-6 shadow-elevated flex items-center gap-4">
          <div className="h-16 w-16 rounded-full bg-white/20 grid place-items-center text-2xl font-bold">AK</div>
          <div className="flex-1">
            <div className="text-xl font-bold">Amaka Okeke</div>
            <div className="text-xs opacity-85">amaka@email.com · +234 801 234 5678</div>
            <div className="mt-1 inline-block text-[11px] font-semibold bg-accent text-accent-foreground px-2 py-0.5 rounded-full">
              Verified · KX-3729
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

          <Link to="/auth" className="flex items-center justify-center gap-2 bg-card rounded-2xl p-4 shadow-card text-destructive text-sm font-semibold">
            <LogOut size={16} /> Log out
          </Link>
        </div>
      </div>
    </AppShell>
  );
}
