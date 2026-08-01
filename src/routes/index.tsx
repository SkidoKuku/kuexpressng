import { createFileRoute, Link } from "@tanstack/react-router";
import { AppShell } from "@/components/kx/AppShell";
import { BannerCarousel } from "@/components/kx/BannerCarousel";
import bannerAsset from "@/assets/kuexpress-banner.png.asset.json";
import {
  Smartphone, Wifi, Zap as ElecIcon, Tv, Wallet as WalletIcon, Package,
  ChevronRight, Star, Sparkles, ArrowRight, Gift, Bike, ShoppingBasket,
} from "lucide-react";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { listCategories, listProducts, listVendors } from "@/lib/marketplace.functions";
import { categoryIcons, serviceIcons, iconForProduct } from "@/lib/icon-maps";
import { services, reviews, formatNaira } from "@/lib/mock-data";
import { useSiteSettings } from "@/hooks/use-site-settings";


export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "KuExpress — Shop, Pay Bills, Recharge & More" },
      { name: "description", content: "Nigeria's premium super app. Marketplace, wallet, airtime, data, electricity, cable TV and services in one place." },
      { property: "og:title", content: "KuExpress — Super App" },
      { property: "og:description", content: "Marketplace + Wallet + Bills + Services in one app." },
    ],
  }),
  component: Home,
});

const quickActions = [
  { label: "Airtime", icon: Smartphone, to: "/bills", tint: "bg-primary-soft text-primary" },
  { label: "Data", icon: Wifi, to: "/bills", tint: "bg-accent-soft text-accent-foreground" },
  { label: "Electricity", icon: ElecIcon, to: "/bills", tint: "bg-primary-soft text-primary" },
  { label: "Cable TV", icon: Tv, to: "/bills", tint: "bg-accent-soft text-accent-foreground" },
  { label: "Fund Wallet", icon: WalletIcon, to: "/wallet", tint: "bg-primary-soft text-primary" },
  { label: "Track Order", icon: Package, to: "/orders", tint: "bg-accent-soft text-accent-foreground" },
];

const promos = [
  { title: "Refer & earn bonuses", subtitle: "Invite friends — earn when they deposit & shop", Icon: Gift },
  { title: "0% fees on bills", subtitle: "Pay airtime, data, electricity", Icon: ElecIcon },
  { title: "Free delivery", subtitle: "On orders above ₦25,000", Icon: Bike },
];

