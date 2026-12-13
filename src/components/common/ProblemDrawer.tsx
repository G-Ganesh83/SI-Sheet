import React, { Suspense, useState, useEffect, useCallback, useRef } from "react";
import { useTracker } from "../../context/useTracker";
import { useAuth } from "../../context/useAuth";
import { StatusBadge } from "./StatusBadge";
import { RevisionBookmark } from "./RevisionBookmark";
import { ExternalLink, X, Calendar, Tag, FileText, Check, Lock, Pencil } from "lucide-react";
import { LazyEditProblemModal } from "../../routes/routeRegistry";
import { OverlayLoadingFallback } from "./OverlayLoadingFallback";
import { RouteErrorBoundary } from "./RouteErrorBoundary";
import { Button, IconButton, getButtonClasses } from "../ui";
import { sanitizeHttpUrl } from "../../utils/url";

export const ProblemDrawer: React.FC = () => {
  const {
    selectedProblemId,
    setSelectedProblemId,
    problems,
    getProgress,
    updateStatus,
    toggleRevision,
    saveNotes,
    selectTopicFilter,
    selectLabFilter,
  } = useTracker();
  const { user, profile, showAuthPrompt } = useAuth();
  const isAdmin = profile?.role === "admin";

  const problem = problems.find((p) => p.id === selectedProblemId);
  const progress = selectedProblemId ? getProgress(selectedProblemId) : null;

  const [notes, setNotes] = useState("");
  const [isSaving, setIsSaving] = useState(false);
  const [isSaved, setIsSaved] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [isEditOpen, setIsEditOpen] = useState(false);
  const [confirmDiscard, setConfirmDiscard] = useState(false);

  const notesRef = useRef(notes);
  const activeProblemIdRef = useRef(selectedProblemId);

  useEffect(() => {
    notesRef.current = notes;
  }, [notes]);

  useEffect(() => {
    activeProblemIdRef.current = selectedProblemId;
  }, [selectedProblemId]);

  const storedNotes = progress?.notes || "";
  const isDirty = Boolean(user && problem && notes !== storedNotes);

  useEffect(() => {
    // Only reset the local draft when a DIFFERENT problem is opened.
    // Do NOT depend on progress?.notes — that would wipe unsaved edits
    // every time the stored notes change (e.g. after saving).
    if (progress) {
      setNotes(progress.notes || "");
      setIsSaving(false);
      setIsSaved(false);
      setSaveError(null);
      setConfirmDiscard(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedProblemId]);

  const requestCloseDrawer = useCallback(() => {
    if (isDirty) {
      setConfirmDiscard(true);
      return;
    }
    setSelectedProblemId(null);
  }, [isDirty, setSelectedProblemId]);

  useEffect(() => {
    if (!selectedProblemId) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !isEditOpen) {
        if (confirmDiscard) {
          setConfirmDiscard(false);
        } else {
          requestCloseDrawer();
        }
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [selectedProblemId, isEditOpen, confirmDiscard, requestCloseDrawer]);

  useEffect(() => {
    if (!selectedProblemId || !isDirty) return;
    const handleBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = "";
    };
    window.addEventListener("beforeunload", handleBeforeUnload);
    return () => window.removeEventListener("beforeunload", handleBeforeUnload);
  }, [selectedProblemId, isDirty]);

  /** Wrap a personal-action handler: if no session, show auth prompt instead. */
  const requireAuth = useCallback(
    <T extends unknown[]>(fn: (...args: T) => void) =>
      (...args: T) => {
        if (!user) {
          showAuthPrompt();
          return;
        }
        fn(...args);
      },
    [user, showAuthPrompt]
  );

  if (!problem || !progress) return null;

  const handleSaveNotes = async () => {
    if (!user) {
      showAuthPrompt();
      return;
    }
    if (isSaving) return;

    const targetProblemId = problem.id;
    const submittedNotes = notes;
    setIsSaving(true);
    setIsSaved(false);
    setSaveError(null);

    try {
      const result = await saveNotes(targetProblemId, submittedNotes);
      if (activeProblemIdRef.current !== targetProblemId) return;

      if (result && !result.ok) {
        setSaveError(result.error || "Failed to save personal notes. Please try again.");
        return;
      }

      setConfirmDiscard(false);
      if (notesRef.current === submittedNotes) {
        setIsSaved(true);
      }
    } catch (err: unknown) {
      if (activeProblemIdRef.current !== targetProblemId) return;
      setSaveError(
        err instanceof Error ? err.message : "Failed to save personal notes. Please try again."
      );
    } finally {
      if (activeProblemIdRef.current === targetProblemId) {
        setIsSaving(false);
      }
    }
  };


  const getPlatformClass = (platform: string) => {
    switch (platform) {
      case "LeetCode":
        return "leetcode";
      case "InterviewBit":
        return "interviewbit";
      case "HackerRank":
        return "hackerrank";
      case "Smart Interviews":
      default:
        return "smart";
    }
  };

  return (
    <div
      className="drawer-overlay"
      onClick={requestCloseDrawer}
      role="dialog"
      aria-modal="true"
      aria-labelledby="drawer-problem-title"
    >
      <div className="drawer-content" onClick={(e) => e.stopPropagation()}>
        <div className="drawer-handle" />
        <div className="drawer-header">
          <div className="drawer-header-content">
            <div className="drawer-meta-row">
              <span className={`platform-badge ${getPlatformClass(problem.platform)}`}>
                {problem.platform}
              </span>
              <span className="drawer-problem-id">
                ID: {problem.id}
              </span>
              {isAdmin && (
                <Button
                  variant="secondary"
                  className="h-[22px] px-[7px] py-0 text-[11px] gap-1 ml-auto"
                  onClick={() => setIsEditOpen(true)}
                  title={`Edit ${problem.title}`}
                >
                  <Pencil size={11} />
                  <span>Edit</span>
                </Button>
              )}
            </div>
            <h2 id="drawer-problem-title" className="drawer-title">
              {problem.title}
            </h2>
          </div>
          <IconButton
            className="drawer-close-btn"
            onClick={requestCloseDrawer}
            aria-label="Close inspector drawer"
          >
            <X size={16} />
          </IconButton>
        </div>

        <div className="drawer-body">
          {/* Status & Revision Row */}
          <div className="drawer-status-card">
            <div className="drawer-status-col">
              <span className="drawer-status-label">Status</span>
              <StatusBadge
                status={progress.status}
                onChange={requireAuth((s) => updateStatus(problem.id, s))}
              />
            </div>

            <div className="drawer-status-col right">
              <span className="drawer-status-label">Revision</span>
              <RevisionBookmark
                checked={progress.revision}
                onChange={requireAuth(() => toggleRevision(problem.id))}
                label="Need Revision"
              />
            </div>
          </div>

          {/* External Problem Link button */}
          <a
            href={sanitizeHttpUrl(problem.url)}
            target="_blank"
            rel="noopener noreferrer"
            className={getButtonClasses({
              variant: "primary",
              className: "w-full py-2 px-[14px] text-[12.5px] no-underline box-border",
            })}
          >
            <span>Open Problem on {problem.platform}</span>
            <ExternalLink size={13} />
          </a>

          {/* Topics */}
          <div className="drawer-section">
            <div className="drawer-label">
              <Tag size={12} />
              <span>Algorithmic Topics</span>
            </div>
            <div className="drawer-tags-wrap">
              {problem.topics.map((t) => (
                <button
                  key={t}
                  type="button"
                  className="topic-tag"
                  onClick={() => {
                    setSelectedProblemId(null);
                    selectTopicFilter(t);
                  }}
                  title={`Filter by ${t}`}
                >
                  {t}
                </button>
              ))}
            </div>
          </div>

          {/* Lab Dates */}
          <div className="drawer-section">
            <div className="drawer-label">
              <Calendar size={12} />
              <span>Assigned Lab Sessions</span>
            </div>
            <div className="drawer-tags-wrap">
              {problem.labDates.length > 0 ? (
                problem.labDates.map((date) => (
                  <button
                    key={date}
                    type="button"
                    className="lab-date-tag"
                    onClick={() => {
                      setSelectedProblemId(null);
                      selectLabFilter(date);
                    }}
                    title={`Filter by lab: ${date}`}
                  >
                    {date}
                  </button>
                ))
              ) : (
                <span className="drawer-subnote" style={{ marginTop: 0 }}>
                  Catalog problem (no lab session assigned)
                </span>
              )}
            </div>
            {problem.labDates.length > 1 && (
              <p className="drawer-subnote">
                Assigned across multiple lab dates; tracked as a single problem.
              </p>
            )}
          </div>

          {/* Notes Section */}
          <div className="drawer-section drawer-notes-section">
            <div className="drawer-notes-header">
              <div className="drawer-label">
                <FileText size={12} />
                <span>Personal Notes</span>
              </div>
              {isSaving ? (
                <span className="text-[11.5px] font-medium text-muted" aria-live="polite">
                  Saving…
                </span>
              ) : isSaved && !isDirty ? (
                <span className="drawer-notes-saved" aria-live="polite">
                  <Check size={12} /> Saved
                </span>
              ) : null}
            </div>
            {!user ? (
              <button
                type="button"
                className="flex items-center justify-center gap-2 w-full px-[14px] py-5 rounded-md border border-dashed border-border-subtle bg-app text-muted text-[13px] cursor-pointer transition-[border-color,color,background-color] duration-200 hover:border-border-strong hover:text-primary hover:bg-card-hover focus-visible:outline-2 focus-visible:outline-border-strong focus-visible:outline-offset-1"
                onClick={showAuthPrompt}
                aria-label="Sign in to save notes"
              >
                <Lock size={14} className="shrink-0 opacity-70" />
                <span>Sign in to save personal notes</span>
              </button>
            ) : (
              <>
                <textarea
                  className="notes-textarea drawer-textarea"
                  maxLength={10000}
                  placeholder="Record your solution intuition, complexity (O(N) / O(1)), edge cases to remember..."
                  value={notes}
                  onChange={(e) => {
                    notesRef.current = e.target.value;
                    setNotes(e.target.value);
                    if (isSaved) setIsSaved(false);
                    if (saveError) setSaveError(null);
                    if (confirmDiscard) setConfirmDiscard(false);
                  }}
                />
                {saveError && (
                  <p className="text-[12px] text-[var(--status-error,#dc2626)] m-0" role="alert">
                    {saveError}
                  </p>
                )}
                {confirmDiscard ? (
                  <div className="drawer-notes-footer notes-discard-bar" role="alert">
                    <span className="unsaved-prompt-text">Unsaved note changes — discard?</span>
                    <div className="flex gap-[6px]">
                      <Button variant="secondary" onClick={() => setConfirmDiscard(false)}>
                        Keep editing
                      </Button>
                      <Button
                        variant="primary"
                        onClick={() => {
                          setConfirmDiscard(false);
                          setSelectedProblemId(null);
                        }}
                      >
                        Discard
                      </Button>
                    </div>
                  </div>
                ) : (
                  <div className="drawer-notes-footer">
                    <Button variant="secondary" onClick={handleSaveNotes} disabled={isSaving}>
                      <Check size={13} />
                      <span>{isSaving ? "Saving…" : saveError ? "Retry Save" : "Save Notes"}</span>
                    </Button>
                  </div>
                )}
              </>
            )}
          </div>
        </div>
      </div>

      {/* Admin Edit Problem Modal */}
      {isAdmin && isEditOpen && (
        <RouteErrorBoundary
          resetKey={`${problem.id}:drawer-edit`}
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
    </div>
  );
};
