import logoAsset from "@/assets/kuexpress-logo.png.asset.json";

export function Logo({ size = "md" }: { size?: "sm" | "md" | "lg" | "xl" }) {
  const sizes = { sm: "h-10", md: "h-12", lg: "h-16", xl: "h-24" }[size];
  return (
    <img
      src={logoAsset.url}
      alt="KuExpress"
      className={`${sizes} w-auto object-contain select-none bg-white`}
      draggable={false}
    />
  );
}
