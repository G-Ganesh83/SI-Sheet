import React, { useEffect, useRef, useState } from "react";
import { CalendarPlus, ChevronDown, Download, ExternalLink } from "lucide-react";
import type { Contest } from "../../types/contest";
import { buildGoogleCalendarUrl, downloadContestIcs } from "../../utils/contestUtils";
import { SidebarTooltip } from "../common/SidebarTooltip";

interface CalendarMenuProps {
  contest: Contest;
  compact?: boolean;
  iconOnly?: boolean;
}

export const CalendarMenu: React.FC<CalendarMenuProps> = ({
  contest,
  compact = false,
  iconOnly = false,
}) => {
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!open) return;

    const handlePointerDown = (event: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setOpen(false);
      }
    };

    document.addEventListener("mousedown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [open]);

  const googleUrl = buildGoogleCalendarUrl(contest);

  return (
    <div
      ref={containerRef}
      className={`contest-calendar-menu ${open ? "dropdown-open" : ""}`}
      onClick={(e) => e.stopPropagation()}
    >
      <SidebarTooltip label="Add to calendar" placement="top" disabled={!iconOnly} inline>
        <button
          type="button"
          className={`contest-calendar-trigger ${compact ? "is-compact" : ""} ${
            iconOnly ? "is-icon-only" : ""
          }`}
          aria-haspopup="menu"
          aria-expanded={open}
          aria-label={`Add ${contest.title} to calendar`}
          onClick={() => setOpen((prev) => !prev)}
        >
          <CalendarPlus size={13} aria-hidden="true" />
          {!iconOnly && <span className="contest-calendar-trigger-label">Calendar</span>}
          {!iconOnly && <ChevronDown size={11} aria-hidden="true" />}
        </button>
      </SidebarTooltip>

      {open && (
        <div className="contest-calendar-popover" role="menu" aria-label="Calendar export options">
          <a
            href={googleUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="contest-calendar-option"
            role="menuitem"
            onClick={() => setOpen(false)}
          >
            <ExternalLink size={12} aria-hidden="true" />
            <span>Google Calendar</span>
          </a>
          <button
            type="button"
            className="contest-calendar-option"
            role="menuitem"
            onClick={() => {
              downloadContestIcs(contest);
              setOpen(false);
            }}
          >
            <Download size={12} aria-hidden="true" />
            <span>Download .ics</span>
          </button>
        </div>
      )}
    </div>
  );
};
