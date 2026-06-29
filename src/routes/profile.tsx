import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { AppShell } from "@/components/kx/AppShell";
import {
  User, MapPin, Receipt, Heart, Gift, Store, Shield, LogOut, ChevronRight,
  Pencil, Plus, Trash2, X, Loader2, Check, Lock,
} from "lucide-react";
import { useState } from "react";
import { useAuth } from "@/hooks/use-auth";
import { supabase } from "@/integrations/supabase/client";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { getWalletSummary } from "@/lib/wallet.functions";
import {
  getMyProfile, updateMyProfile, listAddresses, upsertAddress,
  deleteAddress, setDefaultAddress,
} from "@/lib/profile.functions";
import { toast } from "sonner";

export const Route = createFileRoute("/profile")({
  head: () => ({ meta: [{ title: "Profile — KuExpress" }] }),
  component: ProfilePage,
});

type Panel = null | "info" | "addresses" | "password";

function ProfilePage() {
  const { user, loading } = useAuth();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const fetchSummary = useServerFn(getWalletSummary);
  const fetchProfile = useServerFn(getMyProfile);
  const [panel, setPanel] = useState<Panel>(null);

  const { data: summary } = useQuery({ queryKey: ["wallet-summary"], queryFn: () => fetchSummary(), enabled: !!user });
  const { data: profile } = useQuery({ queryKey: ["my-profile"], queryFn: () => fetchProfile(), enabled: !!user });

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

  const name = profile?.full_name || (user?.user_metadata?.full_name as string) || user?.email?.split("@")[0] || "KuExpress User";
  const initials = name.split(/\s+/).filter(Boolean).slice(0, 2).map((s) => s[0]?.toUpperCase()).join("");

  const sections = [
    {
      title: "Account",
      items: [
        { icon: User, label: "Personal info", onClick: () => setPanel("info") },
        { icon: MapPin, label: "Delivery addresses", onClick: () => setPanel("addresses") },
        { icon: Receipt, label: "Transaction history", to: "/wallet" as const },
        { icon: Heart, label: "Orders", to: "/orders" as const },
      ],
    },
    {
      title: "Earn & sell",
      items: [
        { icon: Gift, label: "Referral & rewards", to: "/referral" as const },
        { icon: Store, label: "Seller dashboard", to: "/seller" as const },
      ],
    },
    {
      title: "Security",
      items: [
        { icon: Lock, label: "Change password", onClick: () => setPanel("password") },
        { icon: Shield, label: "Email", value: user?.email ?? "" },
      ],
    },
  ];

  return (
    <AppShell>
      <div className="mx-auto max-w-3xl px-4 pt-4 md:pt-8">
        <div className="bg-gradient-hero text-primary-foreground rounded-3xl p-6 shadow-elevated flex items-center gap-4">
          <div className="h-16 w-16 rounded-full bg-white/20 grid place-items-center text-2xl font-bold overflow-hidden">
            {profile?.avatar_url ? <img src={profile.avatar_url} alt="" className="h-full w-full object-cover" /> : (initials || "KX")}
          </div>
          <div className="flex-1 min-w-0">
            <div className="text-xl font-bold truncate">{name}</div>
            <div className="text-xs opacity-85 truncate">{user?.email}</div>
            {profile?.phone && <div className="text-xs opacity-85 truncate">{profile.phone}</div>}
            <div className="mt-1 inline-block text-[11px] font-semibold bg-accent text-accent-foreground px-2 py-0.5 rounded-full">
              {summary?.wallet_code || "KuExpress Member"}
            </div>
          </div>
          <button onClick={() => setPanel("info")} className="h-9 w-9 grid place-items-center rounded-full bg-white/15 hover:bg-white/25" aria-label="Edit profile">
            <Pencil size={14} />
          </button>
        </div>

        <div className="mt-6 space-y-5">
          {sections.map((s) => (
            <div key={s.title}>
              <h3 className="text-xs font-bold uppercase tracking-wide text-muted-foreground mb-2">{s.title}</h3>
              <div className="bg-card rounded-2xl shadow-card divide-y divide-border">
                {s.items.map((it) => {
                  const inner = (
                    <>
                      <div className="h-9 w-9 rounded-xl bg-primary-soft text-primary grid place-items-center">
                        <it.icon size={16} />
                      </div>
                      <span className="flex-1 text-sm font-medium">{it.label}</span>
                      {"value" in it && it.value ? (
                        <span className="text-xs text-muted-foreground truncate max-w-[55%]">{it.value}</span>
                      ) : (
                        <ChevronRight size={16} className="text-muted-foreground" />
                      )}
                    </>
                  );
                  if ("to" in it && it.to) {
                    return <Link key={it.label} to={it.to} className="flex items-center gap-3 p-4 hover:bg-muted/50">{inner}</Link>;
                  }
                  if ("onClick" in it && it.onClick) {
                    return <button key={it.label} onClick={it.onClick} className="w-full flex items-center gap-3 p-4 hover:bg-muted/50 text-left">{inner}</button>;
                  }
                  return <div key={it.label} className="flex items-center gap-3 p-4">{inner}</div>;
                })}
              </div>
            </div>
          ))}

          <button onClick={signOut} className="w-full flex items-center justify-center gap-2 bg-card rounded-2xl p-4 shadow-card text-destructive text-sm font-semibold">
            <LogOut size={16} /> Log out
          </button>
        </div>
      </div>

      {panel === "info" && <PersonalInfoSheet initial={profile} onClose={() => setPanel(null)} />}
      {panel === "addresses" && <AddressesSheet onClose={() => setPanel(null)} />}
      {panel === "password" && <ChangePasswordSheet onClose={() => setPanel(null)} />}
    </AppShell>
  );
}

