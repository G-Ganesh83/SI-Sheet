import React from "react";

export type BadgeVariant = "count" | "muted-count" | "pill" | "pill-muted" | "subtle";

export interface BadgeProps extends React.HTMLAttributes<HTMLSpanElement> {
  variant?: BadgeVariant;
}

const VARIANT_CLASSES: Record<BadgeVariant, string> = {
  count:
    "inline-flex items-center gap-[5px] text-[12.5px] font-sans tabular-nums font-medium text-secondary bg-transparent border-0 p-0",
  "muted-count":
    "inline-flex items-center text-sm text-muted font-sans tabular-nums font-medium",
  pill: "inline-flex items-center gap-[5px] text-xs font-mono font-medium tracking-[-0.01em] px-[9px] py-[3px] rounded-sm border text-status-not-started bg-status-not-started-bg border-status-not-started-border",
  "pill-muted":
    "inline-flex items-center gap-[5px] text-xs font-mono font-medium tracking-[-0.01em] px-[9px] py-[3px] rounded-sm border text-muted bg-card border-border-subtle",
  subtle:
    "inline-flex items-center gap-[4px] text-xs font-sans font-normal text-secondary bg-tag-bg px-[7px] py-[2px] rounded-xs",
};

export const Badge: React.FC<BadgeProps> = ({
  variant = "count",
  className = "",
  children,
  ...rest
}) => {
  return (
    <span className={`${VARIANT_CLASSES[variant]} ${className}`.trim()} {...rest}>
      {children}
    </span>
  );
};
