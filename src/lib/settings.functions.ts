import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { createClient } from "@supabase/supabase-js";
import { z } from "zod";
import type { Database } from "@/integrations/supabase/types";

/**
 * Website Settings — a scalable key/value store for global site configuration.
 * Add new groups or fields here without any schema change.
 */
export const SETTING_KEYS = ["branding", "homepage", "contact", "social", "general", "carousel"] as const;
export type SettingKey = (typeof SETTING_KEYS)[number];

export type BrandingSettings = { logo_url: string | null };
export type HomepageSettings = { hero_banner_url: string | null; hero_banner_link: string | null };
export type ContactSettings = {
  business_name: string;
  support_email: string;
  phone: string;
  address: string;
};
export type SocialSettings = {
  facebook: string; instagram: string; x: string; tiktok: string;
  linkedin: string; youtube: string; whatsapp: string;
};
export type GeneralSettings = {
  website_name: string;
  website_description: string;
  copyright_text: string;
  footer_text: string;
  default_currency: string;
  maintenance_mode: boolean;
};
export type CarouselSettings = {
  autoplay: boolean;
  interval_ms: number;
  manual_swipe: boolean;
  fit: "contain" | "cover";
};

export type SiteSettings = {
  branding: BrandingSettings;
  homepage: HomepageSettings;
  contact: ContactSettings;
  social: SocialSettings;
  general: GeneralSettings;
  carousel: CarouselSettings;
};

export const DEFAULT_SETTINGS: SiteSettings = {
  branding: { logo_url: null },
  homepage: { hero_banner_url: null, hero_banner_link: null },
  contact: { business_name: "KuExpress", support_email: "", phone: "", address: "" },
  social: { facebook: "", instagram: "", x: "", tiktok: "", linkedin: "", youtube: "", whatsapp: "" },
  general: {
    website_name: "KuExpress",
    website_description: "Nigeria's premium super app for shopping, bills and services.",
    copyright_text: "",
    footer_text: "",
    default_currency: "NGN",
    maintenance_mode: false,
  },
  carousel: { autoplay: true, interval_ms: 4000, manual_swipe: true, fit: "contain" },
};

function publicClient() {
  return createClient<Database>(
    process.env.SUPABASE_URL!,
    process.env.SUPABASE_PUBLISHABLE_KEY!,
    { auth: { storage: undefined, persistSession: false, autoRefreshToken: false } },
  );
}

async function assertAdmin(context: { supabase: any; userId: string }) {
  const { data: ok, error } = await context.supabase.rpc("has_role", { _user_id: context.userId, _role: "admin" });
  if (error) throw new Error(error.message);
  if (!ok) throw new Error("Forbidden: admin only");
}

async function getAdmin() {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  return supabaseAdmin;
}

export const getSiteSettings = createServerFn({ method: "GET" }).handler(async (): Promise<SiteSettings> => {
  const sb = publicClient();
  const { data, error } = await sb.from("site_settings").select("key,value");
  if (error) throw new Error(error.message);
  const merged: SiteSettings = JSON.parse(JSON.stringify(DEFAULT_SETTINGS));
  for (const row of data ?? []) {
    const key = row.key as SettingKey;
    if (!(key in merged)) continue;
    (merged as any)[key] = { ...(merged as any)[key], ...((row.value as any) ?? {}) };
  }
  return merged;
});

const updateSchema = z.object({
  key: z.enum(SETTING_KEYS),
  value: z.record(z.string(), z.any()),
});

export const adminUpdateSetting = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => updateSchema.parse(d))
  .handler(async ({ data, context }) => {
    await assertAdmin(context);
    const admin = await getAdmin();
    const { data: existing } = await admin.from("site_settings").select("value").eq("key", data.key).maybeSingle();
    const next = { ...((existing?.value as any) ?? {}), ...data.value };
    const { error } = await admin
      .from("site_settings")
      .upsert({ key: data.key, value: next }, { onConflict: "key" });
    if (error) throw new Error(error.message);
    return { ok: true, value: next };
  });
