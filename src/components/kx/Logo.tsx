import { useSiteSettings } from "@/hooks/use-site-settings";
import fallbackLogo from "@/assets/kuexpress-logo.png.asset.json";

/**
 * Logo is fully dynamic: it loads the latest logo uploaded in
 * Admin → Website Settings. The bundled asset is only a last-resort fallback
 * for first-run installs where no logo has been uploaded yet.
 */
export function Logo({ size = "md" }: { size?: "sm" | "md" | "lg" | "xl" }) {
  const { settings } = useSiteSettings();
  const sizes = { sm: "h-12", md: "h-16", lg: "h-24", xl: "h-32" }[size];
  const src = settings.branding.logo_url || fallbackLogo.url;
  const name = settings.general.website_name || "KuExpress";
  return (
    <img
      src={src}
      alt={name}
      className={`${sizes} w-auto object-contain select-none`}
      draggable={false}
    />
  );
}