function Sheet({ title, onClose, children }: { title: string; onClose: () => void; children: React.ReactNode }) {
  return (
    <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-sm grid place-items-end md:place-items-center p-0 md:p-4" onClick={onClose}>
      <div className="bg-card w-full md:max-w-lg rounded-t-3xl md:rounded-3xl shadow-elevated max-h-[92vh] overflow-y-auto" onClick={(e) => e.stopPropagation()}>
        <div className="sticky top-0 bg-card z-10 flex items-center justify-between p-5 border-b border-border">
          <h2 className="font-bold">{title}</h2>
          <button onClick={onClose} className="h-8 w-8 grid place-items-center rounded-full hover:bg-muted"><X size={16} /></button>
        </div>
        <div className="p-5">{children}</div>
      </div>
    </div>
  );
}

const input = "w-full rounded-xl border border-input bg-background px-4 py-2.5 text-sm outline-none focus:ring-2 focus:ring-ring";

function PersonalInfoSheet({ initial, onClose }: { initial: any; onClose: () => void }) {
  const qc = useQueryClient();
  const update = useServerFn(updateMyProfile);
  const [fullName, setFullName] = useState(initial?.full_name ?? "");
  const [phone, setPhone] = useState(initial?.phone ?? "");
  const mut = useMutation({
    mutationFn: () => update({ data: { full_name: fullName.trim(), phone: phone.trim() || null } }),
    onSuccess: () => {
      toast.success("Profile updated");
      qc.invalidateQueries({ queryKey: ["my-profile"] });
      onClose();
    },
    onError: (e: Error) => toast.error(e.message),
  });
  return (
    <Sheet title="Personal info" onClose={onClose}>
      <div className="space-y-3">
        <div>
          <label className="text-xs font-semibold text-muted-foreground">Full name</label>
          <input value={fullName} onChange={(e) => setFullName(e.target.value)} className={`mt-1 ${input}`} />
        </div>
        <div>
          <label className="text-xs font-semibold text-muted-foreground">Phone</label>
          <input value={phone ?? ""} onChange={(e) => setPhone(e.target.value)} placeholder="08012345678" className={`mt-1 ${input}`} />
        </div>
        <button
          disabled={mut.isPending || fullName.trim().length < 2}
          onClick={() => mut.mutate()}
          className="w-full rounded-full bg-primary text-primary-foreground font-semibold py-3 text-sm inline-flex items-center justify-center gap-2 disabled:opacity-60"
        >
          {mut.isPending && <Loader2 size={14} className="animate-spin" />} Save changes
        </button>
      </div>
    </Sheet>
  );
}

