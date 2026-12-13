import { createContext } from "react";
import type { DashboardLayoutConfig } from "../utils/dashboardLayout";
import type { TableDensity, ThemePreference } from "../utils/storage";
import type { FilterState } from "../types/tracker";

export interface PreferencesActionsValue {
  toggleTheme: () => void;
  toggleSidebar: () => void;
  setTableDensity: (density: TableDensity) => void;
  setDashboardLayout: (layout: DashboardLayoutConfig) => void;
  resetDashboardLayout: () => void;
  setProblemSortPreference: (sort: FilterState["sortBy"]) => void;
}

export interface PreferencesContextValue extends PreferencesActionsValue {
  theme: "dark" | "light";
  themePreference: ThemePreference;
  sidebarCollapsed: boolean;
  tableDensity: TableDensity;
  dashboardLayout: DashboardLayoutConfig;
}

export const PreferencesContext = createContext<PreferencesContextValue | undefined>(undefined);
export const PreferencesActionsContext = createContext<PreferencesActionsValue | undefined>(
  undefined
);
