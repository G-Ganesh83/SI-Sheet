import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { flushSync } from "react-dom";
import type { FilterState } from "../types/tracker";
import { DEFAULT_DASHBOARD_LAYOUT, type DashboardLayoutConfig } from "../utils/dashboardLayout";
import {
  getSystemTheme,
  loadPreferences,
  resolveTheme,
  savePreferences,
  type TableDensity,
  type ThemePreference,
  type UserPreferences,
} from "../utils/storage";
import {
  PreferencesActionsContext,
  PreferencesContext,
  type PreferencesActionsValue,
  type PreferencesContextValue,
} from "./PreferencesContextBase";

export const PreferencesProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [preferences, setPreferences] = useState<UserPreferences>(() => loadPreferences());
  const [systemTheme, setSystemTheme] = useState<"dark" | "light">(() => getSystemTheme());

  const theme: "dark" | "light" =
    preferences.theme === "system" ? systemTheme : resolveTheme(preferences.theme);

  useEffect(() => {
    if (typeof window === "undefined" || !window.matchMedia) return;
    const media = window.matchMedia("(prefers-color-scheme: light)");
    const handleChange = () => {
      setSystemTheme(media.matches ? "light" : "dark");
    };
    media.addEventListener("change", handleChange);
    return () => media.removeEventListener("change", handleChange);
  }, []);

  const applyThemeToDocument = useCallback((resolved: "dark" | "light") => {
    const root = document.documentElement;
    root.setAttribute("data-theme", resolved);
    root.style.colorScheme = resolved;
    root.classList.toggle("dark", resolved === "dark");
    const themeColorMeta = document.querySelector('meta[name="theme-color"]');
    if (themeColorMeta) {
      themeColorMeta.setAttribute("content", resolved === "dark" ? "#090a0d" : "#fcfcfd");
    }
  }, []);

  useEffect(() => {
    savePreferences(preferences);
    applyThemeToDocument(theme);
  }, [preferences, theme, applyThemeToDocument]);

  const preferencesRef = useRef(preferences);
  const systemThemeRef = useRef(systemTheme);
  useEffect(() => {
    preferencesRef.current = preferences;
  }, [preferences]);
  useEffect(() => {
    systemThemeRef.current = systemTheme;
  }, [systemTheme]);

  const themeTransitionRef = useRef<{ skipTransition?: () => void } | null>(null);
  const themeFallbackTimerRef = useRef<number | null>(null);

  const toggleTheme = useCallback(() => {
    const currentResolved =
      preferencesRef.current.theme === "system"
        ? systemThemeRef.current
        : preferencesRef.current.theme;
    const nextTheme: ThemePreference = currentResolved === "dark" ? "light" : "dark";
    const reducedMotion =
      typeof window !== "undefined" &&
      window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

    if (themeTransitionRef.current?.skipTransition) {
      themeTransitionRef.current.skipTransition();
      themeTransitionRef.current = null;
    }
    if (themeFallbackTimerRef.current !== null) {
      window.clearTimeout(themeFallbackTimerRef.current);
      themeFallbackTimerRef.current = null;
    }

    const commitTheme = () => {
      applyThemeToDocument(nextTheme);
      setPreferences((prev) => ({ ...prev, theme: nextTheme }));
    };

    if (reducedMotion) {
      commitTheme();
      return;
    }

    const docWithVT = document as Document & {
      startViewTransition?: (cb: () => void) => {
        finished: Promise<void>;
        skipTransition: () => void;
      };
    };

    if (typeof docWithVT.startViewTransition === "function") {
      document.documentElement.classList.add("is-theme-vt");
      const transition = docWithVT.startViewTransition(() => {
        flushSync(() => {
          commitTheme();
        });
      });
      themeTransitionRef.current = transition;
      void transition.finished.finally(() => {
        document.documentElement.classList.remove("is-theme-vt");
        if (themeTransitionRef.current === transition) {
          themeTransitionRef.current = null;
        }
      });
      return;
    }

    document.documentElement.classList.add("is-theme-transitioning");
    commitTheme();
    themeFallbackTimerRef.current = window.setTimeout(() => {
      document.documentElement.classList.remove("is-theme-transitioning");
      themeFallbackTimerRef.current = null;
    }, 220);
  }, [applyThemeToDocument]);

  const toggleSidebar = useCallback(() => {
    setPreferences((prev) => ({
      ...prev,
      sidebarCollapsed: !prev.sidebarCollapsed,
    }));
  }, []);

  const setTableDensity = useCallback((tableDensity: TableDensity) => {
    setPreferences((prev) =>
      prev.tableDensity === tableDensity ? prev : { ...prev, tableDensity }
    );
  }, []);

  const setDashboardLayout = useCallback((dashboardLayout: DashboardLayoutConfig) => {
    setPreferences((prev) => ({
      ...prev,
      dashboardLayout,
    }));
  }, []);

  const resetDashboardLayout = useCallback(() => {
    setPreferences((prev) => ({
      ...prev,
      dashboardLayout: DEFAULT_DASHBOARD_LAYOUT,
    }));
  }, []);

  const setProblemSortPreference = useCallback((problemSort: FilterState["sortBy"]) => {
    setPreferences((prev) =>
      prev.problemSort === problemSort ? prev : { ...prev, problemSort }
    );
  }, []);

  const actionsValue = useMemo<PreferencesActionsValue>(
    () => ({
      toggleTheme,
      toggleSidebar,
      setTableDensity,
      setDashboardLayout,
      resetDashboardLayout,
      setProblemSortPreference,
    }),
    [
      toggleTheme,
      toggleSidebar,
      setTableDensity,
      setDashboardLayout,
      resetDashboardLayout,
      setProblemSortPreference,
    ]
  );

  const contextValue = useMemo<PreferencesContextValue>(
    () => ({
      theme,
      themePreference: preferences.theme,
      sidebarCollapsed: preferences.sidebarCollapsed,
      tableDensity: preferences.tableDensity,
      dashboardLayout: preferences.dashboardLayout,
      ...actionsValue,
    }),
    [
      theme,
      preferences.theme,
      preferences.sidebarCollapsed,
      preferences.tableDensity,
      preferences.dashboardLayout,
      actionsValue,
    ]
  );

  return (
    <PreferencesActionsContext.Provider value={actionsValue}>
      <PreferencesContext.Provider value={contextValue}>{children}</PreferencesContext.Provider>
    </PreferencesActionsContext.Provider>
  );
};
