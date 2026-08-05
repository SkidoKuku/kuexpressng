import { Link, useNavigate, useRouterState } from "@tanstack/react-router";
import { Home, ShoppingBag, Wallet, Receipt, User, Bell, Search, ShoppingCart } from "lucide-react";
import { Logo } from "./Logo";
import { useAuth } from "@/hooks/use-auth";
import { useCartCount } from "@/hooks/use-cart-count";
import { useWalletSync } from "@/hooks/use-wallet-sync";
import { useState, type ReactNode, type FormEvent } from "react";

const tabs = [
  { to: "/", label: "Home", icon: Home, exact: true },
  { to: "/marketplace", label: "Shop", icon: ShoppingBag },
  { to: "/cart", label: "Cart", icon: ShoppingCart, badge: true },
  { to: "/bills", label: "Bills", icon: Receipt },
  { to: "/wallet", label: "Wallet", icon: Wallet },
  { to: "/profile", label: "Profile", icon: User },
];

export function AppShell({ children, hideTopBar = false }: { children: ReactNode; hideTopBar?: boolean }) {
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const { user } = useAuth();
  const cartCount = useCartCount();
  useWalletSync();
  const navigate = useNavigate();
  const [search, setSearch] = useState("");
  const initials = (user?.user_metadata?.full_name || user?.email || "KX")
    .split(/\s+|@/).filter(Boolean).slice(0, 2).map((s: string) => s[0]?.toUpperCase()).join("");

  function onSearch(e: FormEvent) {
    e.preventDefault();
    const q = search.trim();
    if (!q) return;
    navigate({ to: "/marketplace", search: { q } });
  }

  return (
    <div className="min-h-screen flex flex-col bg-background">
      {!hideTopBar && (
        <header className="sticky top-0 z-40 glass border-b border-border/60">
          <div className="mx-auto max-w-6xl px-4 h-16 flex items-center justify-between gap-3">
            <Link to="/" className="shrink-0"><Logo size="md" /></Link>
            <form onSubmit={onSearch} className="hidden md:flex flex-1 max-w-md items-center gap-2 rounded-full bg-muted px-4 py-2">
              <Search size={16} className="text-muted-foreground" />
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search products, vendors, categories..."
                className="bg-transparent outline-none text-sm flex-1"
              />
            </form>
            <div className="flex items-center gap-1">
              <Link to="/cart" className="h-9 w-9 grid place-items-center rounded-full hover:bg-muted relative" aria-label="Cart">
                <ShoppingCart size={18} />
                {cartCount > 0 && (
                  <span className="absolute -top-0.5 -right-0.5 min-w-[18px] h-[18px] px-1 grid place-items-center rounded-full bg-accent text-accent-foreground text-[10px] font-bold">
                    {cartCount > 99 ? "99+" : cartCount}
                  </span>
                )}
              </Link>
              <button className="h-9 w-9 grid place-items-center rounded-full hover:bg-muted relative" aria-label="Notifications">
                <Bell size={18} />
                <span className="absolute top-1.5 right-1.5 h-2 w-2 rounded-full bg-accent" />
              </button>
              {user ? (
                <Link to="/profile" className="h-9 w-9 grid place-items-center rounded-full bg-primary-soft text-primary font-semibold text-sm">
                  {initials || "KX"}
                </Link>
              ) : (
                <Link to="/auth" className="rounded-full bg-primary text-primary-foreground px-3.5 py-1.5 text-xs font-semibold">Sign in</Link>
              )}
            </div>
          </div>
          <form onSubmit={onSearch} className="md:hidden px-4 pb-2 -mt-1">
            <div className="flex items-center gap-2 rounded-full bg-muted px-4 py-2">
              <Search size={14} className="text-muted-foreground" />
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search products, vendors..."
                className="bg-transparent outline-none text-sm flex-1"
              />
            </div>
          </form>
        </header>
      )}

      <main className="flex-1 pb-24 md:pb-8">{children}</main>

      {/* Mobile bottom nav */}
      <nav className="md:hidden fixed bottom-0 inset-x-0 z-40 glass border-t border-border/60 pb-[env(safe-area-inset-bottom)]">
        <div className="grid grid-cols-6">
          {tabs.map((t) => {
            const active = t.exact ? pathname === t.to : pathname.startsWith(t.to);
            const Icon = t.icon;
            return (
              <Link
                key={t.to}
                to={t.to}
                className={`flex flex-col items-center justify-center gap-1 py-2.5 text-[10px] font-medium transition-colors ${
                  active ? "text-primary" : "text-muted-foreground"
                }`}
              >
                <div className={`relative h-7 w-12 grid place-items-center rounded-full ${active ? "bg-primary-soft" : ""}`}>
                  <Icon size={18} />
                  {t.badge && cartCount > 0 && (
                    <span className="absolute -top-1 right-1 min-w-[16px] h-[16px] px-1 grid place-items-center rounded-full bg-accent text-accent-foreground text-[9px] font-bold">
                      {cartCount > 9 ? "9+" : cartCount}
                    </span>
                  )}
                </div>
                {t.label}
              </Link>
            );
          })}
        </div>
      </nav>
    </div>
  );
}
