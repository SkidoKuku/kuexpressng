import { Zap } from "lucide-react";

export function Logo({ size = "md", showText = true }: { size?: "sm" | "md" | "lg"; showText?: boolean }) {
  const sizes = {
    sm: { box: "h-7 w-7", icon: 14, text: "text-base" },
    md: { box: "h-9 w-9", icon: 18, text: "text-lg" },
    lg: { box: "h-12 w-12", icon: 24, text: "text-2xl" },
  }[size];

  return (
    <div className="flex items-center gap-2">
      <div
        className={`${sizes.box} bg-gradient-brand rounded-xl grid place-items-center shadow-card relative overflow-hidden`}
      >
        <Zap size={sizes.icon} className="text-primary-foreground relative z-10" fill="currentColor" />
        <div className="absolute -bottom-1 -right-1 h-3 w-3 rounded-full bg-accent" />
      </div>
      {showText && (
        <span className={`font-bold tracking-tight ${sizes.text}`}>
          Ku<span className="text-primary">Express</span>
        </span>
      )}
    </div>
  );
}
