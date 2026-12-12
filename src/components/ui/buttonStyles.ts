export type ButtonVariant = "primary" | "secondary";
export type ButtonSize = "default" | "sm";
export type IconButtonTone = "muted" | "secondary";

const BUTTON_BASE_CLASSES =
  "inline-flex items-center justify-center gap-[5px] rounded-sm text-sm font-medium cursor-pointer border transition-[background-color,border-color,color] duration-[120ms] active:not-disabled:translate-y-[1px] disabled:opacity-45 disabled:cursor-not-allowed disabled:pointer-events-none focus-visible:outline-2 focus-visible:outline-offset-2 motion-reduce:transition-none";

const BUTTON_VARIANT_CLASSES: Record<ButtonVariant, string> = {
  primary:
    "bg-accent text-white border-transparent hover:bg-accent-hover focus-visible:outline-accent",
  secondary:
    "bg-card text-primary border-border-subtle hover:bg-card-hover hover:border-border focus-visible:outline-border-strong",
};

const BUTTON_SIZE_CLASSES: Record<ButtonVariant, Record<ButtonSize, string>> = {
  primary: {
    default: "px-[12px] py-[6px]",
    sm: "h-[28px] px-[10px] py-0",
  },
  secondary: {
    default: "px-[10px] py-[5px]",
    sm: "h-[28px] px-[10px] py-0",
  },
};

export function getButtonClasses({
  variant = "secondary",
  size = "default",
  className = "",
}: {
  variant?: ButtonVariant;
  size?: ButtonSize;
  className?: string;
} = {}): string {
  return `${BUTTON_BASE_CLASSES} ${BUTTON_VARIANT_CLASSES[variant]} ${BUTTON_SIZE_CLASSES[variant][size]} ${className}`.trim();
}

const ICON_BUTTON_BASE_CLASSES =
  "inline-flex items-center justify-center bg-transparent border-0 p-[4px] rounded-xs cursor-pointer transition-colors duration-[120ms] hover:text-primary focus-visible:outline-2 focus-visible:outline-border-strong focus-visible:outline-offset-1 active:not-disabled:translate-y-[1px] disabled:opacity-45 disabled:cursor-not-allowed disabled:pointer-events-none max-md:min-w-[30px] max-md:min-h-[30px] motion-reduce:transition-none";

const ICON_BUTTON_TONE_CLASSES: Record<IconButtonTone, string> = {
  muted: "text-muted",
  secondary: "text-secondary",
};

export function getIconButtonClasses({
  tone = "muted",
  className = "",
}: {
  tone?: IconButtonTone;
  className?: string;
} = {}): string {
  return `${ICON_BUTTON_BASE_CLASSES} ${ICON_BUTTON_TONE_CLASSES[tone]} ${className}`.trim();
}
