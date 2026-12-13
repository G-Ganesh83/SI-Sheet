import React, { Suspense, useState, useCallback, useMemo } from "react";
import type { Problem, ProblemStatus, UserProblemState } from "../../types/tracker";
import { StatusBadge } from "../common/StatusBadge";
import { RevisionBookmark } from "../common/RevisionBookmark";
import { ChevronDown, ChevronUp, ExternalLink, FileEdit, FileText, Pencil } from "lucide-react";
import { LazyEditProblemModal, LazyNotesModal } from "../../routes/routeRegistry";
import { OverlayLoadingFallback } from "../common/OverlayLoadingFallback";
import { RouteErrorBoundary } from "../common/RouteErrorBoundary";
import { IconButton, Tooltip, getIconButtonClasses } from "../ui";
import { sanitizeHttpUrl } from "../../utils/url";
import tableStyles from "./ProblemTable.module.css";

interface ProblemRowProps {
  problem: Problem;
  progress: UserProblemState;
  isAuthenticated: boolean;
  isAdmin: boolean;
  isTourTarget?: boolean;
  isTopicsExpanded?: boolean;
  onToggleTopics?: (problemId: string) => void;
  prioritizedTopic?: string | null;
  onStatusChange: (problemId: string, status: ProblemStatus) => void;
  onToggleRevision: (problemId: string) => void;
  onSaveNotes: (problemId: string, notes: string) => Promise<{ ok: boolean; error?: string } | void> | void;
  onSelectProblem: (problemId: string) => void;
  onSelectTopicFilter: (topic: string) => void;
  onSelectLabFilter: (labDate: string) => void;
  onShowAuthPrompt: () => void;
}

