import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { z } from "zod";

const PAYSTACK_BASE = "https://api.paystack.co";

async function paystack(path: string, init?: RequestInit) {
  const key = process.env.PAYSTACK_SECRET_KEY;
  if (!key) throw new Error("Paystack not configured");
  const res = await fetch(`${PAYSTACK_BASE}${path}`, {
    ...init,
    headers: {
      Authorization: `Bearer ${key}`,
      "Content-Type": "application/json",
      ...(init?.headers ?? {}),
    },
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok || json?.status === false) {
    throw new Error(json?.message || `Paystack request failed (${res.status})`);
  }
  return json;
}

/** List all Nigerian banks (cached client-side via Query) */
export const listBanks = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async () => {
    const json = await paystack(`/bank?country=nigeria&currency=NGN&perPage=200`);
    const banks = (json.data as any[]).map((b) => ({ code: b.code, name: b.name, slug: b.slug }));
    banks.sort((a, b) => a.name.localeCompare(b.name));
    return banks;
  });

/** Verify an account number and return account name */
export const resolveAccount = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({
    account_number: z.string().regex(/^\d{10}$/, "Account number must be 10 digits"),
    bank_code: z.string().min(3).max(10),
  }).parse(d))
  .handler(async ({ data }) => {
    const json = await paystack(`/bank/resolve?account_number=${data.account_number}&bank_code=${data.bank_code}`);
    return { account_name: json.data.account_name as string, account_number: json.data.account_number as string };
  });

/** Save a verified bank account */
export const saveBankAccount = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({
    bank_code: z.string(),
    bank_name: z.string(),
    account_number: z.string().regex(/^\d{10}$/),
    account_name: z.string().min(2),
    make_default: z.boolean().default(true),
  }).parse(d))
  .handler(async ({ data, context }) => {
    // create Paystack transfer recipient
    const recipient = await paystack(`/transferrecipient`, {
      method: "POST",
      body: JSON.stringify({
        type: "nuban",
        name: data.account_name,
        account_number: data.account_number,
        bank_code: data.bank_code,
        currency: "NGN",
      }),
    });

    if (data.make_default) {
      await context.supabase.from("bank_accounts").update({ is_default: false }).eq("user_id", context.userId);
    }
    const { data: row, error } = await context.supabase
      .from("bank_accounts")
      .upsert({
        user_id: context.userId,
        bank_code: data.bank_code,
        bank_name: data.bank_name,
        account_number: data.account_number,
        account_name: data.account_name,
        paystack_recipient_code: recipient.data.recipient_code,
        is_default: data.make_default,
      }, { onConflict: "user_id,bank_code,account_number" })
      .select("*")
      .single();
    if (error) throw new Error(error.message);
    return row;
  });

export const listBankAccounts = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { data, error } = await context.supabase
      .from("bank_accounts").select("*").eq("user_id", context.userId).order("is_default", { ascending: false });
    if (error) throw new Error(error.message);
    return data ?? [];
  });

export const deleteBankAccount = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({ id: z.string().uuid() }).parse(d))
  .handler(async ({ data, context }) => {
    const { error } = await context.supabase.from("bank_accounts").delete().eq("id", data.id).eq("user_id", context.userId);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

/** Withdraw from wallet to bank */
export const withdrawToBank = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({
    bank_account_id: z.string().uuid(),
    amount_naira: z.number().int().min(500).max(5_000_000),
  }).parse(d))
  .handler(async ({ data, context }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const amount_kobo = data.amount_naira * 100;

    // Validate bank
    const { data: bank } = await supabaseAdmin.from("bank_accounts")
      .select("*").eq("id", data.bank_account_id).eq("user_id", context.userId).maybeSingle();
    if (!bank) throw new Error("Bank account not found");
    if (!bank.paystack_recipient_code) throw new Error("Bank account is missing Paystack recipient — re-add it");

    // Debit wallet first (atomic + validates balance)
    const { data: tx, error: txErr } = await supabaseAdmin.rpc("wallet_transact", {
      _user_id: context.userId,
      _type: "debit",
      _category: "withdrawal",
      _amount_kobo: amount_kobo,
      _title: `Withdrawal to ${bank.bank_name}`,
      _description: `${bank.account_name} · ${bank.account_number}`,
      _metadata: { bank_account_id: bank.id, bank_name: bank.bank_name, account_number: bank.account_number },
    });
    if (txErr) throw new Error(txErr.message);

    // Record withdrawal
    const reference = `KX-WD-${Date.now()}-${Math.random().toString(36).slice(2, 8).toUpperCase()}`;
    const { data: withdrawal } = await supabaseAdmin.from("withdrawals").insert({
      user_id: context.userId,
      bank_account_id: bank.id,
      amount_kobo,
      status: "processing",
      wallet_tx_id: (tx as any).id,
      paystack_reference: reference,
    }).select("*").single();

    // Trigger Paystack transfer
    try {
      const transfer = await paystack(`/transfer`, {
        method: "POST",
        body: JSON.stringify({
          source: "balance",
          amount: amount_kobo,
          recipient: bank.paystack_recipient_code,
          reason: "KuExpress seller withdrawal",
          reference,
        }),
      });
      await supabaseAdmin.from("withdrawals").update({
        paystack_transfer_code: transfer.data.transfer_code,
        status: transfer.data.status === "success" ? "success" : "processing",
      }).eq("id", withdrawal!.id);
      return { ok: true, status: transfer.data.status, reference };
    } catch (e: any) {
      // Refund wallet if Paystack rejected the transfer
      await supabaseAdmin.rpc("wallet_transact", {
        _user_id: context.userId,
        _type: "credit",
        _category: "refund",
        _amount_kobo: amount_kobo,
        _title: "Withdrawal reversed",
        _description: e.message?.slice(0, 200) ?? "Bank transfer failed",
        _metadata: { withdrawal_id: withdrawal!.id, reference },
      });
      await supabaseAdmin.from("withdrawals").update({
        status: "failed",
        failure_reason: e.message?.slice(0, 500) ?? "unknown",
      }).eq("id", withdrawal!.id);
      throw new Error(e.message || "Bank transfer failed. Your wallet has been refunded.");
    }
  });

export const listMyWithdrawals = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { data, error } = await context.supabase
      .from("withdrawals")
      .select("id,amount_kobo,status,paystack_reference,failure_reason,created_at,bank_account:bank_account_id(bank_name,account_number,account_name)")
      .eq("user_id", context.userId)
      .order("created_at", { ascending: false })
      .limit(50);
    if (error) throw new Error(error.message);
    return data ?? [];
  });