function Home() {
  const fetchCategories = useServerFn(listCategories);
  const fetchProducts = useServerFn(listProducts);
  const fetchVendors = useServerFn(listVendors);
  const { settings } = useSiteSettings();

  const heroUrl = settings.homepage.hero_banner_url || bannerAsset.url;
  const heroLink = settings.homepage.hero_banner_link || null;
  const heroAlt = `${settings.general.website_name || "KuExpress"} — ${settings.general.website_description}`;

  const { data: categories = [] } = useQuery({ queryKey: ["categories"], queryFn: () => fetchCategories() });
  const { data: products = [] } = useQuery({ queryKey: ["products", "home"], queryFn: () => fetchProducts({ data: { limit: 8 } }) });
  const { data: vendors = [] } = useQuery({ queryKey: ["vendors"], queryFn: () => fetchVendors() });


  return (
    <AppShell>
      {/* Hero */}
      <section className="bg-gradient-hero text-primary-foreground">
        <div className="mx-auto max-w-6xl px-4 pt-6 pb-10 md:pt-12 md:pb-16">
          <div className="flex items-center gap-2 text-xs font-medium opacity-90">
            <Sparkles size={14} /> Nigeria's #1 Super App
          </div>
          <h1 className="mt-3 text-3xl md:text-5xl font-extrabold tracking-tight max-w-2xl">
            Shop, pay bills & manage money — <span className="text-accent">all in one place.</span>
          </h1>
          <p className="mt-3 text-sm md:text-base opacity-85 max-w-xl">
            Airtime, data, electricity, cable TV, marketplace and on-demand services. Powered by your KuExpress wallet.
          </p>

          {/* Search */}
          <div className="mt-5 flex items-center gap-2 rounded-full bg-card text-foreground p-1.5 pl-5 shadow-elevated max-w-xl">
            <input
              placeholder="Search products, services, vendors…"
              className="bg-transparent outline-none text-sm flex-1 min-w-0"
            />
            <button className="rounded-full bg-primary text-primary-foreground px-4 py-2 text-sm font-semibold">
              Search
            </button>
          </div>

          {/* Hero banner — managed in Admin → Website Settings */}
          <div className="mt-6 rounded-3xl overflow-hidden shadow-elevated bg-white">
            {heroLink ? (
              <a href={heroLink} className="block">
                <img src={heroUrl} alt={heroAlt} className="w-full h-auto block" loading="eager" decoding="async" />
              </a>
            ) : (
              <img src={heroUrl} alt={heroAlt} className="w-full h-auto block" loading="eager" decoding="async" />
            )}
          </div>


          {/* Promo banners */}
          <div className="mt-6 grid grid-cols-1 md:grid-cols-3 gap-3">
            {promos.map((p) => (
              <div key={p.title} className="rounded-2xl bg-white/10 backdrop-blur border border-white/15 p-4 flex items-center gap-3">
                <div className="h-10 w-10 grid place-items-center rounded-xl bg-white/15">
                  <p.Icon size={18} />
                </div>
                <div>
                  <div className="font-semibold text-sm">{p.title}</div>
                  <div className="text-xs opacity-80">{p.subtitle}</div>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Quick actions */}
      <section className="mx-auto max-w-6xl px-4 -mt-6 relative z-10">
        <div className="bg-card rounded-3xl shadow-elevated p-4 md:p-6 grid grid-cols-3 md:grid-cols-6 gap-3">
          {quickActions.map((a) => (
            <Link key={a.label} to={a.to} className="flex flex-col items-center gap-2 group">
              <div className={`h-14 w-14 md:h-16 md:w-16 rounded-2xl grid place-items-center ${a.tint} group-hover:scale-105 transition-transform`}>
                <a.icon size={22} />
              </div>
              <span className="text-xs font-medium text-center">{a.label}</span>
            </Link>
          ))}
        </div>
      </section>

      {/* Categories */}
      <Section title="Shop by category" link={{ to: "/marketplace", label: "View all" }}>
        <div className="grid grid-cols-4 md:grid-cols-8 gap-3">
          {categories.map((c) => {
            const Icon = categoryIcons[c.slug] ?? ShoppingBasket;
            return (
              <Link
                key={c.slug}
                to="/marketplace/$category"
                params={{ category: c.slug }}
                className="flex flex-col items-center gap-2"
              >
                <div className={`h-16 w-16 md:h-20 md:w-20 rounded-2xl bg-gradient-to-br ${c.color} grid place-items-center text-white shadow-card`}>
                  <Icon size={28} />
                </div>
                <span className="text-xs font-medium text-center">{c.name}</span>
              </Link>
            );
          })}
        </div>
      </Section>

      <section className="mx-auto max-w-6xl px-4 mt-8 md:mt-12">
        <BannerCarousel slot="home_promo" aspectClass="aspect-[16/6]" />
      </section>

      {/* Featured Products */}
      <Section title="Featured products" link={{ to: "/marketplace", label: "Shop all" }}>
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3 md:gap-4">
          {products.map((p) => {
            const price = p.price_kobo / 100;
            const oldPrice = p.old_price_kobo ? p.old_price_kobo / 100 : null;
            const off = oldPrice ? Math.round(((oldPrice - price) / oldPrice) * 100) : 0;
            const Icon = iconForProduct(p.name);
            const primaryImg = (p as any).image_url ?? ((p as any).images?.[0] ?? null);
            return (
              <Link key={p.id} to="/marketplace/product/$slug" params={{ slug: p.slug }} className="bg-card rounded-2xl p-3 shadow-card group">
                <div className="aspect-square rounded-xl bg-gradient-to-br from-primary-soft to-secondary grid place-items-center text-primary mb-3 relative overflow-hidden">
                  {primaryImg
                    ? <img src={primaryImg} alt={p.name} className="h-full w-full object-cover" loading="lazy" />
                    : <Icon size={48} />}
                  {off > 0 && (
                    <span className="absolute top-2 left-2 text-[10px] font-bold bg-accent text-accent-foreground px-2 py-0.5 rounded-full">
                      -{off}%
                    </span>
                  )}
                </div>
                <div className="text-xs font-medium line-clamp-2 min-h-[2.2rem]">{p.name}</div>
                <div className="mt-1.5 flex items-baseline gap-1.5">
                  <span className="font-bold text-sm">{formatNaira(price)}</span>
                  {oldPrice && <span className="text-[10px] text-muted-foreground line-through">{formatNaira(oldPrice)}</span>}
                </div>
                <div className="mt-1 flex items-center gap-1 text-[10px] text-muted-foreground">
                  <Star size={10} className="fill-accent text-accent" /> {p.rating} · {p.sold} sold
                </div>
              </Link>
            );
          })}
        </div>
      </Section>

      {/* Services */}
      <Section title="Popular services" link={{ to: "/services", label: "Browse services" }}>
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
          {services.slice(0, 4).map((s) => {
            const Icon = serviceIcons[s.name] ?? ShoppingBasket;
            return (
              <div key={s.id} className="bg-card rounded-2xl p-4 shadow-card flex items-center gap-3">
                <div className="h-12 w-12 rounded-xl bg-primary-soft text-primary grid place-items-center">
                  <Icon size={20} />
                </div>
                <div className="min-w-0">
                  <div className="font-semibold text-sm truncate">{s.name}</div>
                  <div className="text-xs text-muted-foreground">From {formatNaira(s.from)}</div>
                </div>
              </div>
            );
          })}
        </div>
      </Section>

      <section className="mx-auto max-w-6xl px-4 mt-8 md:mt-12">
        <BannerCarousel slot="home_partners" aspectClass="aspect-[16/5]" />
      </section>

      {/* Top Vendors */}
      <Section title="Top vendors">
        <div className="flex gap-3 overflow-x-auto pb-2 -mx-4 px-4 md:mx-0 md:px-0 md:grid md:grid-cols-4">
          {vendors.slice(0, 4).map((v) => (
            <div key={v.id} className="bg-card rounded-2xl p-4 shadow-card min-w-[180px] flex items-center gap-3">
              <div className="h-12 w-12 rounded-full bg-accent-soft text-accent-foreground grid place-items-center font-bold">
                {v.name.slice(0, 1)}
              </div>
              <div>
                <div className="font-semibold text-sm">{v.name}</div>
                <div className="text-xs text-muted-foreground flex items-center gap-1">
                  <Star size={12} className="fill-accent text-accent" /> {v.rating}
                </div>
              </div>
            </div>
          ))}
        </div>
      </Section>

      {/* Reviews */}
      <Section title="What customers say">
        <div className="grid md:grid-cols-3 gap-3">
          {reviews.map((r) => (
            <div key={r.id} className="bg-card rounded-2xl p-5 shadow-card">
              <div className="flex gap-0.5 mb-2">
                {Array.from({ length: r.rating }).map((_, i) => (
                  <Star key={i} size={14} className="fill-accent text-accent" />
                ))}
              </div>
              <p className="text-sm">{r.text}</p>
              <div className="mt-3 text-xs font-semibold text-muted-foreground">— {r.name}</div>
            </div>
          ))}
        </div>
      </Section>

      {/* CTA */}
      <section className="mx-auto max-w-6xl px-4 py-10">
        <div className="bg-gradient-brand rounded-3xl p-6 md:p-10 text-primary-foreground flex flex-col md:flex-row items-start md:items-center justify-between gap-4 shadow-elevated">
          <div>
            <h3 className="text-xl md:text-2xl font-bold">Become a KuExpress seller</h3>
            <p className="opacity-85 text-sm mt-1">Reach millions of customers. Open your store in minutes.</p>
          </div>
          <Link to="/seller" className="rounded-full bg-accent text-accent-foreground px-5 py-2.5 text-sm font-semibold inline-flex items-center gap-1">
            Start selling <ArrowRight size={16} />
          </Link>
        </div>
      </section>

      <Footer />
    </AppShell>
  );
}

function Section({ title, link, children }: { title: string; link?: { to: string; label: string }; children: React.ReactNode }) {
  return (
    <section className="mx-auto max-w-6xl px-4 mt-8 md:mt-12">
      <div className="flex items-center justify-between mb-4">
        <h2 className="text-lg md:text-xl font-bold">{title}</h2>
        {link && (
          <Link to={link.to} className="text-sm font-medium text-primary inline-flex items-center gap-1">
            {link.label} <ChevronRight size={14} />
          </Link>
        )}
      </div>
      {children}
    </section>
  );
}

function Footer() {
  const { settings } = useSiteSettings();
  const { contact, social, general } = settings;
  const name = general.website_name || contact.business_name || "KuExpress";
  const socials: { label: string; href: string }[] = [
    { label: "Facebook", href: social.facebook },
    { label: "Instagram", href: social.instagram },
    { label: "X", href: social.x },
    { label: "TikTok", href: social.tiktok },
    { label: "LinkedIn", href: social.linkedin },
    { label: "YouTube", href: social.youtube },
    { label: "WhatsApp", href: social.whatsapp },
  ].filter((s) => !!s.href);

  return (
    <footer className="mt-10 border-t border-border bg-card">
      <div className="mx-auto max-w-6xl px-4 py-10 grid md:grid-cols-4 gap-8 text-sm">
        <div>
          <div className="font-bold text-base mb-2">{name}</div>
          <p className="text-muted-foreground text-xs">{general.website_description}</p>
          {socials.length > 0 && (
            <div className="mt-3 flex flex-wrap gap-x-3 gap-y-1 text-xs">
              {socials.map((s) => (
                <a key={s.label} href={s.href} target="_blank" rel="noreferrer" className="text-primary hover:underline">
                  {s.label}
                </a>
              ))}
            </div>
          )}
        </div>
        <FooterCol title="Shop" items={["Marketplace", "Categories", "Vendors", "Deals"]} />
        <FooterCol title="Pay" items={["Airtime", "Data", "Electricity", "Cable TV"]} />
        <div>
          <div className="font-semibold mb-2">Contact</div>
          <ul className="space-y-1.5 text-muted-foreground text-xs">
            {contact.support_email && <li><a href={`mailto:${contact.support_email}`} className="hover:underline">{contact.support_email}</a></li>}
            {contact.phone && <li><a href={`tel:${contact.phone}`} className="hover:underline">{contact.phone}</a></li>}
            {contact.address && <li>{contact.address}</li>}
            {!contact.support_email && !contact.phone && !contact.address && <li>Contact details coming soon</li>}
          </ul>
        </div>
      </div>
      {general.footer_text && (
        <div className="mx-auto max-w-6xl px-4 pb-6 text-xs text-muted-foreground">{general.footer_text}</div>
      )}
      <div className="border-t border-border py-4 text-center text-xs text-muted-foreground">
        {general.copyright_text || `© ${new Date().getFullYear()} ${name}. All rights reserved.`}
      </div>
    </footer>
  );
}


function FooterCol({ title, items }: { title: string; items: string[] }) {
  return (
    <div>
      <div className="font-semibold mb-2">{title}</div>
      <ul className="space-y-1.5 text-muted-foreground">
        {items.map((i) => <li key={i}>{i}</li>)}
      </ul>
    </div>
  );
}
