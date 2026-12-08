import React from "react";
import type { ContestPlatform } from "../../types/contest";
import { PLATFORM_META } from "../../utils/contestUtils";

interface PlatformBadgeProps {
  platform: ContestPlatform;
  compact?: boolean;
}

const PlatformGlyph: React.FC<{ platform: ContestPlatform }> = ({ platform }) => {
  switch (platform) {
    case "leetcode":
      return (
        <svg
          width="12"
          height="12"
          viewBox="0 0 16 16"
          fill="none"
          aria-hidden="true"
          className="contest-platform-glyph"
        >
          <path
            d="M10.2 3.2L5.6 7.8a1.6 1.6 0 0 0 0 2.3l2.6 2.6a1.6 1.6 0 0 0 2.3 0l1.9-1.9"
            stroke="#ffa116"
            strokeWidth="1.6"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <path
            d="M8.4 9h4.4"
            stroke="currentColor"
            strokeWidth="1.5"
            strokeLinecap="round"
          />
        </svg>
      );
    case "codechef":
      return (
        <svg
          width="12"
          height="12"
          viewBox="0 0 16 16"
          fill="none"
          aria-hidden="true"
          className="contest-platform-glyph"
        >
          <path
            d="M4.2 6.8a3.8 3.8 0 0 1 7.6 0c0 1.3-.7 2-1.4 2.5V12H5.6V9.3C4.9 8.8 4.2 8.1 4.2 6.8Z"
            stroke="#c28558"
            strokeWidth="1.4"
            strokeLinejoin="round"
          />
          <path
            d="M5.6 13.5h4.8"
            stroke="currentColor"
            strokeWidth="1.4"
            strokeLinecap="round"
          />
        </svg>
      );
    case "codeforces":
      return (
        <svg
          width="12"
          height="12"
          viewBox="0 0 16 16"
          fill="none"
          aria-hidden="true"
          className="contest-platform-glyph"
        >
          <rect x="2.5" y="7" width="2.6" height="6.5" rx="0.7" fill="#f59e0b" />
          <rect x="6.7" y="3" width="2.6" height="10.5" rx="0.7" fill="#3b82f6" />
          <rect x="10.9" y="5.2" width="2.6" height="8.3" rx="0.7" fill="#ef4444" />
        </svg>
      );
  }
};

export const PlatformBadge: React.FC<PlatformBadgeProps> = ({ platform, compact = false }) => {
  const meta = PLATFORM_META[platform];

  return (
    <span className={`platform-badge contest-platform-badge contest-platform-${platform}`}>
      <PlatformGlyph platform={platform} />
      <span>{compact ? meta.shortLabel : meta.label}</span>
    </span>
  );
};
