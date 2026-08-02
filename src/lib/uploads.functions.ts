import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { z } from "zod";

/**
 * Branding uploads (logo, hero banner, promo banners) go through the server so
 * that the bucket can be created on demand. This removes the "Bucket not found"
 * class of errors entirely, regardless of which environment the app runs in.
 */
const BUCKETS = ["site-assets", "banners"] as const;
const SIGNED_URL_TTL = 60 * 60 * 24 * 365 * 5; // 5 years

const schema = z.object({
  bucket: z.enum(BUCKETS),
  folder: z.string().min(1).max(60).regex(/^[a-z0-9_\-/]+$/i),
  ext: z.string().min(1).max(8).regex(/^[a-z0-9]+$/i),
  contentType: z.string().regex(/^image\/(png|jpe?g|webp|svg\+xml)$/i),
  dataBase64: z.string().min(16),
});

async function assertAdmin(context: { supabase: any; userId: string }) {
  const { data: ok, error } = await context.supabase.rpc("has_role", {
    _user_id: context.userId,
    _role: "admin",
  });
  if (error) throw new Error(error.message);
  if (!ok) throw new Error("Forbidden: admin only");
}

export const adminUploadBrandingImage = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => schema.parse(d))
  .handler(async ({ data, context }) => {
    await assertAdmin(context);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");

    // Ensure the bucket exists (idempotent — ignore "already exists").
    const { data: existing } = await supabaseAdmin.storage.getBucket(data.bucket);
    if (!existing) {
      const { error: createErr } = await supabaseAdmin.storage.createBucket(data.bucket, {
        public: false,
        fileSizeLimit: 8 * 1024 * 1024,
      });
      if (createErr && !/already exists/i.test(createErr.message)) throw new Error(createErr.message);
    }

    const bytes = Buffer.from(data.dataBase64, "base64");
    if (bytes.byteLength > 8 * 1024 * 1024) throw new Error("Image must be under 8MB");

    const path = `${data.folder}/${crypto.randomUUID()}.${data.ext.toLowerCase()}`;
    const { error } = await supabaseAdmin.storage.from(data.bucket).upload(path, bytes, {
      contentType: data.contentType,
      cacheControl: "31536000",
      upsert: false,
    });
    if (error) throw new Error(error.message);

    const { data: signed, error: signErr } = await supabaseAdmin.storage
      .from(data.bucket)
      .createSignedUrl(path, SIGNED_URL_TTL);
    if (signErr || !signed?.signedUrl) throw new Error(signErr?.message || "Could not sign URL");
    return { url: signed.signedUrl, path };
  });
