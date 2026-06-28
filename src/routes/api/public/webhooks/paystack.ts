import { createFileRoute } from "@tanstack/react-router";
import { createHmac, timingSafeEqual } from "crypto";

export const Route = createFileRoute("/api/public/webhooks/paystack")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const secret = process.env.PAYSTACK_SECRET_KEY;
        if (!secret) return new Response("Not configured", { status: 500 });

        const signature = request.headers.get("x-paystack-signature") ?? "";
        const body = await request.text();
        const expected = createHmac("sha512", secret).update(body).digest("hex");
        const sigBuf = Buffer.from(signature);
        const expBuf = Buffer.from(expected);
        if (sigBuf.length !== expBuf.length || !timingSafeEqual(sigBuf, expBuf)) {
          return new Response("Invalid signature", { status: 401 });
        }

        const event = JSON.parse(body);
        if (event.event !== "charge.success") return new Response("ignored");
        const tx = event.data;
        const reference = tx.reference as string;

        const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
        const { data: intent } = await supabaseAdmin
          .from("paystack_transactions").select("*").eq("reference", reference).maybeSingle();
        if (!intent) return new Response("unknown reference", { status: 200 });
        if (intent.status === "success") return new Response("ok");
        if (Number(tx.amount) !== Number(intent.amount_kobo)) {
          const meta = (intent.metadata && typeof intent.metadata === "object" ? intent.metadata : {}) as Record<string, unknown>;
          await supabaseAdmin.from("paystack_transactions")
            .update({ status: "failed", metadata: { ...meta, reason: "amount_mismatch_webhook" } })
            .eq("reference", reference);
          return new Response("amount mismatch", { status: 400 });
        }

        const { data: wtx, error: wErr } = await supabaseAdmin.rpc("wallet_transact", {
          _user_id: intent.user_id,
          _type: "credit",
          _category: "funding",
          _amount_kobo: intent.amount_kobo,
          _title: "Wallet funding (Paystack)",
          _description: `Paystack ref ${reference}`,
          _metadata: { provider: "paystack", reference, channel: tx.channel, via: "webhook" },
        });
        if (wErr) return new Response(wErr.message, { status: 500 });

        await supabaseAdmin.from("paystack_transactions")
          .update({ status: "success", channel: tx.channel, paystack_id: tx.id, wallet_tx_id: (wtx as any)?.id })
          .eq("reference", reference);

        return new Response("ok");
      },
    },
  },
});
