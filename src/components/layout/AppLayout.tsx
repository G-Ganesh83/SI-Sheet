import React, { Suspense, useState, useEffect, useRef } from "react";
import { useTracker } from "../../context/useTracker";
import { usePreferences } from "../../context/usePreferences";
import { useAuth } from "../../context/useAuth";
import { Sidebar } from "./Sidebar";
import { UserAvatar } from "../common/UserAvatar";
import { SignOutConfirmModal } from "../auth/SignOutConfirmModal";
import { OverlayLoadingFallback } from "../common/OverlayLoadingFallback";
import { RouteErrorBoundary } from "../common/RouteErrorBoundary";
import { LazyProblemDrawer, preloadRoute } from "../../routes/routeRegistry";
import { IconButton } from "../ui";
import styles from "./AppLayout.module.css";
import type { ViewTab } from "../../types/tracker";
import {
  LayoutDashboard,
  Code2,
  Tags,
  Calendar,
  CalendarClock,
  Bookmark,
  Terminal,
  Sun,
  Moon,
  Upload,
  Users,
  MousePointerClick,
  LogOut,
  LogIn,
  HelpCircle,
  RefreshCw,
  AlertCircle,
} from "lucide-react";

export const AppLayout: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const {
    activeTab,
    setActiveTab,
    revisionCount,
    catalogStatus,
    catalogError,
    retryCatalogFetch,
    progressError,
    retryProgressFetch,
    triggerQuickGuide,
    selectedProblemId,
    setSelectedProblemId,
  } = useTracker();
  const { theme, toggleTheme } = usePreferences();
  const { user, profile, signOut, showAuthPrompt } = useAuth();
  const [showSignOutConfirm, setShowSignOutConfirm] = useState(false);
  const [isRetrying, setIsRetrying] = useState(false);
  const activeNavItemRef = useRef<HTMLButtonElement | null>(null);

  const isAdmin = profile?.role === "admin";

  // Auto-scroll active item into view on narrow screens
  useEffect(() => {
    if (activeNavItemRef.current) {
      activeNavItemRef.current.scrollIntoView({
        behavior: "smooth",
        inline: "nearest",
        block: "nearest",
      });
    }
  }, [activeTab]);

  const mobileNavItems: { id: ViewTab; label: string; icon: React.ReactNode; tourId?: string }[] = [
    { id: "dashboard", label: "Dashboard", icon: <LayoutDashboard size={17} /> },
    { id: "problems", label: "Problems", icon: <Code2 size={17} />, tourId: "nav-problems" },
    { id: "topics", label: "Topics", icon: <Tags size={17} />, tourId: "nav-topics-labs" },
    { id: "labs", label: "Labs", icon: <Calendar size={17} /> },
    { id: "revision", label: "Revision", icon: <Bookmark size={17} /> },
    { id: "contests", label: "Contests", icon: <CalendarClock size={17} />, tourId: "nav-contests" },
    ...(isAdmin
      ? [
        { id: "import" as ViewTab, label: "Import", icon: <Upload size={17} /> },
        { id: "users" as ViewTab, label: "Users", icon: <Users size={17} /> },
        { id: "footer-clicks" as ViewTab, label: "Clicks", icon: <MousePointerClick size={17} /> },
      ]
      : []),
  ];

  const showCatalogNotice =
    catalogStatus === "stale-cache" ||
    catalogStatus === "offline-fallback" ||
    catalogStatus === "error";

  const handleRetry = async () => {
    setIsRetrying(true);
    try {
      if (showCatalogNotice) {
        await retryCatalogFetch();
      }
      if (progressError && user) {
        await retryProgressFetch();
      }
    } finally {
      setIsRetrying(false);
    }
  };

  return (
    <div className={styles.appContainer}>
      {/* Desktop Synchronized Dual-Column Sidebar */}
      <Sidebar onRequestSignOut={() => setShowSignOutConfirm(true)} />

      {/* Main Content Area */}
      <div className={styles.mainContent}>
        {/* Mobile Top Header */}
        <header className={styles.mobileHeader}>
          <div className="brand">
            <div className="brand-icon" aria-hidden="true">
              <Terminal size={14} strokeWidth={2.2} />
            </div>
            <span>SI Sheet</span>
          </div>
          <div className={styles.mobileHeaderActions}>
            <button
              type="button"
              className="theme-toggle-btn"
              onClick={triggerQuickGuide}
              title="Quick Guide"
              aria-label="Open Quick Guide"
            >
              <HelpCircle size={15} />
            </button>
            <button
              type="button"
              className="theme-toggle-btn"
              onClick={toggleTheme}
              title={`Switch to ${theme === "dark" ? "Light" : "Dark"} Mode`}
              aria-label="Toggle color theme"
            >
              {theme === "dark" ? <Sun size={15} /> : <Moon size={15} />}
            </button>
            {user ? (
              <div className={styles.mobileUserArea} data-tour-id="signin-cta">
                <div
                  className={styles.mobileAvatar}
                  title={user.email || profile?.display_name || "Signed in"}
                  aria-label={user.email || profile?.display_name || "Signed in"}
                >
                  <UserAvatar
                    src={profile?.avatar_url}
                    name={profile?.display_name}
                    email={user.email}
                  />
                </div>
                <IconButton
                  className={styles.mobileLogoutBtn}
                  onClick={() => setShowSignOutConfirm(true)}
                  title="Sign out"
                  aria-label="Sign out"
                >
                  <LogOut size={15} />
                </IconButton>
              </div>
            ) : (
              <IconButton
                className={styles.mobileSigninBtn}
                onClick={showAuthPrompt}
                title="Sign in"
                aria-label="Sign in"
                data-tour-id="signin-cta"
              >
                <LogIn size={15} />
              </IconButton>
            )}
          </div>
        </header>

        {/* Subtle status notice when offline/stale catalog or progress load error */}
        {(showCatalogNotice || progressError) && (
          <div className={styles.syncStatusBanner} role="status" aria-live="polite">
            <div className={styles.syncStatusLeft}>
              <AlertCircle size={14} className={styles.syncStatusIcon} />
              <span>{catalogError || progressError}</span>
            </div>
            <button
              type="button"
              className="section-action"
              onClick={() => void handleRetry()}
              disabled={isRetrying}
            >
              <RefreshCw size={11} className={isRetrying ? "spin" : ""} />
              <span>{isRetrying ? "Retrying..." : "Retry"}</span>
            </button>
          </div>
        )}

        {/* View Child Components */}
        <main className={styles.mainRegion}>{children}</main>

        {/* Mobile Bottom Navigation */}
        <nav className={styles.mobileBottomNav} aria-label="Mobile navigation">
          {mobileNavItems.map((item) => (
            <button
              key={item.id}
              ref={activeTab === item.id ? activeNavItemRef : undefined}
              type="button"
              className={`${styles.mobileNavItem} ${activeTab === item.id ? styles.active : ""}`}
              onClick={() => setActiveTab(item.id)}
              onMouseEnter={() => preloadRoute(item.id)}
              onFocus={() => preloadRoute(item.id)}
              aria-current={activeTab === item.id ? "page" : undefined}
              data-tour-id={item.tourId}
            >
              <div className={styles.mobileNavIconWrapper}>
                {item.icon}
                {item.id === "revision" && revisionCount > 0 && (
                  <span className={styles.mobileNavBadgeDot} />
                )}
              </div>
              <span className={styles.mobileNavLabel}>{item.label}</span>
            </button>
          ))}
        </nav>
      </div>

      {/* Slide-out problem inspector drawer */}
      {selectedProblemId && (
        <RouteErrorBoundary
          resetKey={selectedProblemId}
          compact
          onDismiss={() => setSelectedProblemId(null)}
        >
          <Suspense
            fallback={
              <OverlayLoadingFallback
                variant="drawer"
                label="Loading problem details…"
                onCancel={() => setSelectedProblemId(null)}
              />
            }
          >
            <LazyProblemDrawer />
          </Suspense>
        </RouteErrorBoundary>
      )}

      {/* Confirmation modal before signing out */}
      <SignOutConfirmModal
        isOpen={showSignOutConfirm}
        onClose={() => setShowSignOutConfirm(false)}
        onConfirm={async () => {
          setShowSignOutConfirm(false);
          await signOut();
        }}
      />
    </div>
  );
};

