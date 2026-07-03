import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { Logo } from "@/components/kx/Logo";
import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { lovable } from "@/integrations/lovable/index";
import { toast } from "sonner";
import { Loader2 } from "lucide-react";

export const Route = createFileRoute("/auth")({
  head: () => ({ meta: [{ title: "Sign in — KuExpress" }] }),
  component: AuthPage,
});

function AuthPage() {
  const [mode, setMode] = useState<"login" | "register">("login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [fullName, setFullName] = useState("");
  const [phone, setPhone] = useState("");
  const [loading, setLoading] = useState(false);
  const navigate = useNavigate();

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => {
      if (data.session) navigate({ to: "/wallet" });
    });
  }, [navigate]);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    try {
      if (mode === "register") {
        const ref = new URLSearchParams(window.location.search).get("ref")?.trim().toUpperCase() || null;
        const { error } = await supabase.auth.signUp({
          email, password,
          options: {
            emailRedirectTo: window.location.origin,
            data: { full_name: fullName, phone, referral_code: ref },
          },
        });
        if (error) throw error;
        toast.success("Account created — welcome to KuExpress!");
      } else {
        const { error } = await supabase.auth.signInWithPassword({ email, password });
        if (error) throw error;
        toast.success("Signed in");
      }
      navigate({ to: "/wallet" });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Authentication failed");
    } finally {
      setLoading(false);
    }
  }

  async function google() {
    setLoading(true);
    const res = await lovable.auth.signInWithOAuth("google", { redirect_uri: window.location.origin });
    if (res.error) {
      toast.error(res.error.message ?? "Google sign-in failed");
      setLoading(false);
      return;
    }
    if (res.redirected) return;
    navigate({ to: "/wallet" });
  }

  return (
    <div className="min-h-screen grid md:grid-cols-2 bg-background">
      <div className="hidden md:flex bg-gradient-hero text-primary-foreground p-12 flex-col justify-between relative overflow-hidden">
        <div className="absolute -bottom-20 -right-20 h-80 w-80 rounded-full bg-accent/20 blur-3xl" />
        <Logo size="lg" />
        <div className="relative">
          <h2 className="text-4xl font-extrabold leading-tight">Your super app for everything.</h2>
          <p className="mt-3 opacity-85 max-w-md">Shopping, bills, services and money — all from one premium account.</p>
        </div>
        <div className="text-xs opacity-70">© KuExpress {new Date().getFullYear()}</div>
      </div>

      <div className="flex flex-col items-center justify-center p-6 md:p-12">
        <div className="w-full max-w-sm">
          <div className="md:hidden mb-6"><Logo size="md" /></div>
          <h1 className="text-2xl font-bold">{mode === "login" ? "Welcome back" : "Create your account"}</h1>
          <p className="text-sm text-muted-foreground mt-1">
            {mode === "login" ? "Sign in to continue to KuExpress" : "Start shopping and paying in seconds"}
          </p>

          <div className="mt-6 grid grid-cols-2 gap-2 p-1 bg-muted rounded-full text-sm font-medium">
            <button onClick={() => setMode("login")} className={`py-2 rounded-full ${mode === "login" ? "bg-card shadow-soft" : "text-muted-foreground"}`}>Sign in</button>
            <button onClick={() => setMode("register")} className={`py-2 rounded-full ${mode === "register" ? "bg-card shadow-soft" : "text-muted-foreground"}`}>Register</button>
          </div>

          <form className="mt-6 space-y-3" onSubmit={submit}>
            {mode === "register" && (
              <>
                <Field label="Full name" value={fullName} onChange={(e) => setFullName(e.target.value)} required />
                <Field label="Phone (optional)" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="+234 801 234 5678" />
              </>
            )}
            <Field label="Email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} required />
            <Field label="Password" type="password" value={password} onChange={(e) => setPassword(e.target.value)} required minLength={6} />

            <button
              type="submit" disabled={loading}
              className="w-full rounded-full bg-primary text-primary-foreground font-semibold py-3 text-sm inline-flex items-center justify-center gap-2 disabled:opacity-60"
            >
              {loading && <Loader2 size={14} className="animate-spin" />}
              {mode === "login" ? "Sign in" : "Create account"}
            </button>

            <div className="flex items-center gap-3 my-3 text-xs text-muted-foreground">
              <div className="flex-1 h-px bg-border" /> OR <div className="flex-1 h-px bg-border" />
            </div>

            <button type="button" onClick={google} disabled={loading} className="w-full rounded-full border border-border bg-card font-medium py-2.5 text-sm flex items-center justify-center gap-2 disabled:opacity-60">
              Continue with Google
            </button>
          </form>

          <p className="mt-6 text-xs text-center text-muted-foreground">
            By continuing you agree to our Terms and Privacy Policy.
          </p>
        </div>
      </div>
    </div>
  );
}

function Field({ label, ...props }: { label: string } & React.InputHTMLAttributes<HTMLInputElement>) {
  return (
    <div>
      <label className="block text-xs font-semibold text-muted-foreground mb-1.5 uppercase tracking-wide">{label}</label>
      <input {...props} className="w-full rounded-xl border border-input bg-background px-4 py-2.5 text-sm outline-none focus:ring-2 focus:ring-ring" />
    </div>
  );
}
