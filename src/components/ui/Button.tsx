import React from "react";
import { getButtonClasses, type ButtonSize, type ButtonVariant } from "./buttonStyles";

export interface ButtonProps extends React.ComponentPropsWithRef<"button"> {
  variant?: ButtonVariant;
  size?: ButtonSize;
}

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
      className={getButtonClasses({ variant, size, className })}
      {...rest}
    >
      {children}
    </button>
  );
};
