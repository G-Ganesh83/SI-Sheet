import type { UserProblemState } from "../types/tracker";

export type ProgressField = "status" | "revision" | "notes";

export interface FieldSeqState {
  status: number;
  revision: number;
  notes: number;
}

export const defaultUserProgress: UserProblemState = {
  status: "not-started",
  revision: false,
  notes: "",
};

/**
 * Merges a single field update onto the current progress state for a problem,
 * keeping unaffected fields intact during rapid concurrent edits.
 */
export function applyProgressFieldUpdate<K extends ProgressField>(
  current: UserProblemState | undefined,
  field: K,
  value: UserProblemState[K],
  updatedAt: string
): UserProblemState {
  const base = current ?? defaultUserProgress;
  return {
    ...base,
    [field]: value,
    updatedAt,
  };
}

/**
 * Reconciles an async Supabase response for a specific field mutation without
 * overwriting newer optimistic edits on other fields or newer edits to the same field.
 */
export function reconcileFieldMutationResult<K extends ProgressField>(options: {
  current: UserProblemState | undefined;
  field: K;
  previousValue: UserProblemState[K];
  serverData: UserProblemState | null;
  hadError: boolean;
  isLatestForField: boolean;
}): UserProblemState | null {
  const { current, field, previousValue, serverData, hadError, isLatestForField } = options;
  if (!isLatestForField) {
    // A newer mutation for this exact field has already superseded this response.
    return null;
  }

  const base = current ?? defaultUserProgress;
  if (hadError) {
    return {
      ...base,
      [field]: previousValue,
    };
  }

  if (serverData) {
    return {
      ...base,
      [field]: serverData[field],
      updatedAt: serverData.updatedAt ?? base.updatedAt,
    };
  }

  return null;
}

/**
 * Serializes async persistence operations per key (problemId) so concurrent
 * mutations on the same problem cannot arrive at Supabase out of order and
 * clobber newer field values on the server.
 */
export function createKeyedWriteQueue(): {
  enqueue: <T = void>(key: string, task: () => Promise<T>) => Promise<T>;
  clear: () => void;
} {
  const queues = new Map<string, Promise<void>>();
  return {
    enqueue<T = void>(key: string, task: () => Promise<T>): Promise<T> {
      const prev = queues.get(key) ?? Promise.resolve();
      const run = prev.catch(() => undefined).then(task);
      const tracked = run
        .then(
          () => undefined,
          () => undefined
        )
        .finally(() => {
          if (queues.get(key) === tracked) {
            queues.delete(key);
          }
        });
      queues.set(key, tracked);
      return run;
    },
    clear() {
      queues.clear();
    },
  };
}
