import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { listBanners, type BannerSlot } from "@/lib/banners.functions";

type Props = {
  slot: BannerSlot;
  aspectClass?: string; // e.g. "aspect-[16/6]"
  intervalMs?: number;
};

export function BannerCarousel({ slot, aspectClass = "aspect-[16/6]", intervalMs = 4000 }: Props) {
  const fetchFn = useServerFn(listBanners);
  const { data: banners = [] } = useQuery({
    queryKey: ["banners", slot],
    queryFn: () => fetchFn({ data: { slot } }),
  });
  const [index, setIndex] = useState(0);

  useEffect(() => {
    if (banners.length <= 1) return;
    const t = setInterval(() => setIndex((i) => (i + 1) % banners.length), intervalMs);
    return () => clearInterval(t);
  }, [banners.length, intervalMs]);

  useEffect(() => { if (index >= banners.length) setIndex(0); }, [banners.length, index]);

  if (banners.length === 0) return null;

  return (
    <div className={`relative w-full ${aspectClass} rounded-3xl overflow-hidden shadow-card bg-muted`}>
      {banners.map((b, i) => {
        const img = (
          <img
            src={b.image_url}
            alt=""
            className={`absolute inset-0 h-full w-full object-cover transition-opacity duration-700 ${i === index ? "opacity-100" : "opacity-0"}`}
            loading={i === 0 ? "eager" : "lazy"}
          />
        );
        return b.link_url ? (
          <a
            key={b.id}
            href={b.link_url}
            className="absolute inset-0"
            aria-hidden={i !== index}
            tabIndex={i === index ? 0 : -1}
          >
            {img}
          </a>
        ) : (
          <div key={b.id} aria-hidden={i !== index}>{img}</div>
        );
      })}
      {banners.length > 1 && (
        <div className="absolute bottom-2 left-0 right-0 flex justify-center gap-1.5 z-10">
          {banners.map((_, i) => (
            <button
              key={i}
              aria-label={`Go to banner ${i + 1}`}
              onClick={() => setIndex(i)}
              className={`h-1.5 rounded-full transition-all ${i === index ? "w-6 bg-white" : "w-1.5 bg-white/50"}`}
            />
          ))}
        </div>
      )}
    </div>
  );
}
