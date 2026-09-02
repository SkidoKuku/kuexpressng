import { createFileRoute } from "@tanstack/react-router";
import { createHmac, timingSafeEqual } from "crypto";

/**
 * Paystack webhook — the authoritative funding path.
 * Verifies the HMAC signature, then settles the reference through the shared
 * idempotent helper so a webhook + browser callback can never double credit.
 */
export const Route = createFileRoute("/api/public/webhooks/paystack")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const secret = process.env["PAYSTACK_SECRET_KEY"];
        if (!secret) return new Response("Not configured", { status: 500 });

        const signature = request.headers.get("x-paystack-signature") ?? "";
        const body = await request.text();
        const expected = createHmac("sha512", secret).update(body).digest("hex");
        const sigBuf = Buffer.from(signature);
        const expBuf = Buffer.from(expected);
        if (sigBuf.length !== expBuf.length || !timingSafeEqual(sigBuf, expBuf)) {
          return new Response("Invalid signature", { status: 401 });
        }

        let event: { event?: string; data?: { reference?: string } };
        try {
          event = JSON.parse(body);
        } catch {
          return new Response("Bad payload", { status: 400 });
        }

        const reference = event.data?.reference;
        if (event.event !== "charge.success" || !reference) {
          return new Response("ignored");
        }

        try {
          const { settlePaystackReference } = await import("@/lib/paystack.server");
          const r = await settlePaystackReference(reference, "webhook");
          console.info("[paystack] webhook settled", {
            reference,
            status: r.status,
            credited: r.credited,
            already: r.already,
          });
        } catch (e) {
          // 500 makes Paystack retry, which is safe because settling is idempotent.
          console.error("[paystack] webhook settle failed", {
            reference,
            error: (e as Error).message,
          });
          return new Response("retry", { status: 500 });
        }

        return new Response("ok");
      },
    },
  },
});
