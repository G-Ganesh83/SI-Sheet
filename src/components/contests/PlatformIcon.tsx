import React from "react";
import type { ContestPlatform } from "../../types/contest";
import { PLATFORM_META } from "../../utils/contestUtils";

interface PlatformIconProps {
  platform: ContestPlatform;
  size?: "featured" | "row" | "agenda";
}

const SIZE_MAP: Record<NonNullable<PlatformIconProps["size"]>, number> = {
  featured: 50,
  agenda: 40,
  row: 34,
};

const ICON_INNER_MAP: Record<NonNullable<PlatformIconProps["size"]>, number> = {
  featured: 28,
  agenda: 22,
  row: 19,
};

const PlatformLogoSvg: React.FC<{ platform: ContestPlatform; px: number }> = ({
  platform,
  px,
}) => {
  switch (platform) {
    case "leetcode":
      return (
        <svg
          width={px}
          height={px}
          viewBox="0 0 24 24"
          fill="none"
          aria-hidden="true"
          className="platform-icon-svg"
        >
          {/* Authentic LeetCode geometric bracket mark */}
          <path
            d="M15.42 16.94a2.35 2.35 0 0 1-3.32 0l-4.5-4.5a2.35 2.35 0 0 1 0-3.32l4.5-4.5a2.35 2.35 0 0 1 3.32 0l1.14 1.14"
            stroke="#FFA116"
            strokeWidth="2.35"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <path
            d="M11.65 10.78h7.15"
            stroke="var(--lc-bar-color, #9CA3AF)"
            strokeWidth="2.3"
            strokeLinecap="round"
          />
          <path
            d="M12.5 5.15L9.82 2.48"
            stroke="var(--lc-accent-color, #6B7280)"
            strokeWidth="2.3"
            strokeLinecap="round"
          />
        </svg>
      );
    case "codechef":
      return (
        <svg
          width={px}
          height={px}
          viewBox="0 0 24 24"
          fill="none"
          aria-hidden="true"
          className="platform-icon-svg"
        >
          {/* Classic CodeChef chef toque emblem */}
          <path
            d="M7.2 13.8C5.3 13.4 4 11.8 4 9.9c0-2.1 1.7-3.8 3.8-3.8.6 0 1.2.15 1.7.42A4.2 4.2 0 0 1 12 4.5a4.2 4.2 0 0 1 2.5 2.02c.5-.27 1.1-.42 1.7-.42 2.1 0 3.8 1.7 3.8 3.8 0 1.9-1.3 3.5-3.2 3.9V17a1 1 0 0 1-1 1H8.2a1 1 0 0 1-1-1v-3.2Z"
            stroke="var(--cc-brand-color, #8C5527)"
            strokeWidth="2"
            strokeLinejoin="round"
          />
          <path
            d="M8 20.2h8"
            stroke="var(--cc-brand-color, #8C5527)"
            strokeWidth="2"
            strokeLinecap="round"
          />
          <path
            d="M10.2 13.8v1.7M13.8 13.8v1.7"
            stroke="var(--cc-brand-color, #8C5527)"
            strokeWidth="1.8"
            strokeLinecap="round"
          />
        </svg>
      );
    case "codeforces":
      return (
        <svg
          width={px}
          height={px}
          viewBox="0 0 24 24"
          fill="none"
          aria-hidden="true"
          className="platform-icon-svg"
        >
          {/* Authentic Codeforces 3-column bar emblem (amber, blue, red) */}
          <rect x="3" y="9.5" width="4.4" height="11" rx="1.2" fill="#FBBF24" />
          <rect x="9.8" y="3.5" width="4.4" height="17" rx="1.2" fill="#2F80ED" />
          <rect x="16.6" y="7" width="4.4" height="13.5" rx="1.2" fill="#EB3B3B" />
        </svg>
      );
  }
};

export const PlatformIcon: React.FC<PlatformIconProps> = ({
  platform,
  size = "row",
}) => {
  const outerPx = SIZE_MAP[size];
  const innerPx = ICON_INNER_MAP[size];
  const label = PLATFORM_META[platform].label;

  return (
    <span
      className={`platform-app-icon is-${size} is-${platform}`}
      style={{ width: outerPx, height: outerPx }}
      aria-label={label}
      title={label}
    >
      <PlatformLogoSvg platform={platform} px={innerPx} />
    </span>
  );
};
