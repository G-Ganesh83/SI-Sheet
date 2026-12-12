import React, { useState } from "react";
import { Pencil, X, AlertCircle, Loader2 } from "lucide-react";
import type { Problem } from "../../types/tracker";
import { resolveDbProblemId } from "../../services/progressService";
import { adminEditProblem } from "../../services/adminEditService";
import { useTracker } from "../../context/useTracker";
import { Button, FIELD_INPUT_CLASS, FormField, IconButton, ModalShell } from "../ui";

interface EditProblemModalProps {
  problem: Problem | null;
  isOpen: boolean;
  onClose: () => void;
  onSuccess?: () => void;
}

const PLATFORM_OPTIONS = ["LeetCode", "Smart Interviews", "InterviewBit", "HackerRank"];

interface EditProblemModalInnerProps {
  problem: Problem;
  onClose: () => void;
  onSuccess?: () => void;
}

const EditProblemModalInner: React.FC<EditProblemModalInnerProps> = ({
  problem,
  onClose,
  onSuccess,
}) => {
  const { refreshImportedProblems, showToast } = useTracker();

  const [title, setTitle] = useState(problem.title);
  const [url, setUrl] = useState(problem.url);
  const [platform, setPlatform] = useState(problem.platform || "LeetCode");
  const [topicsInput, setTopicsInput] = useState(problem.topics.join(", "));
  const [labDatesInput, setLabDatesInput] = useState(problem.labDates.join(", "));
  const [isSaving, setIsSaving] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);

    const trimmedTitle = title.trim();
    const trimmedUrl = url.trim();
    const trimmedPlatform = platform.trim();

    if (!trimmedTitle) {
      setErrorMessage("Problem title cannot be empty.");
      return;
    }

    if (!trimmedUrl) {
      setErrorMessage("Problem URL cannot be empty.");
      return;
    }

    if (!/^https?:\/\/[^\s]+$/i.test(trimmedUrl)) {
      setErrorMessage("Please enter a valid HTTP/HTTPS URL.");
      return;
    }

    if (!trimmedPlatform) {
      setErrorMessage("Please select or enter a platform.");
      return;
    }

    const topics = topicsInput
      .split(",")
      .map((t) => t.trim())
      .filter(Boolean);

    const labDates = labDatesInput
      .split(",")
      .map((d) => d.trim())
      .filter(Boolean);

    if (labDates.length === 0) {
      setErrorMessage("At least one lab date assignment is required (e.g. '21 Sep 2026').");
      return;
    }

    setIsSaving(true);
    try {
      // Resolve the actual database UUID to guarantee uuid-preservation
      const dbProblemId = await resolveDbProblemId(problem.id, problem.url, problem.title);

      await adminEditProblem({
        problemId: dbProblemId || undefined,
        originalUrl: problem.url,
        title: trimmedTitle,
        url: trimmedUrl,
        platform: trimmedPlatform,
        topics,
        labDates,
      });

      // Refresh catalog in memory
      await refreshImportedProblems();

      showToast("Problem updated successfully.", "success");
      onSuccess?.();
      onClose();
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      setErrorMessage(msg);
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <ModalShell
      isOpen={true}
      onClose={() => {
        if (!isSaving) onClose();
      }}
      labelledBy="edit-problem-dialog-title"
      size="form"
      closeOnEscape={!isSaving}
      closeOnBackdrop={!isSaving}
    >
      {/* Header */}
      <div className="px-4 py-[11px] border-b border-border-subtle flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Pencil size={15} className="text-accent-text" />
          <span
            id="edit-problem-dialog-title"
            className="text-[13px] font-semibold text-primary tracking-[-0.01em]"
          >
            Edit Catalog Problem
          </span>
        </div>
        <IconButton onClick={onClose} disabled={isSaving} aria-label="Close dialog">
          <X size={15} />
        </IconButton>
      </div>

      {/* Form Body */}
      <form onSubmit={handleSubmit} className="flex flex-col overflow-hidden flex-1">
        <div className="overflow-y-auto px-[14px] py-4 flex flex-col gap-3">
          {errorMessage && (
            <div
              className="flex items-start gap-2 px-[10px] py-2 rounded-sm bg-accent-subtle border border-accent-border text-accent-text text-sm leading-[1.4]"
              role="alert"
            >
              <AlertCircle size={15} className="shrink-0 mt-[1px]" />
              <span>{errorMessage}</span>
            </div>
          )}

          <FormField label="Title">
            <input
              type="text"
              className={FIELD_INPUT_CLASS}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Problem title"
              disabled={isSaving}
              required
            />
          </FormField>

          <FormField label="Problem URL">
            <input
              type="url"
              className={FIELD_INPUT_CLASS}
              value={url}
              onChange={(e) => setUrl(e.target.value)}
              placeholder="https://leetcode.com/problems/..."
              disabled={isSaving}
              required
            />
          </FormField>

          <FormField label="Platform">
            <select
              className="filter-select w-full h-[34px] pl-[10px]"
              value={platform}
              onChange={(e) => setPlatform(e.target.value)}
              disabled={isSaving}
            >
              {PLATFORM_OPTIONS.map((opt) => (
                <option key={opt} value={opt}>
                  {opt}
                </option>
              ))}
              {!PLATFORM_OPTIONS.includes(platform) && platform && (
                <option value={platform}>{platform}</option>
              )}
            </select>
          </FormField>

          <FormField
            label="Topics (comma-separated)"
            hint="Add or remove topics separated by commas. Existing topics will be linked and removed topics unlinked."
          >
            <input
              type="text"
              className={FIELD_INPUT_CLASS}
              value={topicsInput}
              onChange={(e) => setTopicsInput(e.target.value)}
              placeholder="Arrays, Binary Search, Dynamic Programming"
              disabled={isSaving}
            />
          </FormField>

          <FormField
            label="Lab Dates (comma-separated)"
            hint={
              <>
                Format: <code className="font-mono">DD Mon YYYY</code> (e.g. 21 Sep 2026). At least one date required.
              </>
            }
          >
            <input
              type="text"
              className={FIELD_INPUT_CLASS}
              value={labDatesInput}
              onChange={(e) => setLabDatesInput(e.target.value)}
              placeholder="21 Sep 2026, 04 Aug 2026"
              disabled={isSaving}
              required
            />
          </FormField>
        </div>

        {/* Footer Actions */}
        <div className="px-4 py-[10px] border-t border-border-subtle flex items-center justify-end gap-2">
          <Button variant="secondary" onClick={onClose} disabled={isSaving}>
            Cancel
          </Button>
          <Button type="submit" variant="primary" className="gap-[6px]" disabled={isSaving}>
            {isSaving && <Loader2 size={13} className="animate-spin" />}
            <span>{isSaving ? "Saving Changes..." : "Save Changes"}</span>
          </Button>
        </div>
      </form>
    </ModalShell>
  );
};

export const EditProblemModal: React.FC<EditProblemModalProps> = ({
  problem,
  isOpen,
  onClose,
  onSuccess,
}) => {
  if (!isOpen || !problem) return null;

  return (
    <EditProblemModalInner
      key={`${problem.id}:${problem.title}:${problem.url}:${problem.platform}`}
      problem={problem}
      onClose={onClose}
      onSuccess={onSuccess}
    />
  );
};
