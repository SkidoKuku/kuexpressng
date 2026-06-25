import { createFileRoute } from "@tanstack/react-router";
import { AppShell } from "@/components/kx/AppShell";
import { services, formatNaira } from "@/lib/mock-data";
import { Star, Calendar, MapPin } from "lucide-react";

export const Route = createFileRoute("/services")({
  head: () => ({ meta: [{ title: "Services — KuExpress" }] }),
  component: ServicesPage,
});

function ServicesPage() {
  return (
    <AppShell>
      <div className="mx-auto max-w-6xl px-4 pt-4 md:pt-8">
        <h1 className="text-2xl md:text-3xl font-bold">Services</h1>
        <p className="text-sm text-muted-foreground">Book trusted professionals on demand</p>

        <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mt-5">
          {services.map((s) => (
            <div key={s.id} className="bg-card rounded-2xl p-4 shadow-card">
              <div className="h-14 w-14 rounded-2xl bg-primary-soft grid place-items-center text-3xl mb-3">{s.icon}</div>
              <div className="font-semibold text-sm">{s.name}</div>
              <div className="text-xs text-muted-foreground">From {formatNaira(s.from)}</div>
              <div className="flex items-center gap-1 text-xs text-muted-foreground mt-1">
                <Star size={11} className="fill-accent text-accent" /> {s.rating}
              </div>
              <button className="mt-3 w-full rounded-full bg-primary text-primary-foreground text-xs font-semibold py-2">
                Book now
              </button>
            </div>
          ))}
        </div>

        {/* Featured booking flow */}
        <div className="mt-8 bg-card rounded-3xl p-6 shadow-card max-w-2xl">
          <h2 className="font-semibold text-lg mb-1">Laundry booking</h2>
          <p className="text-xs text-muted-foreground mb-4">Premium wash & fold with free pickup and delivery</p>

          <div className="grid grid-cols-2 gap-3">
            <Field label="Number of clothes">
              <input type="number" defaultValue={10} className="w-full rounded-xl border border-input bg-background px-4 py-2.5 text-sm outline-none focus:ring-2 focus:ring-ring" />
            </Field>
            <Field label="Pickup date">
              <div className="relative">
                <Calendar size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
                <input type="date" className="w-full rounded-xl border border-input bg-background pl-9 pr-4 py-2.5 text-sm outline-none focus:ring-2 focus:ring-ring" />
              </div>
            </Field>
          </div>
          <Field label="Pickup address">
            <div className="relative">
              <MapPin size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
              <input placeholder="12 Allen Avenue, Ikeja, Lagos" className="w-full rounded-xl border border-input bg-background pl-9 pr-4 py-2.5 text-sm outline-none focus:ring-2 focus:ring-ring" />
            </div>
          </Field>
          <Field label="Special instructions">
            <textarea rows={2} placeholder="Any specific care or preferences..." className="w-full rounded-xl border border-input bg-background px-4 py-2.5 text-sm outline-none focus:ring-2 focus:ring-ring resize-none" />
          </Field>

          <button className="w-full rounded-full bg-primary text-primary-foreground font-semibold py-3 text-sm">
            Submit booking · {formatNaira(15000)}
          </button>
        </div>
      </div>
    </AppShell>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="mb-4">
      <label className="block text-xs font-semibold text-muted-foreground mb-2 uppercase tracking-wide">{label}</label>
      {children}
    </div>
  );
}
