import React, { useState } from "react";
import { Terminal, Shield, AlertCircle } from "lucide-react";
import { useAuth } from "../../context/useAuth";

export const LoginView: React.FC = () => {
  const { signInWithGoogle, error, clearError } = useAuth();
  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleSignIn = async () => {
    if (isSubmitting) return;
    setIsSubmitting(true);
    try {
      await signInWithGoogle();
    } finally {
      // Browser redirects away during OAuth, but in case of instant error:
      setIsSubmitting(false);
    }
  };

  return (
    <div className="relative min-h-screen flex items-center justify-center bg-app p-6 overflow-hidden">
      <main className="relative z-[1] w-full max-w-[380px] bg-card border border-border rounded-lg shadow-lg px-6 py-[28px] flex flex-col gap-4 box-border">
        {/* Header Branding */}
        <div className="flex flex-col items-center text-center gap-2">
          <div
            className="w-[36px] h-[36px] rounded-sm bg-card border border-border flex items-center justify-center text-accent shadow-sm mb-[2px]"
            aria-hidden="true"
          >
            <Terminal size={20} strokeWidth={2.2} />
          </div>
          <h1 className="text-[18px] font-bold text-primary tracking-[-0.02em] m-0">
            SI Sheet
          </h1>
          <p className="text-sm text-muted leading-[1.4] m-0 max-w-[290px]">
            Smart Interviews Curated DSA Problem Tracker &amp; Lab Milestones
          </p>
        </div>

        {/* Short useful benefit message */}
        <p className="text-[12.5px] text-secondary text-center leading-[1.5] m-0 px-1">
          Track problem status, build your revision queue, and keep notes synchronized across all your devices.
        </p>

        {/* Error Alert if any */}
        {error && (
          <div
            className="flex items-center gap-[10px] px-[14px] py-3 bg-status-not-started-bg border border-status-not-started-border rounded-md text-status-not-started text-[13px]"
            role="alert"
          >
            <AlertCircle size={15} className="shrink-0" />
            <span className="flex-1 leading-[1.4]">{error}</span>
            <button
              type="button"
              className="bg-transparent border-0 text-status-not-started text-[16px] cursor-pointer px-1 opacity-80 hover:opacity-100 transition-opacity duration-[120ms]"
              onClick={clearError}
              aria-label="Dismiss error"
            >
              &times;
            </button>
          </div>
        )}

        {/* Sign In Action Area */}
        <div className="flex flex-col gap-3">
          <button
            type="button"
            className="w-full flex items-center justify-center gap-[10px] h-[38px] px-4 bg-elevated text-primary border border-border rounded-md text-[13px] font-medium cursor-pointer shadow-sm transition-[background-color,border-color,box-shadow,transform] duration-[120ms] hover:enabled:bg-card-hover hover:enabled:border-border-strong active:enabled:scale-[0.99] disabled:opacity-65 disabled:cursor-not-allowed focus-visible:outline-2 focus-visible:outline-accent focus-visible:outline-offset-1"
            onClick={handleSignIn}
            disabled={isSubmitting}
            id="google-signin-button"
            aria-busy={isSubmitting}
          >
            {isSubmitting ? (
              <span
                className="w-[14px] h-[14px] border-2 border-border-strong border-t-primary rounded-full animate-spin shrink-0"
                aria-hidden="true"
              />
            ) : (
              <svg
                className="shrink-0"
                viewBox="0 0 24 24"
                width="16"
                height="16"
                xmlns="http://www.w3.org/2000/svg"
                aria-hidden="true"
              >
                <path
                  fill="#4285F4"
                  d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17z"
                />
                <path
                  fill="#34A853"
                  d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.1-6.72-4.93H1.25v3.15C3.26 21.36 7.33 24 12 24z"
                />
                <path
                  fill="#FBBC05"
                  d="M5.28 14.27c-.25-.72-.38-1.49-.38-2.27s.13-1.55.38-2.27V6.58H1.25C.45 8.18 0 9.99 0 12s.45 3.82 1.25 5.42l4.03-3.15z"
                />
                <path
                  fill="#EA4335"
                  d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.33 0 3.26 2.64 1.25 6.58l4.03 3.15c.95-2.83 3.6-4.98 6.72-4.98z"
                />
              </svg>
            )}
            <span>{isSubmitting ? "Connecting…" : "Continue with Google"}</span>
          </button>

          <p className="text-[11px] text-muted text-center mt-[2px] mb-0 leading-[1.4]">
            Sync progress, notes, and revision state across devices.
          </p>
        </div>

        {/* Security / Info Footer */}
        <div className="flex items-center justify-center gap-[6px] text-[11px] text-faint text-center mt-1">
          <Shield size={12} className="opacity-70" aria-hidden="true" />
          <span>Secured with Supabase Authentication</span>
        </div>
      </main>
    </div>
  );
};
