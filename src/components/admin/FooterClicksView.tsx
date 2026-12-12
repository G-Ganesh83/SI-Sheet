import React, { useEffect, useState, useMemo, useCallback } from "react";
import { useAuth } from "../../context/useAuth";
import { fetchAdminFooterClicks } from "../../services/adminService";
import type { FooterClickItem, FooterClicksSummary } from "../../types/admin";
import { Button, EmptyState, IconButton, Skeleton } from "../ui";
import {
  MousePointerClick,
  RefreshCw,
  ShieldCheck,
  UserCheck,
  UserX,
  Calendar,
  AlertTriangle,
  ChevronLeft,
  ChevronRight,
  Filter,
} from "lucide-react";

type DateRangeFilter = "all" | "today" | "7days" | "30days";
type VisitorTypeFilter = "all" | "signed_in" | "anonymous";

const ITEMS_PER_PAGE = 20;

export const FooterClicksView: React.FC = () => {
  const { profile, user, isLoading: isAuthLoading } = useAuth();
  const isAdmin = profile?.role === "admin";

  const [clicks, setClicks] = useState<FooterClickItem[]>([]);
  const [summary, setSummary] = useState<FooterClicksSummary>({
    total: 0,
    signed_in: 0,
    anonymous: 0,
  });
  const [isLoading, setIsLoading] = useState<boolean>(() => Boolean(isAdmin));
  const [error, setError] = useState<string | null>(null);
  const [isRefreshing, setIsRefreshing] = useState<boolean>(false);

  // Filters
  const [dateRange, setDateRange] = useState<DateRangeFilter>("all");
  const [typeFilter, setTypeFilter] = useState<VisitorTypeFilter>("all");
  const [currentPage, setCurrentPage] = useState<number>(1);

  useEffect(() => {
    let isMounted = true;
    if (!isAdmin) return;

    const load = async () => {
      try {
        const data = await fetchAdminFooterClicks();
        if (isMounted) {
          setClicks(data.clicks);
          setSummary(data.summary);
          setError(null);
        }
      } catch (err: unknown) {
        if (isMounted) {
          const msg = err instanceof Error ? err.message : "Failed to load footer clicks.";
          setError(msg);
        }
      } finally {
        if (isMounted) {
          setIsLoading(false);
        }
      }
    };

    void load();

    return () => {
      isMounted = false;
    };
  }, [isAdmin]);

  const refreshClicks = useCallback(async () => {
    if (!isAdmin) return;
    setIsRefreshing(true);
    setError(null);

    try {
      const data = await fetchAdminFooterClicks();
      setClicks(data.clicks);
      setSummary(data.summary);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Failed to load footer clicks.";
      setError(msg);
    } finally {
      setIsRefreshing(false);
    }
  }, [isAdmin]);

  // Filter clicks
  const filteredClicks = useMemo(() => {
    const now = new Date();
    const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
    const sevenDaysAgo = now.getTime() - 7 * 24 * 60 * 60 * 1000;
    const thirtyDaysAgo = now.getTime() - 30 * 24 * 60 * 60 * 1000;

    return clicks.filter((c) => {
      // Type filter
      if (typeFilter !== "all" && c.visitor_type !== typeFilter) {
        return false;
      }

      // Date range filter
      if (dateRange !== "all") {
        const clickTime = new Date(c.clicked_at).getTime();
        if (dateRange === "today" && clickTime < todayStart) {
          return false;
        }
        if (dateRange === "7days" && clickTime < sevenDaysAgo) {
          return false;
        }
        if (dateRange === "30days" && clickTime < thirtyDaysAgo) {
          return false;
        }
      }

      return true;
    });
  }, [clicks, typeFilter, dateRange]);

  // Pagination
  const totalPages = Math.max(1, Math.ceil(filteredClicks.length / ITEMS_PER_PAGE));
  const paginatedClicks = useMemo(() => {
    const start = (currentPage - 1) * ITEMS_PER_PAGE;
    return filteredClicks.slice(start, start + ITEMS_PER_PAGE);
  }, [filteredClicks, currentPage]);

  const handlePageChange = (newPage: number) => {
    if (newPage >= 1 && newPage <= totalPages) {
      setCurrentPage(newPage);
    }
  };

  // Reset to page 1 on filter change
  const handleDateFilterChange = (range: DateRangeFilter) => {
    setDateRange(range);
    setCurrentPage(1);
  };

  const handleTypeFilterChange = (type: VisitorTypeFilter) => {
    setTypeFilter(type);
    setCurrentPage(1);
  };

  if (isAuthLoading) {
    return (
      <div className="view-container" aria-busy="true" aria-label="Loading footer clicks">
        <Skeleton variant="card" className="h-[180px]" />
      </div>
    );
  }

  // Non-admin guard
  if (!user || !isAdmin) {
    return (
      <div className="view-container">
        <div className="flex flex-col gap-4 w-full max-md:gap-3">
          <EmptyState
            className="mt-[60px]"
            icon={<AlertTriangle size={32} />}
            titleAs="h2"
            title="Access Denied"
            description="You do not have administrative privileges to access this area."
          />
        </div>
      </div>
    );
  }

  const formatClickTime = (isoString: string): string => {
    try {
      const d = new Date(isoString);
      return d.toLocaleString(undefined, {
        year: "numeric",
        month: "short",
        day: "numeric",
        hour: "2-digit",
        minute: "2-digit",
        second: "2-digit",
      });
    } catch {
      return isoString;
    }
  };

  return (
    <div className="view-container">
      <div className="flex flex-col gap-4 w-full max-md:gap-3">
      {/* Header */}
      <div className="flex items-start justify-between gap-4 pb-1 max-md:flex-col max-md:items-start max-md:gap-[10px]">
        <div>
          <div className="inline-flex items-center gap-[5px] text-[11px] font-semibold uppercase tracking-[0.06em] text-accent-text bg-accent-subtle border border-accent-border px-2 py-[2px] rounded-sm mb-[6px]">
            <ShieldCheck size={12} />
            <span>Admin Control Panel</span>
          </div>
          <h1 className="text-[20px] font-bold text-primary tracking-[-0.02em] m-0 mb-1">
            Footer Clicks
          </h1>
          <p className="text-[13px] text-muted m-0 max-w-[600px] leading-[1.45] max-md:text-sm">
            Track engagement on the public GitHub creator link across authenticated learners and anonymous visitors.
          </p>
        </div>
        <Button
          variant="secondary"
          className="max-md:self-start"
          onClick={refreshClicks}
          disabled={isLoading || isRefreshing}
          title="Refresh clicks"
        >
          <RefreshCw size={14} className={isRefreshing ? "animate-spin" : ""} />
          <span>Refresh</span>
        </Button>
      </div>

      {/* Summary KPI Cards */}
      <div className="grid grid-cols-[repeat(auto-fit,minmax(160px,1fr))] gap-3 max-md:grid-cols-[repeat(auto-fit,minmax(130px,1fr))] max-md:gap-2">
        <div className="bg-card border border-border-subtle rounded-md px-4 py-3 flex flex-col gap-1">
          <div className="text-[11px] font-semibold uppercase tracking-[0.05em] text-muted">
            Total Clicks
          </div>
          <div className="text-[20px] font-bold font-mono text-primary">
            {isLoading ? "…" : summary.total}
          </div>
        </div>
        <div className="bg-card border border-border-subtle rounded-md px-4 py-3 flex flex-col gap-1">
          <div className="text-[11px] font-semibold uppercase tracking-[0.05em] text-muted flex items-center gap-1">
            <UserCheck size={13} className="text-status-completed" />
            <span>Signed-in Clicks</span>
          </div>
          <div className="text-[20px] font-bold font-mono text-status-completed">
            {isLoading ? "…" : summary.signed_in}
          </div>
        </div>
        <div className="bg-card border border-border-subtle rounded-md px-4 py-3 flex flex-col gap-1">
          <div className="text-[11px] font-semibold uppercase tracking-[0.05em] text-muted flex items-center gap-1">
            <UserX size={13} className="text-muted" />
            <span>Anonymous Clicks</span>
          </div>
          <div className="text-[20px] font-bold font-mono text-secondary">
            {isLoading ? "…" : summary.anonymous}
          </div>
        </div>
      </div>

      {/* Filter Bar */}
      <div className="admin-filter-bar">
        <div className="admin-filter-group">
          <span className="admin-filter-label">
            <Calendar size={13} />
            <span>Time Range:</span>
          </span>
          <div className="admin-role-filters">
            <button
              type="button"
              className={`admin-filter-chip ${dateRange === "all" ? "active" : ""}`}
              onClick={() => handleDateFilterChange("all")}
            >
              All Time
            </button>
            <button
              type="button"
              className={`admin-filter-chip ${dateRange === "today" ? "active" : ""}`}
              onClick={() => handleDateFilterChange("today")}
            >
              Today
            </button>
            <button
              type="button"
              className={`admin-filter-chip ${dateRange === "7days" ? "active" : ""}`}
              onClick={() => handleDateFilterChange("7days")}
            >
              Last 7 Days
            </button>
            <button
              type="button"
              className={`admin-filter-chip ${dateRange === "30days" ? "active" : ""}`}
              onClick={() => handleDateFilterChange("30days")}
            >
              Last 30 Days
            </button>
          </div>
        </div>

        <div className="admin-filter-group">
          <span className="admin-filter-label">
            <Filter size={13} />
            <span>Type:</span>
          </span>
          <div className="admin-role-filters">
            <button
              type="button"
              className={`admin-filter-chip ${typeFilter === "all" ? "active" : ""}`}
              onClick={() => handleTypeFilterChange("all")}
            >
              All Types
            </button>
            <button
              type="button"
              className={`admin-filter-chip ${typeFilter === "signed_in" ? "active" : ""}`}
              onClick={() => handleTypeFilterChange("signed_in")}
            >
              Signed In
            </button>
            <button
              type="button"
              className={`admin-filter-chip ${typeFilter === "anonymous" ? "active" : ""}`}
              onClick={() => handleTypeFilterChange("anonymous")}
            >
              Anonymous
            </button>
          </div>
        </div>

        <div className="admin-results-count">
          {dateRange !== "all" || typeFilter !== "all"
            ? `${filteredClicks.length} of ${clicks.length} clicks`
            : `${clicks.length} clicks`}
        </div>
      </div>

      {/* Content Area */}
      {isLoading ? (
        <div className="px-5 py-12 flex flex-col items-center justify-center gap-3">
          <RefreshCw size={24} className="animate-spin text-accent-text" />
          <p className="text-[13px] text-muted m-0">Loading footer click records...</p>
        </div>
      ) : error ? (
        <div className="admin-error-box">
          <div className="admin-error-header">
            <AlertTriangle size={16} />
            <span>Error Loading Clicks</span>
          </div>
          <p className="admin-error-msg">{error}</p>
          <Button variant="secondary" onClick={refreshClicks}>
            Try Again
          </Button>
        </div>
      ) : filteredClicks.length === 0 ? (
        <EmptyState
          icon={<MousePointerClick size={32} />}
          titleAs="h2"
          title="No click events recorded"
          description={
            dateRange !== "all" || typeFilter !== "all"
              ? "No click events match the selected filters."
              : "No clicks on the creator GitHub footer link have been recorded yet."
          }
          action={
            (dateRange !== "all" || typeFilter !== "all") && (
              <Button
                variant="secondary"
                className="mt-2"
                onClick={() => {
                  setDateRange("all");
                  setTypeFilter("all");
                }}
              >
                Reset Filters
              </Button>
            )
          }
        />
      ) : (
        <div className="table-container admin-table-container">
          <table className="problems-table admin-table admin-clicks-table">
            <thead>
              <tr>
                <th className="col-click-time">Time</th>
                <th className="col-click-visitor">Visitor</th>
                <th className="col-click-email">Email</th>
                <th className="col-click-type">Type</th>
              </tr>
            </thead>
            <tbody>
              {paginatedClicks.map((click) => (
                <tr key={click.id} className="admin-user-row">
                  <td>
                    <span className="admin-date-text">{formatClickTime(click.clicked_at)}</span>
                  </td>
                  <td>
                    <span
                      style={{
                        fontWeight: 600,
                        color:
                          click.visitor_type === "signed_in"
                            ? "var(--text-primary)"
                            : "var(--text-secondary)",
                      }}
                    >
                      {click.visitor_name}
                    </span>
                  </td>
                  <td>
                    {click.visitor_email ? (
                      <span className="admin-user-email" title={click.visitor_email}>
                        {click.visitor_email}
                      </span>
                    ) : (
                      <span className="admin-user-email-placeholder">—</span>
                    )}
                  </td>
                    <td className="text-center">
                      {click.visitor_type === "signed_in" ? (
                        <span className="admin-badge text-status-completed border-status-completed-border bg-status-completed-bg">
                          <UserCheck size={11} />
                          Signed in
                        </span>
                      ) : (
                        <span className="admin-badge admin-badge-user">
                          <UserX size={11} />
                          Anonymous
                        </span>
                      )}
                    </td>
                </tr>
              ))}
            </tbody>
          </table>

          {/* Pagination Controls */}
          {totalPages > 1 && (
            <div className="admin-pagination">
              <span className="admin-pagination-info">
                Page {currentPage} of {totalPages} ({filteredClicks.length} total)
              </span>
              <div className="admin-pagination-actions">
                <IconButton
                  disabled={currentPage === 1}
                  onClick={() => handlePageChange(currentPage - 1)}
                  aria-label="Previous page"
                >
                  <ChevronLeft size={16} />
                </IconButton>
                <IconButton
                  disabled={currentPage === totalPages}
                  onClick={() => handlePageChange(currentPage + 1)}
                  aria-label="Next page"
                >
                  <ChevronRight size={16} />
                </IconButton>
              </div>
            </div>
          )}
        </div>
      )}
      </div>
    </div>
  );
};
