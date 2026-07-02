import logoAsset from "@/assets/kuexpress-logo.png.asset.json";

export function Logo({ size = "md" }: { size?: "sm" | "md" | "lg" | "xl" }) {
  const sizes = { sm: "h-12", md: "h-14", lg: "h-20", xl: "h-28" }[size];
  return (
    <img
      src={logoAsset.url}
      alt="KuExpress"
      className={`${sizes} w-auto object-contain select-none`}
      draggable={false}
    />
  );
}
