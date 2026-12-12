import React from "react";

export interface ProgressBarProps {
  value: number;
  height?: "sm" | "md";
  label?: string;
  className?: string;
  fillClassName?: string;
}

const HEIGHT_CLASSES = {
  sm: "h-[4px]",
  md: "h-[5px]",
};

export const ProgressBar: React.FC<ProgressBarProps> = ({
  value,
  height = "md",
  label,
  className = "",
  fillClassName = "",
}) => {
  const safeValue = Number.isFinite(value) ? value : 0;
  const clampedValue = Math.max(0, Math.min(100, Math.round(safeValue)));

  const ariaProps = label
    ? {
        role: "progressbar" as const,
        "aria-valuenow": clampedValue,
        "aria-valuemin": 0,
        "aria-valuemax": 100,
        "aria-label": label,
      }
    : {
        "aria-hidden": true as const,
      };

  return (
    <span
      className={`block w-full overflow-hidden rounded-full bg-border-subtle transition-colors duration-[120ms] motion-reduce:transition-none ${HEIGHT_CLASSES[height]} ${className}`.trim()}
      {...ariaProps}
    >
      <span
        className={`block h-full rounded-full bg-status-completed transition-[width] duration-[180ms] motion-reduce:transition-none ${fillClassName}`.trim()}
        style={{ width: `${clampedValue}%` }}
      />
    </span>
  );
};
