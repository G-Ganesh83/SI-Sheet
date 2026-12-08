import React from "react";
import { Bookmark } from "lucide-react";
import { SidebarTooltip } from "./SidebarTooltip";

interface RevisionBookmarkProps {
  checked: boolean;
  onChange: () => void;
  label?: string;
  compact?: boolean;
}

export const RevisionBookmark: React.FC<RevisionBookmarkProps> = ({
  checked,
  onChange,
  label,
  compact = false,
}) => {
  const actionLabel = checked ? "Remove from revision" : "Add to revision";

  return (
    <SidebarTooltip label={actionLabel} placement="top" inline>
      <button
        type="button"
        className={`revision-bookmark-btn ${checked ? "is-active" : ""}`}
        onClick={(e) => {
          e.stopPropagation();
          onChange();
        }}
        aria-pressed={checked}
        aria-label={actionLabel}
      >
        <Bookmark
          size={18}
          strokeWidth={1.75}
          fill={checked ? "currentColor" : "none"}
          aria-hidden="true"
        />
        {!compact && label && (
          <span className="revision-bookmark-label">{label}</span>
        )}
      </button>
    </SidebarTooltip>
  );
};
