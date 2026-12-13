import React, { useState, useEffect, useCallback, useRef } from "react";
import { FileText, X, Check } from "lucide-react";
import { Button, IconButton, ModalShell } from "../ui";

interface NotesPopoverProps {
  problemTitle: string;
  initialNotes: string;
  isOpen: boolean;
  onClose: () => void;
  onSave: (notes: string) => Promise<{ ok: boolean; error?: string } | void> | void;
}

export const NotesModal: React.FC<NotesPopoverProps> = ({
  problemTitle,
  initialNotes,
  isOpen,
  onClose,
  onSave,
}) => {
  const [text, setText] = useState(initialNotes);
  const [isSaving, setIsSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [confirmDiscard, setConfirmDiscard] = useState(false);
  const textRef = useRef(text);
  const isMountedRef = useRef(true);

  useEffect(() => {
    textRef.current = text;
  }, [text]);

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
    };
  }, []);

  const isDirty = text !== initialNotes;

  const requestClose = useCallback(() => {
    if (isSaving) return;
    if (isDirty) {
      setConfirmDiscard(true);
      return;
    }
    onClose();
  }, [isSaving, isDirty, onClose]);

  const handleEscape = useCallback(() => {
    if (confirmDiscard) {
      setConfirmDiscard(false);
    } else {
      requestClose();
    }
  }, [confirmDiscard, requestClose]);

  useEffect(() => {
    if (!isOpen || !isDirty) return;
    const handleBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = "";
    };
    window.addEventListener("beforeunload", handleBeforeUnload);
    return () => window.removeEventListener("beforeunload", handleBeforeUnload);
  }, [isOpen, isDirty]);

  if (!isOpen) return null;

  const handleSave = async () => {
    if (isSaving) return;
    const submittedText = text;
    setIsSaving(true);
    setSaveError(null);

    try {
      const result = await onSave(submittedText);
      if (!isMountedRef.current) return;

      if (result && result.ok === false) {
        setSaveError(result.error || "Failed to save notes. Please try again.");
        return;
      }

      setConfirmDiscard(false);
      if (textRef.current === submittedText) {
        onClose();
      }
    } catch (err: unknown) {
      if (!isMountedRef.current) return;
      setSaveError(err instanceof Error ? err.message : "Failed to save notes. Please try again.");
    } finally {
      if (isMountedRef.current) {
        setIsSaving(false);
      }
    }
  };

  return (
    <ModalShell
      isOpen={isOpen}
      onClose={requestClose}
      onEscape={handleEscape}
      labelledBy="notes-title"
      size="notes"
    >
      <div className="px-4 py-[11px] border-b border-border-subtle flex items-center justify-between">
        <div className="flex items-center gap-2">
          <FileText size={14} className="text-muted" />
          <span id="notes-title" className="text-[13px] font-semibold text-primary tracking-[-0.01em]">
            Personal Notes
          </span>
          {isDirty && <span className="unsaved-dot" title="Unsaved changes" />}
        </div>
        <IconButton onClick={requestClose} aria-label="Close notes dialog">
          <X size={15} />
        </IconButton>
      </div>

      <div className="px-4 py-[14px] flex flex-col gap-[10px]">
        <div className="text-[12.5px] font-semibold text-secondary leading-[1.4] overflow-hidden text-ellipsis whitespace-nowrap">
          {problemTitle}
        </div>
        <textarea
          className="notes-textarea"
          maxLength={10000}
          placeholder="Key insights, edge cases, time/space complexity notes, optimal data structure..."
          value={text}
          onChange={(e) => {
            textRef.current = e.target.value;
            setText(e.target.value);
            if (saveError) setSaveError(null);
            if (confirmDiscard) setConfirmDiscard(false);
          }}
          autoFocus
        />
        {saveError && (
          <p className="text-[12px] text-[var(--status-error,#dc2626)] m-0" role="alert">
            {saveError}
          </p>
        )}
      </div>

      {confirmDiscard ? (
        <div
          className="px-4 py-[10px] border-t border-border-subtle flex items-center justify-end gap-2 notes-discard-bar"
          role="alert"
        >
          <span className="unsaved-prompt-text">Discard unsaved notes?</span>
          <div className="flex gap-[6px]">
            <Button variant="secondary" onClick={() => setConfirmDiscard(false)}>
              Keep editing
            </Button>
            <Button
              variant="primary"
              onClick={() => {
                setConfirmDiscard(false);
                onClose();
              }}
            >
              Discard
            </Button>
          </div>
        </div>
      ) : (
        <div className="px-4 py-[10px] border-t border-border-subtle flex items-center justify-end gap-2">
          <Button variant="secondary" onClick={requestClose} disabled={isSaving}>
            Cancel
          </Button>
          <Button variant="primary" onClick={handleSave} disabled={isSaving}>
            <Check size={13} />
            <span>{isSaving ? "Saving…" : saveError ? "Retry Save" : "Save"}</span>
          </Button>
        </div>
      )}
    </ModalShell>
  );
};