const ProblemRowImpl: React.FC<ProblemRowProps> = ({
  problem,
  progress,
  isAuthenticated,
  isAdmin,
  isTourTarget = false,
  isTopicsExpanded,
  onToggleTopics,
  prioritizedTopic,
  onStatusChange,
  onToggleRevision,
  onSaveNotes,
  onSelectProblem,
  onSelectTopicFilter,
  onSelectLabFilter,
  onShowAuthPrompt,
}) => {
  const [isNotesOpen, setIsNotesOpen] = useState(false);
  const [isEditOpen, setIsEditOpen] = useState(false);
  const [localTopicsExpanded, setLocalTopicsExpanded] = useState(false);
  const topicsExpanded = isTopicsExpanded ?? localTopicsExpanded;
  const handleToggleTopics = useCallback(() => {
    if (onToggleTopics) {
      onToggleTopics(problem.id);
    } else {
      setLocalTopicsExpanded((prev) => !prev);
    }
  }, [onToggleTopics, problem.id]);

  const hasNotes = Boolean(progress.notes && progress.notes.trim().length > 0);
  const activeTopicFilter = prioritizedTopic ?? null;

  const orderedTopics = useMemo(() => {
    if (!activeTopicFilter || !problem.topics.includes(activeTopicFilter)) {
      return problem.topics;
    }
    return [
      activeTopicFilter,
      ...problem.topics.filter((t) => t !== activeTopicFilter),
    ];
  }, [problem.topics, activeTopicFilter]);

  const hiddenTopicCount = Math.max(0, orderedTopics.length - 2);
  const visibleTopics =
    topicsExpanded || hiddenTopicCount === 0 ? orderedTopics : orderedTopics.slice(0, 2);

  const handleStatusChange = useCallback(
    (s: ProblemStatus) => {
      if (!isAuthenticated) {
        onShowAuthPrompt();
        return;
      }
      onStatusChange(problem.id, s);
    },
    [isAuthenticated, onShowAuthPrompt, onStatusChange, problem.id]
  );

  const handleRevisionToggle = useCallback(() => {
    if (!isAuthenticated) {
      onShowAuthPrompt();
      return;
    }
    onToggleRevision(problem.id);
  }, [isAuthenticated, onShowAuthPrompt, onToggleRevision, problem.id]);

  const handleSaveNotes = useCallback(
    async (newNotes: string) => {
      if (!isAuthenticated) {
        onShowAuthPrompt();
        return { ok: false, error: "Sign in required to save personal notes." };
      }
      const res = await onSaveNotes(problem.id, newNotes);
      return res ?? { ok: true };
    },
    [isAuthenticated, onShowAuthPrompt, onSaveNotes, problem.id]
  );

  return (
    <>
      <tr className={`${tableStyles.problemRow} ${topicsExpanded ? tableStyles.topicsExpanded : ""}`}>
        {/* Status Column */}
        <td className={tableStyles.cellStatus} data-tour-id={isTourTarget ? "progress-controls" : undefined}>
          <StatusBadge
            status={progress.status}
            onChange={handleStatusChange}
          />
        </td>

        {/* Problem Title & Platform */}
        <td className={tableStyles.cellTitle}>
          <div className={tableStyles.problemTitleCell}>
            <button
              type="button"
              className={tableStyles.problemTitleLink}
              onClick={() => onSelectProblem(problem.id)}
              title="View problem details and notes"
              aria-label={`View details and notes for ${problem.title}`}
            >
              {problem.title}
            </button>
            <span className={tableStyles.problemPlatformSub}>{problem.platform}</span>
          </div>
        </td>

        {/* Algorithmic Topics (2 visible by default, inline expandable) */}
        <td className={tableStyles.cellTopics}>
          <div className={`${tableStyles.tagsContainer} ${topicsExpanded ? tableStyles.isExpanded : ""}`}>
            {visibleTopics.map((t) => (
              <button
                key={t}
                type="button"
                className="topic-tag"
                onClick={() => onSelectTopicFilter(t)}
                title={`Filter by ${t}`}
              >
                {t}
              </button>
            ))}
            {hiddenTopicCount > 0 && (
              <button
                type="button"
                className="topic-expand-btn"
                onClick={handleToggleTopics}
                aria-expanded={topicsExpanded}
                aria-label={
                  topicsExpanded
                    ? `Show fewer topics for ${problem.title}`
                    : `Show ${hiddenTopicCount} more topic${hiddenTopicCount === 1 ? "" : "s"} for ${problem.title}`
                }
                title={
                  topicsExpanded
                    ? "Collapse topics"
                    : `Show ${hiddenTopicCount} more: ${orderedTopics.slice(2).join(", ")}`
                }
              >
                <span>{topicsExpanded ? "Less" : `+${hiddenTopicCount}`}</span>
                {topicsExpanded ? (
                  <ChevronUp size={11} aria-hidden="true" />
                ) : (
                  <ChevronDown size={11} aria-hidden="true" />
                )}
              </button>
            )}
          </div>
        </td>

        {/* Lab Dates */}
        <td className={tableStyles.cellLabs}>
          <div className={tableStyles.tagsContainer}>
            {problem.labDates.length > 0 ? (
              problem.labDates.map((date) => (
                <button
                  key={date}
                  type="button"
                  className="lab-date-tag"
                  onClick={() => onSelectLabFilter(date)}
                  title={`Filter by lab date: ${date}`}
                >
                  {date}
                </button>
              ))
            ) : (
              <span style={{ fontSize: "11px", color: "var(--text-muted)", opacity: 0.65 }}>—</span>
            )}
          </div>
        </td>

        {/* Revision Toggle */}
        <td className={tableStyles.cellRevision} style={{ textAlign: "center" }}>
          <RevisionBookmark
            checked={progress.revision}
            onChange={handleRevisionToggle}
            compact={true}
          />
        </td>

        {/* Notes Action */}
        <td className={tableStyles.cellNotes} style={{ textAlign: "center" }}>
          <Tooltip
            label={hasNotes ? "Edit notes (saved)" : "Add notes"}
            placement="top"
            inline
          >
            <button
              type="button"
              className={`btn-notes-icon ${hasNotes ? "has-notes" : ""}`}
              onClick={() => {
                if (!isAuthenticated) {
                  onShowAuthPrompt();
                  return;
                }
                setIsNotesOpen(true);
              }}
              aria-label={hasNotes ? `Edit notes for ${problem.title}` : `Add notes for ${problem.title}`}
            >
              {hasNotes ? (
                <FileText size={14} aria-hidden="true" />
              ) : (
                <FileEdit size={14} aria-hidden="true" />
              )}
            </button>
          </Tooltip>
        </td>

        {/* External Link & Admin Edit */}
        <td className={tableStyles.cellOpen} style={{ textAlign: "right" }}>
          <div style={{ display: "inline-flex", alignItems: "center", gap: 4 }}>
            {isAdmin && (
              <IconButton
                tone="secondary"
                tooltip={`Edit ${problem.title}`}
                onClick={() => setIsEditOpen(true)}
                aria-label={`Edit ${problem.title}`}
              >
                <Pencil size={13} />
              </IconButton>
            )}
            <Tooltip label={`Open on ${problem.platform}`} placement="top" inline>
              <a
                href={sanitizeHttpUrl(problem.url)}
                target="_blank"
                rel="noopener noreferrer"
                className={getIconButtonClasses({ tone: "secondary" })}
                aria-label={`Open ${problem.title} on ${problem.platform} (opens in new tab)`}
              >
                <ExternalLink size={13} />
              </a>
            </Tooltip>
          </div>
        </td>
      </tr>

      {/* Inline Notes Modal */}
      {isNotesOpen && (
        <RouteErrorBoundary
          resetKey={`${problem.id}:notes`}
          compact
          onDismiss={() => setIsNotesOpen(false)}
        >
          <Suspense
            fallback={
              <OverlayLoadingFallback
                variant="modal"
                label="Loading notes…"
                modalSize="notes"
                onCancel={() => setIsNotesOpen(false)}
              />
            }
          >
            <LazyNotesModal
              key={problem.id}
              problemTitle={problem.title}
              initialNotes={progress.notes}
              isOpen={isNotesOpen}
              onClose={() => setIsNotesOpen(false)}
              onSave={handleSaveNotes}
            />
          </Suspense>
        </RouteErrorBoundary>
      )}

      {/* Admin Edit Modal */}
      {isAdmin && isEditOpen && (
        <RouteErrorBoundary
          resetKey={`${problem.id}:edit`}
          compact
          onDismiss={() => setIsEditOpen(false)}
        >
          <Suspense
            fallback={
              <OverlayLoadingFallback
                variant="modal"
                label="Loading problem editor…"
                modalSize="form"
                onCancel={() => setIsEditOpen(false)}
              />
            }
          >
            <LazyEditProblemModal
              problem={problem}
              isOpen={isEditOpen}
              onClose={() => setIsEditOpen(false)}
            />
          </Suspense>
        </RouteErrorBoundary>
      )}
    </>
  );
};

export const ProblemRow = React.memo(ProblemRowImpl);
