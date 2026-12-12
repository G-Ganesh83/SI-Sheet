import React from "react";
import { getIconButtonClasses, type IconButtonTone } from "./buttonStyles";
import { Tooltip, type TooltipPlacement } from "./Tooltip";

export interface IconButtonProps extends React.ComponentPropsWithRef<"button"> {
  tone?: IconButtonTone;
  tooltip?: string;
  tooltipPlacement?: TooltipPlacement;
  tooltipDisabled?: boolean;
}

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
      className={getIconButtonClasses({ tone, className })}
      {...rest}
    >
      {children}
    </button>
  );

  if (!tooltip) {
    return button;
  }

  return (
    <Tooltip label={tooltip} placement={tooltipPlacement} disabled={tooltipDisabled} inline>
      {button}
    </Tooltip>
  );
};
