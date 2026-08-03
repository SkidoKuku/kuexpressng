import { useEffect, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { listBanners, type BannerSlot } from "@/lib/banners.functions";
import { useSiteSettings } from "@/hooks/use-site-settings";

type Props = {
  slot: BannerSlot;
  /** Fallback frame ratio, used until the first image reports its own ratio. */
  aspectClass?: string;
  intervalMs?: number;
};

export function BannerCarousel({ slot, aspectClass = "aspect-[16/6]", intervalMs }: Props) {
  const fetchFn = useServerFn(listBanners);
  const { settings } = useSiteSettings();
  const { autoplay, interval_ms, manual_swipe, fit } = settings.carousel;
  const delay = intervalMs ?? interval_ms ?? 4000;

  const { data: banners = [] } = useQuery({
    queryKey: ["banners", slot],
    queryFn: () => fetchFn({ data: { slot } }),
  });
  const [index, setIndex] = useState(0);
  const [paused, setPaused] = useState(false);
  /** Widest natural ratio across slides → frame that fits every image without cropping. */
  const [ratio, setRatio] = useState<number | null>(null);
  const dragStartX = useRef<number | null>(null);
  const dragMoved = useRef(false);
  const resumeTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const count = banners.length;

  useEffect(() => {
    if (count <= 1 || paused || !autoplay) return;
    const t = setInterval(() => setIndex((i) => (i + 1) % count), Math.max(1500, delay));
    return () => clearInterval(t);
  }, [count, delay, paused, autoplay]);

  useEffect(() => { if (index >= count) setIndex(0); }, [count, index]);
  useEffect(() => { setRatio(null); }, [slot, count]);
  useEffect(() => () => { if (resumeTimer.current) clearTimeout(resumeTimer.current); }, []);

  /** Pause autoplay while the user is interacting, then resume shortly after. */
  function interact(next: number) {
    setIndex(((next % count) + count) % count);
    setPaused(true);
    if (resumeTimer.current) clearTimeout(resumeTimer.current);
    resumeTimer.current = setTimeout(() => setPaused(false), 6000);
  }

  if (count === 0) return null;

  const contain = fit !== "cover";
  const frameStyle = contain && ratio
    ? { aspectRatio: String(Math.min(Math.max(ratio, 0.7), 2.8)) }
    : undefined;

  return (
    <div
      className={`group relative w-full ${frameStyle ? "" : aspectClass} max-h-[520px] overflow-hidden rounded-3xl shadow-card bg-muted select-none`}
      style={{ ...frameStyle, touchAction: "pan-y" }}
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onPointerDown={(e) => {
        if (!manual_swipe) return;
        dragStartX.current = e.clientX; dragMoved.current = false; setPaused(true);
      }}
      onPointerMove={(e) => {
        if (dragStartX.current !== null && Math.abs(e.clientX - dragStartX.current) > 8) dragMoved.current = true;
      }}
      onPointerUp={(e) => {
        const start = dragStartX.current;
        dragStartX.current = null;
        if (start === null) return setPaused(false);
        const dx = e.clientX - start;
        if (Math.abs(dx) > 40) interact(index + (dx < 0 ? 1 : -1));
        else setPaused(false);
      }}
      onPointerCancel={() => { dragStartX.current = null; setPaused(false); }}
      role="region"
      aria-label="Promotional banners"
    >
      {/* Sliding track keeps every slide the same fixed frame, no stretching */}
      <div
        className="absolute inset-0 flex transition-transform duration-500 ease-out"
        style={{ transform: `translateX(-${index * 100}%)` }}
      >
        {banners.map((b, i) => {
          const img = (
            <>
              {/* Soft blurred backdrop fills any letterbox space so the frame stays uniform */}
              {contain && (
                <img
                  src={b.image_url}
                  alt=""
                  aria-hidden
                  className="absolute inset-0 h-full w-full object-cover scale-110 blur-xl opacity-45"
                  draggable={false}
                />
              )}
              <img
                src={b.image_url}
                alt=""
                className={`relative h-full w-full ${contain ? "object-contain" : "object-cover"}`}
                draggable={false}
                loading={i === 0 ? "eager" : "lazy"}
                decoding="async"
                onLoad={(e) => {
                  const el = e.currentTarget;
                  if (!el.naturalWidth || !el.naturalHeight) return;
                  const r = el.naturalWidth / el.naturalHeight;
                  setRatio((prev) => (prev === null ? r : Math.min(prev, r)));
                }}
              />
            </>
          );
          return (
            <div key={b.id} className="relative h-full w-full shrink-0 grow-0 basis-full overflow-hidden">
              {b.link_url ? (
                <a
                  href={b.link_url}
                  className="block relative h-full w-full"
                  tabIndex={i === index ? 0 : -1}
                  onClick={(e) => { if (dragMoved.current) e.preventDefault(); }}
                >
                  {img}
                </a>
              ) : img}
            </div>
          );
        })}
      </div>

      {count > 1 && (
        <>
          <button
            type="button"
            aria-label="Previous banner"
            onClick={() => interact(index - 1)}
            className="absolute left-2 top-1/2 -translate-y-1/2 z-10 h-9 w-9 grid place-items-center rounded-full bg-black/35 text-white backdrop-blur-sm transition-opacity opacity-0 group-hover:opacity-100 focus-visible:opacity-100 md:opacity-70"
          >
            <ChevronLeft size={18} />
          </button>
          <button
            type="button"
            aria-label="Next banner"
            onClick={() => interact(index + 1)}
            className="absolute right-2 top-1/2 -translate-y-1/2 z-10 h-9 w-9 grid place-items-center rounded-full bg-black/35 text-white backdrop-blur-sm transition-opacity opacity-0 group-hover:opacity-100 focus-visible:opacity-100 md:opacity-70"
          >
            <ChevronRight size={18} />
          </button>
          <div className="absolute bottom-2 left-0 right-0 flex justify-center gap-1.5 z-10">
            {banners.map((_, i) => (
              <button
                key={i}
                type="button"
                aria-label={`Go to banner ${i + 1}`}
                aria-current={i === index}
                onClick={() => interact(i)}
                className={`h-1.5 rounded-full transition-all ${i === index ? "w-6 bg-white" : "w-1.5 bg-white/50"}`}
              />
            ))}
          </div>
        </>
      )}
    </div>
  );
}
