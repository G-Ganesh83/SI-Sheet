import React, { Suspense, useEffect } from "react";
import { Analytics } from "@vercel/analytics/react";
import { AuthProvider } from "./context/AuthContext";
import { useAuth } from "./context/useAuth";
import { PreferencesProvider } from "./context/PreferencesContext";
import { TrackerProvider } from "./context/TrackerContext";
import { useTracker } from "./context/useTracker";
import { AppLayout } from "./components/layout/AppLayout";
import { DashboardView } from "./components/dashboard/DashboardView";
import { AuthPromptModal } from "./components/auth/AuthPromptModal";
import { LoadingScreen } from "./components/auth/LoadingScreen";
import { RouteErrorBoundary } from "./components/common/RouteErrorBoundary";
import { RouteViewFallback } from "./components/common/RouteViewFallback";
import { isAdminTab } from "./utils/routing";
import { loadOnboardingState } from "./utils/storage";
import type { ViewTab } from "./types/tracker";
import {
  LazyContestsView,
  LazyFooterClicksView,
  LazyGuidedTour,
  LazyImportView,
  LazyLabsView,
  LazyProblemsView,
  LazyRevisionView,
  LazyTopicsView,
  LazyUsersView,
} from "./routes/routeRegistry";

const RouteContentReady: React.FC<{ tab: ViewTab; onReady: (tab: ViewTab) => void }> = ({
  tab,
  onReady,
}) => {
  useEffect(() => {
    onReady(tab);
  }, [tab, onReady]);
  return null;
};

const AppContent: React.FC = () => {
  const { activeTab, notifyRouteReady } = useTracker();
  const { isLoading: isAuthLoading, profile } = useAuth();
  const isAdmin = profile?.role === "admin";
  const isBlockedAdminView = isAdminTab(activeTab) && (isAuthLoading || !isAdmin);

  const renderView = () => {
    switch (activeTab) {
      case "problems":
        return <LazyProblemsView />;
      case "topics":
        return <LazyTopicsView />;
      case "labs":
        return <LazyLabsView />;
      case "revision":
        return <LazyRevisionView />;
      case "contests":
        return <LazyContestsView />;
      case "import":
        return <LazyImportView />;
      case "users":
        return <LazyUsersView />;
      case "footer-clicks":
        return <LazyFooterClicksView />;
      case "dashboard":
      default:
        return <DashboardView />;
    }
  };

  return (
    <div key={activeTab} className="view-animated-wrapper">
      {isBlockedAdminView ? (
        <RouteViewFallback />
      ) : (
        <RouteErrorBoundary resetKey={activeTab}>
          <Suspense fallback={<RouteViewFallback />}>
            <RouteContentReady tab={activeTab} onReady={notifyRouteReady} />
            {renderView()}
          </Suspense>
        </RouteErrorBoundary>
      )}
    </div>
  );
};

const GuidedTourHost: React.FC<{ ready: boolean }> = ({ ready }) => {
  const { user, isLoading: isAuthLoading } = useAuth();
  const { manualTourTrigger, isLoadingCatalog } = useTracker();

  const shouldMountTour =
    manualTourTrigger > 0 ||
    (ready && !isAuthLoading && !isLoadingCatalog && !user && loadOnboardingState() === null);

  if (!shouldMountTour) return null;

  return (
    <RouteErrorBoundary compact>
      <Suspense fallback={null}>
        <LazyGuidedTour ready={ready} />
      </Suspense>
    </RouteErrorBoundary>
  );
};

const AppRoot: React.FC = () => {
  const { authPromptOpen, closeAuthPrompt, isLoading } = useAuth();
  const [showStartup, setShowStartup] = React.useState<boolean>(isLoading);
  const [isExiting, setIsExiting] = React.useState<boolean>(false);
  const startupStartTimeRef = React.useRef<number | null>(null);

  React.useEffect(() => {
    if (startupStartTimeRef.current === null) {
      startupStartTimeRef.current = Date.now();
    }
  }, []);

  React.useEffect(() => {
    if (!isLoading && showStartup) {
      const prefersReducedMotion =
        typeof window !== "undefined" &&
        window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

      // For users requesting reduced motion: do not force 1000ms minimum display
      if (prefersReducedMotion) {
        const timer = window.setTimeout(() => {
          setShowStartup(false);
        }, 0);
        return () => window.clearTimeout(timer);
      }

      // Ensure at least 1000ms visual presence before beginning the 260ms exit transition
      const startTime = startupStartTimeRef.current ?? Date.now();
      const elapsed = Date.now() - startTime;
      const remainingMinTime = Math.max(0, 1000 - elapsed);

      const exitTimer = window.setTimeout(() => {
        setIsExiting(true);
      }, remainingMinTime);

      const unmountTimer = window.setTimeout(() => {
        setShowStartup(false);
      }, remainingMinTime + 260);

      return () => {
        window.clearTimeout(exitTimer);
        window.clearTimeout(unmountTimer);
      };
    }
  }, [isLoading, showStartup]);

  return (
    <PreferencesProvider>
      <TrackerProvider>
        <AppLayout>
          <AppContent />
        </AppLayout>
        <GuidedTourHost ready={!showStartup} />
        {authPromptOpen && <AuthPromptModal onClose={closeAuthPrompt} />}
        {showStartup && <LoadingScreen isExiting={isExiting} />}
      </TrackerProvider>
    </PreferencesProvider>
  );
};

export default function App() {
  return (
    <AuthProvider>
      <AppRoot />
      <Analytics />
    </AuthProvider>
  );
}
