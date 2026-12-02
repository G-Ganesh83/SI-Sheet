import React, { useState, useEffect, useCallback } from "react";
import { createPortal } from "react-dom";
import { FileText, X, Check } from "lucide-react";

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

  return createPortal(
    <div
      className="modal-overlay"
      onClick={requestClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="notes-title"
    >
      <div className="notes-dialog" onClick={(e) => e.stopPropagation()}>
        <div className="notes-header">
          <div className="notes-header-left">
            <FileText size={14} className="notes-header-icon" />
            <span id="notes-title" className="notes-title">
              Personal Notes
            </span>
            {isDirty && <span className="unsaved-dot" title="Unsaved changes" />}
          </div>
          <button
            type="button"
            className="btn-icon"
            onClick={requestClose}
            aria-label="Close notes dialog"
          >
            <X size={15} />
          </button>
        </div>

        <div className="notes-body">
          <div className="notes-problem-title">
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
          <div className="notes-footer notes-discard-bar" role="alert">
            <span className="unsaved-prompt-text">Discard unsaved notes?</span>
            <div style={{ display: "flex", gap: 6 }}>
              <button
                type="button"
                className="btn-secondary"
                onClick={() => setConfirmDiscard(false)}
              >
                Keep editing
              </button>
              <button
                type="button"
                className="btn-primary"
                onClick={() => {
                  setConfirmDiscard(false);
                  onClose();
                }}
              >
                Discard
              </button>
            </div>
          </div>
        ) : (
          <div className="notes-footer">
            <button type="button" className="btn-secondary" onClick={requestClose}>
              Cancel
            </button>
            <button type="button" className="btn-primary" onClick={handleSave}>
              <Check size={13} />
              <span>Save</span>
            </button>
          </div>
        )}
      </div>
    </div>,
    document.body
  );
};
