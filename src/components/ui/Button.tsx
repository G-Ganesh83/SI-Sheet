import React from "react";

export type ButtonVariant = "primary" | "secondary";
export type ButtonSize = "default" | "sm";

export interface ButtonProps extends React.ComponentPropsWithRef<"button"> {
  variant?: ButtonVariant;
  size?: ButtonSize;
}

const BASE_CLASSES =
  "inline-flex items-center justify-center gap-[5px] rounded-sm text-sm font-medium cursor-pointer border transition-[background-color,border-color,color] duration-[120ms] active:not-disabled:translate-y-[1px] disabled:opacity-45 disabled:cursor-not-allowed disabled:pointer-events-none focus-visible:outline-2 focus-visible:outline-offset-2 motion-reduce:transition-none";

const VARIANT_CLASSES: Record<ButtonVariant, string> = {
  primary:
    "bg-accent text-white border-transparent hover:bg-accent-hover focus-visible:outline-accent",
  secondary:
    "bg-card text-primary border-border-subtle hover:bg-card-hover hover:border-border focus-visible:outline-border-strong",
};

const SIZE_CLASSES: Record<ButtonVariant, Record<ButtonSize, string>> = {
  primary: {
    default: "px-[12px] py-[6px]",
    sm: "h-[28px] px-[10px] py-0",
  },
  secondary: {
    default: "px-[10px] py-[5px]",
    sm: "h-[28px] px-[10px] py-0",
  },
};

export const Button: React.FC<ButtonProps> = ({
  variant = "secondary",
  size = "default",
  type = "button",
  className = "",
  children,
  ref,
  ...rest
}) => {
  return (
    <button
      ref={ref}
      type={type}
      className={`${BASE_CLASSES} ${VARIANT_CLASSES[variant]} ${SIZE_CLASSES[variant][size]} ${className}`.trim()}
      {...rest}
    >
      {children}
    </button>
  );
};
