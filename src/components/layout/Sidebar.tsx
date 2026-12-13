import React from "react";
import { useTracker } from "../../context/useTracker";
import { usePreferences } from "../../context/usePreferences";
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
import { Tooltip } from "../ui";
import { UserAvatar } from "../common/UserAvatar";
import { preloadRoute } from "../../routes/routeRegistry";
import { recordFooterClick } from "../../services/footerTelemetry";
import styles from "./Sidebar.module.css";

interface SidebarProps {
  onRequestSignOut?: () => void;
}

const NAV_ICON_SIZE = 19;
const NAV_ICON_STROKE = 1.75;

export const Sidebar: React.FC<SidebarProps> = ({ onRequestSignOut }) => {
  const {
    activeTab,
    setActiveTab,
    totalProblems,
    revisionCount,
    triggerQuickGuide,
  } = useTracker();
  const { theme, toggleTheme, sidebarCollapsed, toggleSidebar } = usePreferences();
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
      <Tooltip key={item.id} label={item.label} disabled={!sidebarCollapsed}>
        <button
          type="button"
          className={`${styles.dualNavRow} ${isActive ? styles.isActive : ""}`}
          onClick={() => setActiveTab(item.id)}
          onMouseEnter={() => preloadRoute(item.id)}
          onFocus={() => preloadRoute(item.id)}
          aria-current={isActive ? "page" : undefined}
          aria-label={sidebarCollapsed ? item.label : undefined}
          data-tour-id={tourId}
        >
          <span className={styles.dualIconCell}>{item.icon}</span>
          <span className={styles.dualLabelCell} aria-hidden={sidebarCollapsed}>
            <span className={styles.dualNavLabel}>{item.label}</span>
            {item.badge !== undefined && (
              <span className={styles.dualNavCount}>{item.badge}</span>
            )}
          </span>
        </button>
      </Tooltip>
    );
  };

  const userDisplayName = profile?.display_name || user?.email?.split("@")[0] || "Account";
  const collapsedProfileLabel = user ? `${userDisplayName} · Sign out` : "Sign in";

  return (
    <aside className={`${styles.sidebar} ${sidebarCollapsed ? styles.collapsed : ""}`}>
      <div className={styles.dualHeader}>
        <div className={styles.dualHeaderLogoCell}>
          <div className={styles.dualBrandIcon} aria-hidden="true">
            <Terminal size={14} strokeWidth={2.2} />
          </div>
        </div>

        {sidebarCollapsed ? (
          <Tooltip label={collapseLabel} disabled={false}>
            <button
              type="button"
              className={styles.dualCollapseBtn}
              onClick={toggleSidebar}
              aria-label={collapseLabel}
              aria-expanded={false}
            >
              <ChevronsRight size={15} strokeWidth={1.75} />
            </button>
          </Tooltip>
        ) : (
          <div className={styles.dualHeaderMain}>
            <span className={styles.dualBrandName}>SI Sheet</span>
            <div className={styles.dualHeaderActions}>
              <Tooltip label={collapseLabel} placement="bottom" inline>
                <button
                  type="button"
                  className={styles.dualCollapseBtn}
                  onClick={toggleSidebar}
                  aria-label={collapseLabel}
                  aria-expanded={true}
                >
                  <ChevronsLeft size={16} strokeWidth={1.75} />
                </button>
              </Tooltip>
            </div>
          </div>
        )}
      </div>

      <nav className={styles.dualNav} aria-label="Primary navigation">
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

        <div className={styles.dualNavGroup} data-tour-id="nav-topics-labs">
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
          <div className={styles.dualAdminSection}>
            <div className={styles.dualSectionDivider} role="separator" />
            <div className={styles.dualSectionHeader} aria-hidden={sidebarCollapsed}>
              <span className={styles.dualSectionTitle}>Admin</span>
            </div>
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

      <div className={styles.dualUtilities}>
        <Tooltip label={`Switch to ${themeActionLabel}`} disabled={!sidebarCollapsed}>
          <button
            type="button"
            className={styles.dualNavRow}
            onClick={toggleTheme}
            aria-label={
              sidebarCollapsed
                ? `Switch to ${themeActionLabel}`
                : `Theme ${themeValueLabel}, switch to ${themeActionLabel.toLowerCase()}`
            }
          >
            <span className={styles.dualIconCell}>
              {theme === "dark" ? (
                <Sun size={NAV_ICON_SIZE} strokeWidth={NAV_ICON_STROKE} />
              ) : (
                <Moon size={NAV_ICON_SIZE} strokeWidth={NAV_ICON_STROKE} />
              )}
            </span>
            <span className={styles.dualLabelCell} aria-hidden={sidebarCollapsed}>
              <span className={styles.dualNavLabel}>Theme</span>
              <span className={styles.dualNavCount}>{themeValueLabel}</span>
            </span>
          </button>
        </Tooltip>

        <Tooltip label="Quick Guide" disabled={!sidebarCollapsed}>
          <button
            type="button"
            className={styles.dualNavRow}
            onClick={triggerQuickGuide}
            aria-label="Quick Guide"
          >
            <span className={styles.dualIconCell}>
              <HelpCircle size={NAV_ICON_SIZE} strokeWidth={NAV_ICON_STROKE} />
            </span>
            <span className={styles.dualLabelCell} aria-hidden={sidebarCollapsed}>
              <span className={styles.dualNavLabel}>Quick Guide</span>
            </span>
          </button>
        </Tooltip>
      </div>

      <div className={styles.dualAccountSection}>
        {user ? (
          sidebarCollapsed ? (
            <Tooltip label={collapsedProfileLabel} disabled={false}>
              <button
                type="button"
                className={styles.dualAccountCollapsedBtn}
                onClick={onRequestSignOut ?? signOut}
                aria-label={collapsedProfileLabel}
                data-tour-id="signin-cta"
              >
                <div className={styles.dualAvatar}>
                  <UserAvatar
                    src={profile?.avatar_url}
                    name={profile?.display_name}
                    email={user.email}
                  />
                </div>
              </button>
            </Tooltip>
          ) : (
            <div className={styles.dualAccountRow} data-tour-id="signin-cta">
              <div className={styles.dualAvatarCell}>
                <div className={styles.dualAvatar}>
                  <UserAvatar
                    src={profile?.avatar_url}
                    name={profile?.display_name}
                    email={user.email}
                  />
                </div>
              </div>
              <div className={styles.dualAccountMain}>
                <div className={styles.dualAccountInfo}>
                  <span className={styles.dualAccountName}>{userDisplayName}</span>
                  <span className={styles.dualAccountEmail}>{user.email}</span>
                </div>
                <Tooltip label="Sign out" placement="top" inline>
                  <button
                    type="button"
                    className={styles.dualHeaderBtn}
                    onClick={onRequestSignOut ?? signOut}
                    aria-label="Sign out"
                  >
                    <LogOut size={15} strokeWidth={NAV_ICON_STROKE} />
                  </button>
                </Tooltip>
              </div>
            </div>
          )
        ) : (
          <Tooltip label={collapsedProfileLabel} disabled={!sidebarCollapsed}>
            <button
              type="button"
              className={styles.dualNavRow}
              onClick={showAuthPrompt}
              aria-label="Sign in"
              data-tour-id="signin-cta"
            >
              <span className={styles.dualIconCell}>
                <LogIn size={NAV_ICON_SIZE} strokeWidth={NAV_ICON_STROKE} />
              </span>
              <span className={styles.dualLabelCell} aria-hidden={sidebarCollapsed}>
                <span className={styles.dualNavLabel}>Sign in</span>
              </span>
            </button>
          </Tooltip>
        )}
      </div>

      <footer className={styles.sidebarFooter} aria-hidden={sidebarCollapsed}>
        <span className="creator-credit">
          Built with <span className="creator-heart" aria-hidden="true">♥</span> by{" "}
          <a
            href="https://github.com/G-Ganesh83"
            target="_blank"
            rel="noopener noreferrer"
            className="creator-link"
            tabIndex={sidebarCollapsed ? -1 : undefined}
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
    </aside>
  );
};
