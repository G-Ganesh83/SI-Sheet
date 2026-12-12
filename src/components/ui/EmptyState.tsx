import React from "react";

export type EmptyStateVariant = "default" | "card";
export type EmptyStateIconVariant = "plain" | "box" | "accent-box";

export interface EmptyStateProps {
  variant?: EmptyStateVariant;
  icon?: React.ReactNode;
  iconVariant?: EmptyStateIconVariant;
  title: React.ReactNode;
  titleAs?: "h2" | "h3" | "span";
  description?: React.ReactNode;
  action?: React.ReactNode;
  className?: string;
}

const BASE_CLASSES =
  "text-center flex flex-col items-center justify-center gap-[6px]";

const VARIANT_CLASSES: Record<EmptyStateVariant, string> = {
  default: "px-[16px] py-[24px]",
  card: "px-[20px] py-[34px] mt-[8px] bg-card border border-border-subtle rounded-md shadow-sm",
};

const ICON_VARIANT_CLASSES: Record<EmptyStateIconVariant, string> = {
  plain: "text-muted mb-[2px]",
  box: "flex items-center justify-center w-[38px] h-[38px] rounded-md bg-surface-subtle border border-border-subtle text-muted mb-[4px]",
  "accent-box":
    "flex items-center justify-center w-[38px] h-[38px] rounded-md bg-status-not-started-bg border border-status-not-started-border text-status-not-started mb-[4px]",
};

export const EmptyState: React.FC<EmptyStateProps> = ({
  variant = "default",
  icon,
  iconVariant = "plain",
  title,
  titleAs = "h3",
  description,
  action,
  className = "",
}) => {
  const TitleTag = titleAs;

  return (
    <div className={`${BASE_CLASSES} ${VARIANT_CLASSES[variant]} ${className}`.trim()}>
      {icon && <div className={ICON_VARIANT_CLASSES[iconVariant]}>{icon}</div>}
      <TitleTag className="m-0 text-base font-semibold text-primary tracking-[-0.01em]">
        {title}
      </TitleTag>
      {description && (
        <p className="m-0 text-sm text-muted max-w-[340px] leading-[1.45]">
          {description}
        </p>
      )}
      {action}
    </div>
  );
};