function AddressesSheet({ onClose }: { onClose: () => void }) {
  const qc = useQueryClient();
  const fetchList = useServerFn(listAddresses);
  const remove = useServerFn(deleteAddress);
  const setDefault = useServerFn(setDefaultAddress);
  const [adding, setAdding] = useState(false);
  const [editing, setEditing] = useState<any | null>(null);

  const { data: addresses = [] } = useQuery({ queryKey: ["addresses"], queryFn: () => fetchList() });

  const delMut = useMutation({
    mutationFn: (id: string) => remove({ data: { id } }),
    onSuccess: () => { toast.success("Address removed"); qc.invalidateQueries({ queryKey: ["addresses"] }); },
    onError: (e: Error) => toast.error(e.message),
  });
  const defMut = useMutation({
    mutationFn: (id: string) => setDefault({ data: { id } }),
    onSuccess: () => { toast.success("Default address set"); qc.invalidateQueries({ queryKey: ["addresses"] }); },
    onError: (e: Error) => toast.error(e.message),
  });

  if (adding || editing) {
    return (
      <AddressForm
        initial={editing}
        onCancel={() => { setAdding(false); setEditing(null); }}
        onSaved={() => { setAdding(false); setEditing(null); qc.invalidateQueries({ queryKey: ["addresses"] }); }}
        onClose={onClose}
      />
    );
  }

  return (
    <Sheet title="Delivery addresses" onClose={onClose}>
      <div className="space-y-3">
        {addresses.length === 0 && (
          <div className="text-sm text-muted-foreground text-center py-6">No addresses saved yet.</div>
        )}
        {addresses.map((a: any) => (
          <div key={a.id} className="border border-border rounded-2xl p-4">
            <div className="flex items-start justify-between gap-2">
              <div>
                <div className="font-semibold text-sm flex items-center gap-2">
                  {a.label}
                  {a.is_default && <span className="text-[10px] uppercase font-bold bg-primary-soft text-primary px-2 py-0.5 rounded-full">Default</span>}
                </div>
                <div className="text-xs text-muted-foreground mt-1">{a.recipient_name} · {a.phone}</div>
                <div className="text-xs text-muted-foreground">{a.street}, {a.city}, {a.state}</div>
              </div>
              <div className="flex items-center gap-1">
                <button onClick={() => setEditing(a)} className="h-8 w-8 grid place-items-center rounded-full hover:bg-muted" aria-label="Edit"><Pencil size={14} /></button>
                <button onClick={() => { if (confirm("Delete this address?")) delMut.mutate(a.id); }} className="h-8 w-8 grid place-items-center rounded-full hover:bg-destructive/10 text-destructive" aria-label="Delete"><Trash2 size={14} /></button>
              </div>
            </div>
            {!a.is_default && (
              <button onClick={() => defMut.mutate(a.id)} className="mt-2 text-xs text-primary font-semibold inline-flex items-center gap-1">
                <Check size={12} /> Make default
              </button>
            )}
          </div>
        ))}
        <button onClick={() => setAdding(true)} className="w-full rounded-full border border-dashed border-border py-3 text-sm font-semibold inline-flex items-center justify-center gap-1">
          <Plus size={14} /> Add new address
        </button>
      </div>
    </Sheet>
  );
}

