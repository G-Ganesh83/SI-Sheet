import React from "react";
import styles from "./ProgressSelector.module.css";

interface ProgressSelectorCardProps {
  title: string;
  completed: number;
  total: number;
  isSelected: boolean;
  isAuthenticated: boolean;
  onSelect: () => void;
}

export const ProgressSelectorCard: React.FC<ProgressSelectorCardProps> = ({
  title,
  completed,
  total,
  isSelected,
  isAuthenticated,
  onSelect,
}) => {
  const percentage = total > 0 ? Math.round((completed / total) * 100) : 0;
  const isComplete = isAuthenticated && total > 0 && completed === total;

  return (
    <div className={styles.progressSelectorSlot}>
      <button
        type="button"
        aria-pressed={isSelected}
        className={`${styles.progressSelectorCard} ${isSelected ? styles.isSelected : ""}`}
        onClick={onSelect}
        title={title}
      >
        <div className={styles.progressSelectorRow}>
          <span className={styles.progressSelectorName}>{title}</span>
          <span className={`${styles.progressSelectorCount} ${isComplete ? styles.isComplete : ""}`}>
            {isAuthenticated
              ? `${completed} / ${total}`
              : `${total} ${total === 1 ? "problem" : "problems"}`}
          </span>
        </div>

        {isAuthenticated && (
          <div className={styles.progressSelectorBar} aria-hidden="true">
            <div
              className={styles.progressSelectorBarFill}
              style={{ width: `${percentage}%` }}
            />
          </div>
        )}
      </button>
    </div>
  );
};
