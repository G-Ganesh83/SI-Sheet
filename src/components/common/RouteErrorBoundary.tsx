import React from "react";
import { AlertTriangle, RefreshCw, RotateCcw } from "lucide-react";
import { Button, EmptyState } from "../ui";
import {
  bumpChunkRetryEpoch,
  isChunkLoadError,
  trySafeChunkReload,
} from "../../utils/chunkRecovery";

export interface RouteErrorBoundaryProps {
  children: React.ReactNode;
  resetKey?: string | null;
  compact?: boolean;
  onDismiss?: () => void;
  onReload?: () => void;
}

interface RouteErrorBoundaryState {
  error: unknown;
  reloadBlocked: boolean;
}

/**
 * Error boundary around lazy-loaded routes and overlays.
 * Handles offline / stale-deploy chunk failures cleanly without crashing the
 * persistent application shell or discarding unsaved in-memory state.
 */
class RouteErrorBoundaryInner extends React.Component<
  Omit<RouteErrorBoundaryProps, "resetKey">,
  RouteErrorBoundaryState
> {
  state: RouteErrorBoundaryState = {
    error: null,
    reloadBlocked: false,
  };

  static getDerivedStateFromError(error: unknown): Partial<RouteErrorBoundaryState> {
    return { error, reloadBlocked: false };
  }

  componentWillUnmount(): void {
    if (this.state.error) {
      bumpChunkRetryEpoch();
    }
  }

  handleRetry = (): void => {
    bumpChunkRetryEpoch();
    this.setState({ error: null, reloadBlocked: false });
  };

  handleReload = (): void => {
    if (this.props.onReload) {
      this.props.onReload();
      return;
    }
    const reloaded = trySafeChunkReload();
    if (!reloaded) {
      this.setState({ reloadBlocked: true });
    }
  };

  render(): React.ReactNode {
    const { error, reloadBlocked } = this.state;
    if (!error) {
      return this.props.children;
    }

    const chunkFailure = isChunkLoadError(error);
    const title = chunkFailure ? "Unable to load this section" : "Something went wrong";
    const description = reloadBlocked
      ? "A reload was already attempted recently. Check your connection and try again."
      : chunkFailure
        ? "This view failed to download. Check your network connection or reload if the app was recently updated."
        : "An unexpected error occurred while rendering this section.";

    if (this.props.compact) {
      return (
        <div
          role="alert"
          className="fixed bottom-4 right-4 z-[900] max-w-[340px] rounded-md border border-border-subtle bg-card p-3 shadow-md flex flex-col gap-2"
        >
          <div className="flex items-center gap-2 text-sm font-semibold text-primary">
            <AlertTriangle size={15} className="text-status-in-progress shrink-0" />
            <span>{title}</span>
          </div>
          <p className="m-0 text-xs text-muted leading-[1.45]">{description}</p>
          <div className="flex items-center gap-2">
            <Button variant="secondary" size="sm" onClick={this.handleRetry}>
              <RotateCcw size={12} />
              <span>Try again</span>
            </Button>
            {chunkFailure && (
              <Button variant="primary" size="sm" onClick={this.handleReload}>
                <RefreshCw size={12} />
                <span>Reload</span>
              </Button>
            )}
            {this.props.onDismiss && (
              <Button variant="secondary" size="sm" onClick={this.props.onDismiss}>
                Dismiss
              </Button>
            )}
          </div>
        </div>
      );
    }

    return (
      <div className="view-container" role="alert">
        <EmptyState
          variant="card"
          icon={<AlertTriangle size={18} />}
          iconVariant="box"
          title={title}
          description={description}
          action={
            <div className="flex items-center gap-2 mt-2">
              <Button variant={chunkFailure ? "secondary" : "primary"} onClick={this.handleRetry}>
                <RotateCcw size={13} />
                <span>Try again</span>
              </Button>
              <Button variant={chunkFailure ? "primary" : "secondary"} onClick={this.handleReload}>
                <RefreshCw size={13} />
                <span>Reload page</span>
              </Button>
            </div>
          }
        />
      </div>
    );
  }
}

export const RouteErrorBoundary: React.FC<RouteErrorBoundaryProps> = ({ resetKey, ...rest }) => (
  <RouteErrorBoundaryInner key={resetKey ?? "default"} {...rest} />
);
