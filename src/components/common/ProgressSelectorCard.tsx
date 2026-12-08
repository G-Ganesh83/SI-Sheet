import React from "react";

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
    <div className="progress-selector-slot">
      <button
        type="button"
        aria-pressed={isSelected}
        className={`progress-selector-card ${isSelected ? "is-selected" : ""}`}
        onClick={onSelect}
        title={title}
      >
        <div className="progress-selector-row">
          <span className="progress-selector-name">{title}</span>
          <span className={`progress-selector-count ${isComplete ? "is-complete" : ""}`}>
            {isAuthenticated
              ? `${completed} / ${total}`
              : `${total} ${total === 1 ? "problem" : "problems"}`}
          </span>
        </div>

        {isAuthenticated && (
          <div className="progress-selector-bar" aria-hidden="true">
            <div
              className="progress-selector-bar-fill"
              style={{ width: `${percentage}%` }}
            />
          </div>
        )}
      </button>
    </div>
  );
};
