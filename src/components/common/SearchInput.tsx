import React from "react";
import { Search, X } from "lucide-react";
import { SidebarTooltip } from "./SidebarTooltip";

interface SearchInputProps {
  value: string;
  onChange: (value: string) => void;
  placeholder: string;
  ariaLabel: string;
  clearAriaLabel?: string;
  inputRef?: React.RefObject<HTMLInputElement | null>;
  shortcutKey?: string;
}

export const SearchInput: React.FC<SearchInputProps> = ({
  value,
  onChange,
  placeholder,
  ariaLabel,
  clearAriaLabel = "Clear search",
  inputRef,
  shortcutKey,
}) => {
  return (
    <div className="problems-search-wrap">
      <Search size={14} className="problems-search-icon" aria-hidden="true" />
      <input
        ref={inputRef}
        type="text"
        className="problems-search-input"
        placeholder={placeholder}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        aria-label={ariaLabel}
      />
      {value ? (
        <SidebarTooltip label="Clear search" placement="top" inline>
          <button
            type="button"
            className="problems-search-clear"
            onClick={() => onChange("")}
            aria-label={clearAriaLabel}
          >
            <X size={13} aria-hidden="true" />
          </button>
        </SidebarTooltip>
      ) : (
        shortcutKey && (
          <span className="problems-search-shortcut" aria-hidden="true">
            {shortcutKey}
          </span>
        )
      )}
    </div>
  );
};
