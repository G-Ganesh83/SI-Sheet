import React from "react";
import { useTracker } from "../../context/useTracker";
import { useAuth } from "../../context/useAuth";
import type { ViewTab } from "../../types/tracker";
import {
  LayoutDashboard,
  Code2,
  Tags,
  Calendar,
  CalendarClock,
  Bookmark,
  Sun,
  Moon,
  Terminal,
  Upload,
  Users,
  MousePointerClick,
  LogOut,
  LogIn,
  ChevronsLeft,
  ChevronsRight,
  HelpCircle,
} from "lucide-react";
import { recordFooterClick } from "../../services/adminService";
import { SidebarTooltip } from "../common/SidebarTooltip";

interface SidebarProps {
  onRequestSignOut?: () => void;
}

const NAV_ICON_SIZE = 19;
const NAV_ICON_STROKE = 1.75;

export const Sidebar: React.FC<SidebarProps> = ({ onRequestSignOut }) => {
  const {
    activeTab,
    setActiveTab,
    theme,
    toggleTheme,
    sidebarCollapsed,
    toggleSidebar,
    totalProblems,
    revisionCount,
    triggerQuickGuide,
  } = useTracker();
  const { user, profile, signOut, showAuthPrompt } = useAuth();

  const isAdmin = profile?.role === "admin";
  const themeActionLabel = theme === "dark" ? "Light mode" : "Dark mode";
  const themeValueLabel = theme === "dark" ? "Dark" : "Light";
  const collapseLabel = sidebarCollapsed ? "Expand sidebar" : "Collapse sidebar";

  const renderNavItem = (
    item: { id: ViewTab; label: string; icon: React.ReactNode; badge?: number | string },
    tourId?: string
  ) => {
    const isActive = activeTab === item.id;
    return (
      <SidebarTooltip key={item.id} label={item.label} disabled={!sidebarCollapsed}>
        <button
          type="button"
          className={`dual-nav-row ${isActive ? "is-active" : ""}`}
          onClick={() => setActiveTab(item.id)}
          aria-current={isActive ? "page" : undefined}
          aria-label={item.label}
          data-tour-id={tourId}
        >
          <span className="dual-icon-cell">{item.icon}</span>
          <span className="dual-label-cell" aria-hidden={sidebarCollapsed}>
            <span className="dual-nav-label">{item.label}</span>
            {item.badge !== undefined && (
              <span className="dual-nav-count">{item.badge}</span>
            )}
          </span>
        </button>
      </SidebarTooltip>
    );
  };

  const userDisplayName = profile?.display_name || user?.email?.split("@")[0] || "Account";
  const collapsedProfileLabel = user ? `${userDisplayName} · Sign out` : "Sign in";

  return (
    <aside className={`sidebar ${sidebarCollapsed ? "collapsed" : ""}`}>
      <div className="dual-header">
        <div className="dual-header-logo-cell">
          <div className="dual-brand-icon" aria-hidden="true">
            <Terminal size={14} strokeWidth={2.2} />
          </div>
        </div>

        {sidebarCollapsed ? (
          <SidebarTooltip label={collapseLabel} disabled={false}>
            <button
              type="button"
              className="dual-collapse-btn"
              onClick={toggleSidebar}
              aria-label={collapseLabel}
              aria-expanded={false}
            >
              <ChevronsRight size={15} strokeWidth={1.75} />
            </button>
          </SidebarTooltip>
        ) : (
          <div className="dual-header-main">
            <span className="dual-brand-name">SI Sheet</span>
            <div className="dual-header-actions">
              <SidebarTooltip label={collapseLabel} placement="bottom" inline>
                <button
                  type="button"
                  className="dual-collapse-btn"
                  onClick={toggleSidebar}
                  aria-label={collapseLabel}
                  aria-expanded={true}
                >
                  <ChevronsLeft size={16} strokeWidth={1.75} />
                </button>
              </SidebarTooltip>
            </div>
          </div>
        )}
      </div>

      <nav className="dual-nav" aria-label="Primary navigation">
        {renderNavItem({
          id: "dashboard",
          label: "Dashboard",
          icon: <LayoutDashboard size={NAV_ICON_SIZE} strokeWidth={NAV_ICON_STROKE} />,
        })}

        {renderNavItem(
          {
            id: "problems",
            label: "Problems",
            icon: <Code2 size={NAV_ICON_SIZE} strokeWidth={NAV_ICON_STROKE} />,
            badge: totalProblems,
          },
          "nav-problems"
        )}

        <div className="dual-nav-group" data-tour-id="nav-topics-labs">
          {renderNavItem({
            id: "topics",
            label: "Topics",
            icon: <Tags size={NAV_ICON_SIZE} strokeWidth={NAV_ICON_STROKE} />,
          })}
          {renderNavItem({
            id: "labs",
            label: "Labs",
            icon: <Calendar size={NAV_ICON_SIZE} strokeWidth={NAV_ICON_STROKE} />,
          })}
        </div>

        {renderNavItem({
          id: "revision",
          label: "Revision",
          icon: <Bookmark size={NAV_ICON_SIZE} strokeWidth={NAV_ICON_STROKE} />,
          badge: revisionCount > 0 ? revisionCount : undefined,
        })}

        {renderNavItem(
          {
            id: "contests",
            label: "Contests",
            icon: <CalendarClock size={NAV_ICON_SIZE} strokeWidth={NAV_ICON_STROKE} />,
          },
          "nav-contests"
        )}

        {isAdmin && (
          <div className="dual-admin-section">
            <div className="dual-section-divider" role="separator" />
            {!sidebarCollapsed && (
              <div className="dual-section-header">
                <span className="dual-section-title">Admin</span>
              </div>
            )}
            {renderNavItem({
              id: "import",
              label: "Import",
              icon: <Upload size={NAV_ICON_SIZE} strokeWidth={NAV_ICON_STROKE} />,
            })}
            {renderNavItem({
              id: "users",
              label: "Users",
              icon: <Users size={NAV_ICON_SIZE} strokeWidth={NAV_ICON_STROKE} />,
            })}
            {renderNavItem({
              id: "footer-clicks",
              label: "Footer Clicks",
              icon: <MousePointerClick size={NAV_ICON_SIZE} strokeWidth={NAV_ICON_STROKE} />,
            })}
          </div>
        )}
      </nav>

      <div className="dual-utilities">
        <SidebarTooltip label={`Switch to ${themeActionLabel}`} disabled={!sidebarCollapsed}>
          <button
            type="button"
            className="dual-nav-row"
            onClick={toggleTheme}
            aria-label={`Switch to ${themeActionLabel}`}
          >
            <span className="dual-icon-cell">
              {theme === "dark" ? (
                <Sun size={NAV_ICON_SIZE} strokeWidth={NAV_ICON_STROKE} />
              ) : (
                <Moon size={NAV_ICON_SIZE} strokeWidth={NAV_ICON_STROKE} />
              )}
            </span>
            <span className="dual-label-cell" aria-hidden={sidebarCollapsed}>
              <span className="dual-nav-label">Theme</span>
              <span className="dual-nav-count">{themeValueLabel}</span>
            </span>
          </button>
        </SidebarTooltip>

        <SidebarTooltip label="Quick Guide" disabled={!sidebarCollapsed}>
          <button
            type="button"
            className="dual-nav-row"
            onClick={triggerQuickGuide}
            aria-label="Quick Guide"
          >
            <span className="dual-icon-cell">
              <HelpCircle size={NAV_ICON_SIZE} strokeWidth={NAV_ICON_STROKE} />
            </span>
            <span className="dual-label-cell" aria-hidden={sidebarCollapsed}>
              <span className="dual-nav-label">Quick Guide</span>
            </span>
          </button>
        </SidebarTooltip>
      </div>

      <div className="dual-account-section">
        {user ? (
          sidebarCollapsed ? (
            <SidebarTooltip label={collapsedProfileLabel} disabled={false}>
              <button
                type="button"
                className="dual-account-collapsed-btn"
                onClick={onRequestSignOut ?? signOut}
                aria-label={collapsedProfileLabel}
                data-tour-id="signin-cta"
              >
                <div className="dual-avatar">
                  {profile?.avatar_url ? (
                    <img src={profile.avatar_url} alt={profile.display_name || "User"} />
                  ) : (
                    <span>{(profile?.display_name || user.email || "U").charAt(0).toUpperCase()}</span>
                  )}
                </div>
              </button>
            </SidebarTooltip>
          ) : (
            <div className="dual-account-row" data-tour-id="signin-cta">
              <div className="dual-avatar-cell">
                <div className="dual-avatar">
                  {profile?.avatar_url ? (
                    <img src={profile.avatar_url} alt={profile.display_name || "User"} />
                  ) : (
                    <span>{(profile?.display_name || user.email || "U").charAt(0).toUpperCase()}</span>
                  )}
                </div>
              </div>
              <div className="dual-account-main">
                <div className="dual-account-info">
                  <span className="dual-account-name">{userDisplayName}</span>
                  <span className="dual-account-email">{user.email}</span>
                </div>
                <SidebarTooltip label="Sign out" placement="top" inline>
                  <button
                    type="button"
                    className="dual-header-btn"
                    onClick={onRequestSignOut ?? signOut}
                    aria-label="Sign out"
                  >
                    <LogOut size={15} strokeWidth={NAV_ICON_STROKE} />
                  </button>
                </SidebarTooltip>
              </div>
            </div>
          )
        ) : (
          <SidebarTooltip label={collapsedProfileLabel} disabled={!sidebarCollapsed}>
            <button
              type="button"
              className="dual-nav-row"
              onClick={showAuthPrompt}
              aria-label="Sign in"
              data-tour-id="signin-cta"
            >
              <span className="dual-icon-cell">
                <LogIn size={NAV_ICON_SIZE} strokeWidth={NAV_ICON_STROKE} />
              </span>
              <span className="dual-label-cell" aria-hidden={sidebarCollapsed}>
                <span className="dual-nav-label">Sign in</span>
              </span>
            </button>
          </SidebarTooltip>
        )}
      </div>

      {!sidebarCollapsed && (
        <footer className="sidebar-footer">
          <span className="creator-credit">
            Built with <span className="creator-heart" aria-hidden="true">♥</span> by{" "}
            <a
              href="https://github.com/G-Ganesh83"
              target="_blank"
              rel="noopener noreferrer"
              className="creator-link"
              aria-label="Ganesh on GitHub (opens in new tab)"
              onClick={(e) => {
                if (!user) {
                  e.preventDefault();
                  showAuthPrompt();
                  return;
                }
                void recordFooterClick();
              }}
            >
              Ganesh
            </a>{" "}
            · v2.1
          </span>
        </footer>
      )}
    </aside>
  );
};
