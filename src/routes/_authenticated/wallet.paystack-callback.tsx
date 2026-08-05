import { createFileRoute, Link, useSearch } from "@tanstack/react-router";
import { AppShell } from "@/components/kx/AppShell";
import { useEffect, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { verifyPaystackFunding } from "@/lib/paystack.functions";
import { CheckCircle2, XCircle, Loader2 } from "lucide-react";
import { useQueryClient } from "@tanstack/react-query";
import { z } from "zod";
import { zodValidator, fallback } from "@tanstack/zod-adapter";

const search = z.object({
  reference: fallback(z.string(), "").default(""),
  trxref: fallback(z.string(), "").default(""),
});

export const Route = createFileRoute("/_authenticated/wallet/paystack-callback")({
  validateSearch: zodValidator(search),
  head: () => ({ meta: [{ title: "Confirming payment — KuExpress" }] }),
  component: CallbackPage,
});

function CallbackPage() {
  const { reference, trxref } = useSearch({ from: Route.id });
  const ref = reference || trxref;
  const verify = useServerFn(verifyPaystackFunding);
  const qc = useQueryClient();
  const [state, setState] = useState<"loading" | "success" | "failed">("loading");
  const [msg, setMsg] = useState("Confirming your payment…");

  useEffect(() => {
    if (!ref) { setState("failed"); setMsg("No reference returned by Paystack."); return; }
    let cancelled = false;
    (async () => {
      // Wait up to 5s for the Supabase session to hydrate after the redirect,
      // otherwise the authenticated verify call would 401.
      const { supabase } = await import("@/integrations/supabase/client");
      for (let i = 0; i < 20; i++) {
        const { data } = await supabase.auth.getSession();
        if (data.session?.access_token) break;
        await new Promise((r) => setTimeout(r, 250));
      }
      if (cancelled) return;

      // Paystack can still be settling the charge — retry verification a few
      // times before giving up so the balance always lands.
      let lastErr = "";
      for (let attempt = 0; attempt < 6; attempt++) {
        try {
          const r: any = await verify({ data: { reference: ref } });
          if (cancelled) return;
          if (r.status === "success") {
            setState("success");
            setMsg(r.already ? "Payment already confirmed." : "Wallet funded successfully.");
            await qc.invalidateQueries();
            await qc.refetchQueries({ queryKey: ["wallet-summary"], type: "all" });
            return;
          }
          if (r.status === "failed" || r.status === "abandoned" || r.status === "reversed") {
            setState("failed");
            setMsg(`Payment ${r.status}.`);
            return;
          }
          lastErr = `Payment is still ${r.status}.`;
        } catch (e: any) {
          lastErr = e?.message ?? "Verification failed";
        }
        setMsg("Still confirming with Paystack…");
        await new Promise((r) => setTimeout(r, 2000));
        if (cancelled) return;
      }
      setState("failed");
      setMsg(`${lastErr} If you were debited, your balance will update shortly.`);
    })();
    return () => { cancelled = true; };
  }, [ref]);


  return (
    <AppShell>
      <div className="mx-auto max-w-md px-4 pt-16 text-center">
        <div className="bg-card rounded-3xl p-8 shadow-elevated">
          <div className="h-16 w-16 mx-auto rounded-full grid place-items-center bg-primary-soft text-primary">
            {state === "loading" && <Loader2 size={28} className="animate-spin" />}
            {state === "success" && <CheckCircle2 size={32} className="text-success" />}
            {state === "failed" && <XCircle size={32} className="text-destructive" />}
          </div>
          <h1 className="mt-4 text-xl font-bold">
            {state === "loading" ? "Please wait" : state === "success" ? "All done!" : "Could not complete"}
          </h1>
          <p className="text-sm text-muted-foreground mt-2">{msg}</p>
          <Link to="/wallet" className="inline-block mt-6 rounded-full bg-primary text-primary-foreground px-6 py-3 text-sm font-semibold">
            Back to wallet
          </Link>
        </div>
      </div>
    </AppShell>
  );
}
