import React from "react";
import { Terminal } from "lucide-react";
import styles from "./LoadingScreen.module.css";

interface LoadingScreenProps {
  isExiting?: boolean;
}

export const LoadingScreen: React.FC<LoadingScreenProps> = ({ isExiting = false }) => {
  return (
    <div
      className={`${styles.startupScreen} ${isExiting ? styles.startupScreenExiting : ""}`}
      role="status"
      aria-live="polite"
      id="startup-loading-screen"
    >
      <span className="sr-only">Initializing SI Sheet...</span>
      <div className="flex items-center gap-[14px]" aria-hidden="true">
        <div className="w-[42px] h-[42px] flex items-center justify-center bg-card border border-border rounded-md text-accent shadow-sm shrink-0">
          <Terminal size={22} strokeWidth={2.2} />
        </div>
        <span className={styles.startupWordmark}>SI SHEET</span>
      </div>
    </div>
  );
};
