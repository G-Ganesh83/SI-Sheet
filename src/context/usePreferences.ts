import { useContext } from "react";
import {
  PreferencesActionsContext,
  PreferencesContext,
  type PreferencesActionsValue,
  type PreferencesContextValue,
} from "./PreferencesContextBase";

export function usePreferences(): PreferencesContextValue {
  const ctx = useContext(PreferencesContext);
  if (!ctx) {
    throw new Error("usePreferences must be used within a PreferencesProvider");
  }
  return ctx;
}

export function usePreferencesActions(): PreferencesActionsValue {
  const ctx = useContext(PreferencesActionsContext);
  if (!ctx) {
    throw new Error("usePreferencesActions must be used within a PreferencesProvider");
  }
  return ctx;
}
