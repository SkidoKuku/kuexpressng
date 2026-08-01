import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { getSiteSettings, DEFAULT_SETTINGS, type SiteSettings } from "@/lib/settings.functions";

/** Global website settings (branding, homepage, contact, social, general). */
export function useSiteSettings(): { settings: SiteSettings; isLoading: boolean } {
  const fetchFn = useServerFn(getSiteSettings);
  const { data, isLoading } = useQuery({
    queryKey: ["site-settings"],
    queryFn: () => fetchFn(),
    staleTime: 60_000,
  });
  return { settings: data ?? DEFAULT_SETTINGS, isLoading };
}