function AddressForm({ initial, onCancel, onSaved, onClose }: { initial: any | null; onCancel: () => void; onSaved: () => void; onClose: () => void }) {
  const save = useServerFn(upsertAddress);
  const [label, setLabel] = useState(initial?.label ?? "Home");
  const [recipient, setRecipient] = useState(initial?.recipient_name ?? "");
  const [phone, setPhone] = useState(initial?.phone ?? "");
  const [street, setStreet] = useState(initial?.street ?? "");
  const [city, setCity] = useState(initial?.city ?? "");
  const [stateName, setStateName] = useState(initial?.state ?? "");
  const [isDefault, setIsDefault] = useState(initial?.is_default ?? false);

  const mut = useMutation({
    mutationFn: () => save({ data: {
      id: initial?.id,
      label: label.trim(), recipient_name: recipient.trim(), phone: phone.trim(),
      street: street.trim(), city: city.trim(), state: stateName.trim(), is_default: isDefault,
    }}),
    onSuccess: () => { toast.success(initial ? "Address updated" : "Address added"); onSaved(); },
    onError: (e: Error) => toast.error(e.message),
  });

  function submit() {
    if (recipient.trim().length < 2) return toast.error("Add recipient name");
    if (phone.trim().length < 7) return toast.error("Add a phone number");
    if (street.trim().length < 3) return toast.error("Add street address");
    if (!city.trim() || !stateName.trim()) return toast.error("City and state are required");
    mut.mutate();
  }

  return (
    <Sheet title={initial ? "Edit address" : "Add address"} onClose={onClose}>
      <div className="space-y-3">
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="text-xs font-semibold text-muted-foreground">Label</label>
            <input value={label} onChange={(e) => setLabel(e.target.value)} className={`mt-1 ${input}`} placeholder="Home, Office..." />
          </div>
          <div>
            <label className="text-xs font-semibold text-muted-foreground">Phone</label>
            <input value={phone} onChange={(e) => setPhone(e.target.value)} className={`mt-1 ${input}`} />
          </div>
        </div>
        <div>
          <label className="text-xs font-semibold text-muted-foreground">Recipient name</label>
          <input value={recipient} onChange={(e) => setRecipient(e.target.value)} className={`mt-1 ${input}`} />
        </div>
        <div>
          <label className="text-xs font-semibold text-muted-foreground">Street address</label>
          <input value={street} onChange={(e) => setStreet(e.target.value)} className={`mt-1 ${input}`} placeholder="12 Allen Avenue, Ikeja" />
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="text-xs font-semibold text-muted-foreground">City</label>
            <input value={city} onChange={(e) => setCity(e.target.value)} className={`mt-1 ${input}`} />
          </div>
          <div>
            <label className="text-xs font-semibold text-muted-foreground">State</label>
            <input value={stateName} onChange={(e) => setStateName(e.target.value)} className={`mt-1 ${input}`} />
          </div>
        </div>
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" checked={isDefault} onChange={(e) => setIsDefault(e.target.checked)} className="h-4 w-4" />
          Make this my default delivery address
        </label>
        <div className="flex gap-2 pt-2">
          <button onClick={onCancel} className="flex-1 rounded-full border border-border py-3 text-sm font-semibold">Back</button>
          <button onClick={submit} disabled={mut.isPending} className="flex-1 rounded-full bg-primary text-primary-foreground py-3 text-sm font-semibold inline-flex items-center justify-center gap-2 disabled:opacity-60">
            {mut.isPending && <Loader2 size={14} className="animate-spin" />} {initial ? "Save changes" : "Add address"}
          </button>
        </div>
      </div>
    </Sheet>
  );
}

function ChangePasswordSheet({ onClose }: { onClose: () => void }) {
  const [pwd, setPwd] = useState("");
  const [confirm, setConfirm] = useState("");
  const [loading, setLoading] = useState(false);

  async function submit() {
    if (pwd.length < 8) return toast.error("Password must be at least 8 characters");
    if (pwd !== confirm) return toast.error("Passwords don't match");
    setLoading(true);
    const { error } = await supabase.auth.updateUser({ password: pwd });
    setLoading(false);
    if (error) return toast.error(error.message);
    toast.success("Password updated");
    onClose();
  }

  return (
    <Sheet title="Change password" onClose={onClose}>
      <div className="space-y-3">
        <div>
          <label className="text-xs font-semibold text-muted-foreground">New password</label>
          <input type="password" value={pwd} onChange={(e) => setPwd(e.target.value)} className={`mt-1 ${input}`} />
        </div>
        <div>
          <label className="text-xs font-semibold text-muted-foreground">Confirm password</label>
          <input type="password" value={confirm} onChange={(e) => setConfirm(e.target.value)} className={`mt-1 ${input}`} />
        </div>
        <button
          disabled={loading}
          onClick={submit}
          className="w-full rounded-full bg-primary text-primary-foreground font-semibold py-3 text-sm inline-flex items-center justify-center gap-2 disabled:opacity-60"
        >
          {loading && <Loader2 size={14} className="animate-spin" />} Update password
        </button>
      </div>
    </Sheet>
  );
}
