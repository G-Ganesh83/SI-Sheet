import React from "react";
import { Skeleton } from "../ui";

/**
 * Lightweight, shell-preserving Suspense fallback for lazy-loaded views.
 * Keeps the Sidebar and AppLayout mounted without flashing the startup overlay.
 */
export const RouteViewFallback: React.FC = () => {
  return (
    <div
      className="view-container"
      data-route-fallback="true"
      aria-busy="true"
      aria-label="Loading view"
    >
      <div className="view-header">
        <div className="view-title-row">
          <Skeleton variant="row" className="w-[180px] h-[28px]" />
        </div>
      </div>

      <div className="flex flex-col gap-3 mt-1">
        <Skeleton variant="row" className="w-[300px] max-w-full h-[36px]" />
        <div className="flex flex-col gap-2 mt-1">
          <Skeleton variant="row" className="h-[42px]" />
          <Skeleton variant="row" className="h-[42px]" />
          <Skeleton variant="row" className="h-[42px]" />
          <Skeleton variant="row" className="h-[42px]" />
        </div>
      </div>
    </div>
  );
};
