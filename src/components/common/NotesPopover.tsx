import React, { useState, useEffect, useCallback } from "react";
import { FileText, X, Check } from "lucide-react";
import { Button, IconButton, ModalShell } from "../ui";

interface NotesPopoverProps {
  problemTitle: string;
  initialNotes: string;
  isOpen: boolean;
  onClose: () => void;
  onSave: (notes: string) => void;
}

export const NotesModal: React.FC<NotesPopoverProps> = ({
  problemTitle,
  initialNotes,
  isOpen,
  onClose,
  onSave,
}) => {
  const [text, setText] = useState(initialNotes);
  const [confirmDiscard, setConfirmDiscard] = useState(false);

  const isDirty = text !== initialNotes;

  const requestClose = useCallback(() => {
    if (isDirty) {
      setConfirmDiscard(true);
      return;
    }
    onClose();
  }, [isDirty, onClose]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.stopPropagation();
        if (confirmDiscard) {
          setConfirmDiscard(false);
        } else {
          requestClose();
        }
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isOpen, confirmDiscard, requestClose]);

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

  const handleSave = () => {
    onSave(text);
    setConfirmDiscard(false);
    onClose();
  };

  return (
    <ModalShell
      isOpen={isOpen}
      onClose={requestClose}
      labelledBy="notes-title"
      size="notes"
      closeOnEscape={false}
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
          placeholder="Key insights, edge cases, time/space complexity notes, optimal data structure..."
          value={text}
          onChange={(e) => {
            setText(e.target.value);
            if (confirmDiscard) setConfirmDiscard(false);
          }}
          autoFocus
        />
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
          <Button variant="secondary" onClick={requestClose}>
            Cancel
          </Button>
          <Button variant="primary" onClick={handleSave}>
            <Check size={13} />
            <span>Save</span>
          </Button>
        </div>
      )}
    </ModalShell>
  );
};
