import React from "react";
import { useTracker } from "../../context/useTracker";
import { useAuth } from "../../context/useAuth";
import type { ViewTab } from "../../types/tracker";
import {
  LayoutDashboard,
  Code2,
  Tags,
  Calendar,
  RotateCcw,
  Sun,
  Moon,
  Terminal,
  Upload,
  Users,
  MousePointerClick,
  LogOut,
  LogIn,
  PanelLeftClose,
  PanelLeftOpen,
  HelpCircle,
} from "lucide-react";
import { recordFooterClick } from "../../services/adminService";

interface SidebarProps {
  onRequestSignOut?: () => void;
}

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

  const renderNavItem = (
    item: { id: ViewTab; label: string; icon: React.ReactNode; badge?: number | string },
    tourId?: string
  ) => {
    const isActive = activeTab === item.id;
    return (
      <button
        key={item.id}
        type="button"
        className={`nav-item ${isActive ? "active" : ""}`}
        onClick={() => setActiveTab(item.id)}
        aria-current={isActive ? "page" : undefined}
        title={sidebarCollapsed ? item.label : undefined}
        aria-label={item.label}
        data-tour-id={tourId}
      >
        <span className="nav-icon">{item.icon}</span>
        {!sidebarCollapsed && <span className="nav-label">{item.label}</span>}
        {!sidebarCollapsed && item.badge !== undefined && (
          <span className="nav-badge">{item.badge}</span>
        )}
      </button>
    );
  };

  return (
    <aside className={`sidebar ${sidebarCollapsed ? "collapsed" : ""}`}>
      <div className="sidebar-header">
        <div className="brand" title={sidebarCollapsed ? "SI Sheet" : undefined}>
          <div className="brand-icon" aria-hidden="true">
            <Terminal size={14} strokeWidth={2.2} />
          </div>
          {!sidebarCollapsed && <span>SI Sheet</span>}
        </div>
        <div className="sidebar-header-actions">
          {!sidebarCollapsed && (
            <button
              type="button"
              className="theme-toggle-btn"
              onClick={toggleTheme}
              title={`Switch to ${theme === "dark" ? "Light" : "Dark"} Mode`}
              aria-label="Toggle color theme"
            >
              {theme === "dark" ? <Sun size={15} /> : <Moon size={15} />}
            </button>
          )}
          <button
            type="button"
            className="theme-toggle-btn"
            onClick={toggleSidebar}
            title={sidebarCollapsed ? "Expand sidebar" : "Collapse sidebar"}
            aria-label={sidebarCollapsed ? "Expand sidebar" : "Collapse sidebar"}
            aria-expanded={!sidebarCollapsed}
          >
            {sidebarCollapsed ? <PanelLeftOpen size={15} /> : <PanelLeftClose size={15} />}
          </button>
        </div>
      </div>

      <nav className="sidebar-nav" aria-label="Primary navigation">
        {renderNavItem({
          id: "dashboard",
          label: "Dashboard",
          icon: <LayoutDashboard size={16} />,
        })}

        {renderNavItem(
          {
            id: "problems",
            label: "Problems",
            icon: <Code2 size={16} />,
            badge: totalProblems,
          },
          "nav-problems"
        )}

        <div className="sidebar-nav-group" data-tour-id="nav-topics-labs">
          {renderNavItem({
            id: "topics",
            label: "Topics",
            icon: <Tags size={16} />,
          })}
          {renderNavItem({
            id: "labs",
            label: "Labs",
            icon: <Calendar size={16} />,
          })}
        </div>

        {renderNavItem({
          id: "revision",
          label: "Revision",
          icon: <RotateCcw size={16} />,
          badge: revisionCount > 0 ? revisionCount : undefined,
        })}

        {isAdmin && (
          <div className="sidebar-admin-section">
            <div className="sidebar-section-divider" role="separator" />
            {!sidebarCollapsed && (
              <div className="sidebar-section-header">
                <span>Admin</span>
              </div>
            )}
            {renderNavItem({
              id: "import",
              label: "Import",
              icon: <Upload size={16} />,
            })}
            {renderNavItem({
              id: "users",
              label: "Users",
              icon: <Users size={16} />,
            })}
            {renderNavItem({
              id: "footer-clicks",
              label: "Footer Clicks",
              icon: <MousePointerClick size={16} />,
            })}
          </div>
        )}
      </nav>

      <div className="sidebar-utilities">
        {sidebarCollapsed && (
          <button
            type="button"
            className="nav-item"
            onClick={toggleTheme}
            title={`Switch to ${theme === "dark" ? "Light" : "Dark"} Mode`}
            aria-label="Toggle color theme"
          >
            <span className="nav-icon">
              {theme === "dark" ? <Sun size={15} /> : <Moon size={15} />}
            </span>
          </button>
        )}
        <button
          type="button"
          className="nav-item sidebar-guide-btn"
          onClick={triggerQuickGuide}
          title="Quick Guide"
          aria-label="Open Quick Guide"
        >
          <span className="nav-icon">
            <HelpCircle size={15} />
          </span>
          {!sidebarCollapsed && <span className="nav-label">Quick Guide</span>}
        </button>
      </div>

      {user ? (
        <div className="sidebar-user" data-tour-id="signin-cta">
          <div className="sidebar-user-avatar">
            {profile?.avatar_url ? (
              <img src={profile.avatar_url} alt={profile.display_name || "User"} />
            ) : (
              <span>{(profile?.display_name || user.email || "U").charAt(0).toUpperCase()}</span>
            )}
          </div>
          {!sidebarCollapsed && (
            <>
              <div className="sidebar-user-info">
                <span className="sidebar-user-name">
                  {profile?.display_name || user.email?.split("@")[0] || "User"}
                </span>
                <span className="sidebar-user-email" title={user.email}>
                  {user.email}
                </span>
              </div>
              <button
                type="button"
                className="sidebar-user-logout"
                onClick={onRequestSignOut ?? signOut}
                title="Sign out"
                aria-label="Sign out"
              >
                <LogOut size={14} />
              </button>
            </>
          )}
        </div>
      ) : (
        <div className="sidebar-signin-wrapper">
          <button
            type="button"
            className="sidebar-signin-btn"
            onClick={showAuthPrompt}
            title="Sign in with Google to save progress"
            aria-label="Sign in"
            data-tour-id="signin-cta"
          >
            <LogIn size={14} />
            {!sidebarCollapsed && <span>Sign in</span>}
          </button>
        </div>
      )}

      {!sidebarCollapsed && (
        <footer className="sidebar-footer">
          <span className="creator-credit">
            Built with <span className="creator-heart" aria-hidden="true">♥</span> by{" "}
            <a
              href="https://github.com/G-Ganesh83"
              target="_blank"
              rel="noopener noreferrer"
              className="creator-link"
              title="Ganesh on GitHub"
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
