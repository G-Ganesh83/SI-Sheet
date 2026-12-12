import React from "react";

export type SkeletonVariant = "row" | "card";

export interface SkeletonProps {
  variant?: SkeletonVariant;
  className?: string;
  style?: React.CSSProperties;
}

const VARIANT_CLASSES: Record<SkeletonVariant, string> = {
  row: "h-[36px] rounded-sm bg-surface-subtle border border-border-subtle",
  card: "h-[68px] rounded-md bg-card border border-border-subtle",
};

export const Skeleton: React.FC<SkeletonProps> = ({
  variant = "row",
  className = "",
  style,
}) => {
  return (
    <div
      className={`animate-[skeletonPulse_1.4s_ease-in-out_infinite] motion-reduce:animate-none ${VARIANT_CLASSES[variant]} ${className}`.trim()}
      style={style}
    />
  );
};
