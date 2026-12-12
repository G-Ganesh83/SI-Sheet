import React from "react";

export const FIELD_INPUT_CLASS =
  "w-full h-[34px] bg-card border border-border rounded-sm px-[10px] text-[12.5px] text-primary placeholder:text-muted transition-[border-color,background-color] duration-[120ms] hover:border-border-strong focus:border-border-strong focus:outline-none focus-visible:outline-2 focus-visible:outline-border-strong focus-visible:outline-offset-1 disabled:opacity-55 disabled:cursor-not-allowed";

export const FIELD_SELECT_CLASS =
  "w-full h-[34px] bg-card border border-border rounded-sm pl-[10px] pr-[24px] text-sm font-medium text-secondary cursor-pointer transition-[border-color,color,background-color] duration-[120ms] hover:border-border-strong hover:text-primary hover:bg-card-hover focus:border-border-strong focus:text-primary focus:outline-none focus-visible:outline-2 focus-visible:outline-border-strong focus-visible:outline-offset-1 disabled:opacity-55 disabled:cursor-not-allowed";

export interface FormFieldProps {
  label: string;
  htmlFor?: string;
  hint?: React.ReactNode;
  className?: string;
  children: React.ReactNode;
}

export const FormField: React.FC<FormFieldProps> = ({
  label,
  htmlFor,
  hint,
  className = "",
  children,
}) => {
  return (
    <div className={`flex flex-col gap-1 ${className}`.trim()}>
      <label
        htmlFor={htmlFor}
        className="text-[11px] font-semibold text-secondary uppercase tracking-[0.04em]"
      >
        {label}
      </label>
      {children}
      {hint && <span className="text-[11px] text-muted">{hint}</span>}
    </div>
  );
};
