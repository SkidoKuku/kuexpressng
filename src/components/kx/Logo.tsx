import logoAsset from "@/assets/kuexpress-logo.png.asset.json";

export function Logo({ size = "md", showText = false }: { size?: "sm" | "md" | "lg" | "xl"; showText?: boolean }) {
  const sizes = {
    sm: { h: "h-8", text: "text-base" },
    md: { h: "h-10", text: "text-lg" },
    lg: { h: "h-14", text: "text-2xl" },
    xl: { h: "h-20", text: "text-3xl" },
  }[size];

  return (
    <div className="flex items-center gap-2">
      <img
        src={logoAsset.url}
        alt="KuExpress"
        className={`${sizes.h} w-auto object-contain select-none`}
        draggable={false}
      />
      {showText && (
        <span className={`font-extrabold tracking-tight ${sizes.text} text-primary`}>
          KuExpress
        </span>
      )}
    </div>
  );
}
