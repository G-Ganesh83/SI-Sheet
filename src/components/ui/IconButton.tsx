import React from "react";
import { SidebarTooltip, type TooltipPlacement } from "../common/SidebarTooltip";

export type IconButtonTone = "muted" | "secondary";

export interface IconButtonProps extends React.ComponentPropsWithRef<"button"> {
  tone?: IconButtonTone;
  tooltip?: string;
  tooltipPlacement?: TooltipPlacement;
  tooltipDisabled?: boolean;
}

const BASE_CLASSES =
  "inline-flex items-center justify-center bg-transparent border-0 p-[4px] rounded-xs cursor-pointer transition-colors duration-[120ms] hover:text-primary focus-visible:outline-2 focus-visible:outline-border-strong focus-visible:outline-offset-1 active:not-disabled:translate-y-[1px] disabled:opacity-45 disabled:cursor-not-allowed disabled:pointer-events-none max-md:min-w-[30px] max-md:min-h-[30px] motion-reduce:transition-none";

const TONE_CLASSES: Record<IconButtonTone, string> = {
  muted: "text-muted",
  secondary: "text-secondary",
};

export const IconButton: React.FC<IconButtonProps> = ({
  tone = "muted",
  tooltip,
  tooltipPlacement = "top",
  tooltipDisabled = false,
  type = "button",
  className = "",
  children,
  ref,
  ...rest
}) => {
  const button = (
    <button
      ref={ref}
      type={type}
      className={`${BASE_CLASSES} ${TONE_CLASSES[tone]} ${className}`.trim()}
      {...rest}
    >
      {children}
    </button>
  );

  if (!tooltip) {
    return button;
  }

  return (
    <SidebarTooltip label={tooltip} placement={tooltipPlacement} disabled={tooltipDisabled} inline>
      {button}
    </SidebarTooltip>
  );
};
