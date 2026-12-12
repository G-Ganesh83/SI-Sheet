import React from "react";
import { LogOut, X } from "lucide-react";
import { Button, IconButton, ModalShell } from "../ui";

interface SignOutConfirmModalProps {
  isOpen: boolean;
  onClose: () => void;
  onConfirm: () => void;
}

export const SignOutConfirmModal: React.FC<SignOutConfirmModalProps> = ({
  isOpen,
  onClose,
  onConfirm,
}) => {
  return (
    <ModalShell
      isOpen={isOpen}
      onClose={onClose}
      labelledBy="confirm-signout-title"
      size="confirm"
    >
      <div className="px-4 py-[11px] border-b border-border-subtle flex items-center justify-between">
        <div className="flex items-center gap-2">
          <LogOut size={15} className="text-muted" />
          <span
            id="confirm-signout-title"
            className="text-[13px] font-semibold text-primary tracking-[-0.01em]"
          >
            Sign out?
          </span>
        </div>
        <IconButton onClick={onClose} aria-label="Close dialog">
          <X size={15} />
        </IconButton>
      </div>

      <div className="p-4">
        <p className="m-0 text-[13px] text-secondary leading-[1.5]">
          Are you sure you want to sign out?
        </p>
      </div>

      <div className="px-4 py-[10px] border-t border-border-subtle flex items-center justify-end gap-2">
        <Button variant="secondary" onClick={onClose} autoFocus>
          Cancel
        </Button>
        <Button variant="primary" onClick={onConfirm}>
          Sign out
        </Button>
      </div>
    </ModalShell>
  );
};
