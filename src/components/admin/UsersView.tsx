import React, { useEffect, useState, useMemo, useCallback } from "react";
import { useAuth } from "../../context/useAuth";
import { fetchAdminUsers } from "../../services/adminService";
import type { AdminUser } from "../../types/admin";
import { UserAvatar } from "../common/UserAvatar";
import { Button, EmptyState, IconButton, Skeleton } from "../ui";
import {
  Users,
  Search,
  X,
  RefreshCw,
  ShieldCheck,
  User as UserIcon,
  CheckCircle2,
  Clock,
  RotateCcw,
  AlertTriangle,
} from "lucide-react";

type RoleFilter = "all" | "admin" | "user";

export const UsersView: React.FC = () => {
  const { profile, user, isLoading: isAuthLoading } = useAuth();
  const isAdmin = profile?.role === "admin";

  const [users, setUsers] = useState<AdminUser[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(() => Boolean(isAdmin));
  const [error, setError] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState<string>("");
  const [roleFilter, setRoleFilter] = useState<RoleFilter>("all");
  const [isRefreshing, setIsRefreshing] = useState<boolean>(false);
  const [currentTime, setCurrentTime] = useState<number>(() => Date.now());

  // Periodically refresh relative time display approximately once per minute
  useEffect(() => {
    const interval = window.setInterval(() => {
      setCurrentTime(Date.now());
    }, 60 * 1000);

    return () => {
      window.clearInterval(interval);
    };
  }, []);

  useEffect(() => {
    let isMounted = true;
    if (!isAdmin) return;

    const load = async () => {
      try {
        const data = await fetchAdminUsers();
        if (isMounted) {
          setUsers(data);
          setError(null);
        }
      } catch (err: unknown) {
        if (isMounted) {
          const msg = err instanceof Error ? err.message : "Failed to load users.";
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

  const refreshUsers = useCallback(async () => {
    if (!isAdmin) return;
    setIsRefreshing(true);
    setError(null);

    try {
      const data = await fetchAdminUsers();
      setUsers(data);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Failed to load users.";
      setError(msg);
    } finally {
      setIsRefreshing(false);
    }
  }, [isAdmin]);

  // Summary Metrics
  const totalUsersCount = users.length;
  const adminUsersCount = users.filter((u) => u.role === "admin").length;
  const standardUsersCount = users.filter((u) => u.role === "user").length;

  // Filtered Users
  const filteredUsers = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    return users.filter((u) => {
      // Role Filter
      if (roleFilter !== "all" && u.role !== roleFilter) {
        return false;
      }
      // Search Filter
      if (query) {
        const matchesName = u.display_name?.toLowerCase().includes(query) ?? false;
        const matchesEmail = u.email?.toLowerCase().includes(query) ?? false;
        if (!matchesName && !matchesEmail) {
          return false;
        }
      }
      return true;
    });
  }, [users, roleFilter, searchQuery]);

  if (isAuthLoading) {
    return (
      <div className="view-container" aria-busy="true" aria-label="Loading users">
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

  const formatDate = (isoString: string | null): string => {
    if (!isoString) return "—";
    try {
      const d = new Date(isoString);
      if (isNaN(d.getTime())) return "—";
      return d.toLocaleDateString(undefined, {
        year: "numeric",
        month: "short",
        day: "numeric",
      });
    } catch {
      return isoString;
    }
  };

  const formatDateTime = (isoString: string | null): string => {
    if (!isoString) return "Never";
    try {
      const d = new Date(isoString);
      if (isNaN(d.getTime())) return "Never";
      return d.toLocaleString(undefined, {
        year: "numeric",
        month: "short",
        day: "numeric",
        hour: "2-digit",
        minute: "2-digit",
      });
    } catch {
      return isoString;
    }
  };

  const formatLastActive = (
    isoString: string | null,
    now: number
  ): { text: string; isRecent: boolean } => {
    if (!isoString) return { text: "Never", isRecent: false };
    try {
      const timestamp = new Date(isoString).getTime();
      if (isNaN(timestamp)) return { text: "Never", isRecent: false };

      const diffMs = now - timestamp;
      if (diffMs < 0) {
        return { text: "Just now", isRecent: true };
      }

      const diffMins = Math.floor(diffMs / (60 * 1000));
      const diffHours = Math.floor(diffMs / (60 * 60 * 1000));

      if (diffMins < 5) {
        return { text: "Just now", isRecent: true };
      }

      if (diffMins < 60) {
        return { text: `${diffMins} min ago`, isRecent: false };
      }

      if (diffHours < 24) {
        return { text: `${diffHours} hr ago`, isRecent: false };
      }

      const dateObj = new Date(timestamp);
      const nowDate = new Date(now);
      const yesterday = new Date(now);
      yesterday.setDate(nowDate.getDate() - 1);

      const isYesterday =
        dateObj.getDate() === yesterday.getDate() &&
        dateObj.getMonth() === yesterday.getMonth() &&
        dateObj.getFullYear() === yesterday.getFullYear();

      if (isYesterday) {
        return { text: "Yesterday", isRecent: false };
      }

      const isSameYear = dateObj.getFullYear() === nowDate.getFullYear();
      return {
        text: dateObj.toLocaleDateString(undefined, {
          month: "short",
          day: "numeric",
          ...(isSameYear ? {} : { year: "numeric" }),
        }),
        isRecent: false,
      };
    } catch {
      return { text: isoString, isRecent: false };
    }
  };

  return (
    <div className="view-container">
      <div className="flex flex-col gap-4 w-full max-md:gap-3">
      {/* Top Header */}
      <div className="flex items-start justify-between gap-4 pb-1 max-md:flex-col max-md:items-start max-md:gap-[10px]">
        <div>
          <div className="inline-flex items-center gap-[5px] text-[11px] font-semibold uppercase tracking-[0.06em] text-accent-text bg-accent-subtle border border-accent-border px-2 py-[2px] rounded-sm mb-[6px]">
            <ShieldCheck size={12} />
            <span>Admin Control Panel</span>
          </div>
          <h1 className="text-[20px] font-bold text-primary tracking-[-0.02em] m-0 mb-1">
            Users
          </h1>
          <p className="text-[13px] text-muted m-0 max-w-[600px] leading-[1.45] max-md:text-sm">
            Inspect registered accounts, view aggregated progress metrics, and monitor user activity.
          </p>
        </div>
        <Button
          variant="secondary"
          className="max-md:self-start"
          onClick={refreshUsers}
          disabled={isLoading || isRefreshing}
          title="Refresh users list"
        >
          <RefreshCw size={14} className={isRefreshing ? "animate-spin" : ""} />
          <span>Refresh</span>
        </Button>
      </div>

      {/* Summary KPI Badges */}
      <div className="grid grid-cols-[repeat(auto-fit,minmax(160px,1fr))] gap-3 max-md:grid-cols-[repeat(auto-fit,minmax(130px,1fr))] max-md:gap-2">
        <div className="bg-card border border-border-subtle rounded-md px-4 py-3 flex flex-col gap-1">
          <div className="text-[11px] font-semibold uppercase tracking-[0.05em] text-muted">
            Total Users
          </div>
          <div className="text-[20px] font-bold font-mono text-primary">
            {isLoading ? "…" : totalUsersCount}
          </div>
        </div>
        <div className="bg-card border border-border-subtle rounded-md px-4 py-3 flex flex-col gap-1">
          <div className="text-[11px] font-semibold uppercase tracking-[0.05em] text-muted">
            Admins
          </div>
          <div className="text-[20px] font-bold font-mono text-primary">
            {isLoading ? "…" : adminUsersCount}
          </div>
        </div>
        <div className="bg-card border border-border-subtle rounded-md px-4 py-3 flex flex-col gap-1">
          <div className="text-[11px] font-semibold uppercase tracking-[0.05em] text-muted">
            Regular Users
          </div>
          <div className="text-[20px] font-bold font-mono text-primary">
            {isLoading ? "…" : standardUsersCount}
          </div>
        </div>
      </div>

      {/* Search & Filter Bar */}
      <div className="admin-filter-bar">
        <div className="search-input-wrapper admin-search-wrapper">
          <Search size={14} className="search-icon" />
          <input
            type="text"
            className="search-input"
            placeholder="Search by display name or email..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
          />
          {searchQuery && (
            <IconButton
              className="absolute right-[7px] top-1/2 -translate-y-1/2 w-[22px] h-[22px] p-0"
              onClick={() => setSearchQuery("")}
              aria-label="Clear search"
            >
              <X size={13} />
            </IconButton>
          )}
        </div>

        <div className="admin-role-filters">
          <button
            type="button"
            className={`admin-filter-chip ${roleFilter === "all" ? "active" : ""}`}
            onClick={() => setRoleFilter("all")}
          >
            All Roles ({users.length})
          </button>
          <button
            type="button"
            className={`admin-filter-chip ${roleFilter === "admin" ? "active" : ""}`}
            onClick={() => setRoleFilter("admin")}
          >
            Admins ({adminUsersCount})
          </button>
          <button
            type="button"
            className={`admin-filter-chip ${roleFilter === "user" ? "active" : ""}`}
            onClick={() => setRoleFilter("user")}
          >
            Users ({standardUsersCount})
          </button>
        </div>

        <div className="admin-results-count">
          {searchQuery || roleFilter !== "all"
            ? `${filteredUsers.length} of ${users.length} users`
            : `${users.length} users`}
        </div>
      </div>

      {/* Content Area */}
      {isLoading ? (
        <div className="px-5 py-12 flex flex-col items-center justify-center gap-3">
          <RefreshCw size={24} className="animate-spin text-accent-text" />
          <p className="text-[13px] text-muted m-0">Loading users and progress records...</p>
        </div>
      ) : error ? (
        <div className="admin-error-box">
          <div className="admin-error-header">
            <AlertTriangle size={16} />
            <span>Error Loading Users</span>
          </div>
          <p className="admin-error-msg">{error}</p>
          <Button variant="secondary" onClick={refreshUsers}>
            Try Again
          </Button>
        </div>
      ) : filteredUsers.length === 0 ? (
        <EmptyState
          icon={<Users size={32} />}
          titleAs="h2"
          title="No users found"
          description={
            searchQuery || roleFilter !== "all"
              ? "No accounts match the current search or role filter criteria."
              : "No user accounts registered yet."
          }
          action={
            (searchQuery || roleFilter !== "all") && (
              <Button
                variant="secondary"
                className="mt-2"
                onClick={() => {
                  setSearchQuery("");
                  setRoleFilter("all");
                }}
              >
                Reset Filters
              </Button>
            )
          }
        />
      ) : (
        <div className="table-container admin-table-container">
          <table className="problems-table admin-table admin-users-table">
            <thead>
              <tr>
                <th className="col-user">User</th>
                <th className="col-role">Role</th>
                <th className="col-stat">Completed</th>
                <th className="col-stat">In Progress</th>
                <th className="col-stat">Revision</th>
                <th className="col-joined">Joined</th>
                <th className="col-last-active">Last Active</th>
                <th className="col-last-signin">Last Sign-in</th>
              </tr>
            </thead>
            <tbody>
              {filteredUsers.map((item) => {
                const lastActive = formatLastActive(item.last_seen_at, currentTime);
                return (
                  <tr key={item.id} className="admin-user-row">
                    <td>
                      <div className="admin-user-cell">
                        <div className="admin-avatar">
                          <UserAvatar
                            src={item.avatar_url}
                            name={item.display_name}
                            email={item.email}
                          />
                        </div>
                        <div className="admin-user-meta">
                          <span className="admin-user-name">
                            {item.display_name || "Anonymous Learner"}
                          </span>
                          {item.email ? (
                            <span className="admin-user-email" title={item.email}>
                              {item.email}
                            </span>
                          ) : (
                            <span className="admin-user-email-placeholder">—</span>
                          )}
                        </div>
                      </div>
                    </td>
                    <td>
                      {item.role === "admin" ? (
                        <span className="admin-badge admin-badge-admin">
                          <ShieldCheck size={11} />
                          Admin
                        </span>
                      ) : (
                        <span className="admin-badge admin-badge-user">
                          <UserIcon size={11} />
                          User
                        </span>
                      )}
                    </td>
                    <td style={{ textAlign: "center" }}>
                      <span className="admin-stat-chip admin-stat-completed">
                        <CheckCircle2 size={12} />
                        <span className="admin-stat-num">{item.completed_count}</span>
                      </span>
                    </td>
                    <td style={{ textAlign: "center" }}>
                      <span className="admin-stat-chip admin-stat-in-progress">
                        <Clock size={12} />
                        <span className="admin-stat-num">{item.in_progress_count}</span>
                      </span>
                    </td>
                    <td style={{ textAlign: "center" }}>
                      <span className="admin-stat-chip admin-stat-revision">
                        <RotateCcw size={12} />
                        <span className="admin-stat-num">{item.revision_count}</span>
                      </span>
                    </td>
                    <td>
                      <span className="admin-date-text">{formatDate(item.created_at)}</span>
                    </td>
                    <td>
                      <div
                        className="admin-last-active-cell"
                        title={item.last_seen_at ? formatDateTime(item.last_seen_at) : "Never"}
                      >
                        {lastActive.isRecent && (
                          <span className="admin-active-dot" aria-hidden="true" />
                        )}
                        <span className="admin-date-text">{lastActive.text}</span>
                      </div>
                    </td>
                    <td>
                      <span className="admin-date-text">{formatDateTime(item.last_sign_in_at)}</span>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
      </div>
    </div>
  );
};
