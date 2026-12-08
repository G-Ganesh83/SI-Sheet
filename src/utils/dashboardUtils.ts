import type { Problem, TopicStat, UserProblemState } from "../types/tracker";

const FOUNDATIONAL_PRIORITY: readonly { slug: string; title: string }[] = [
  { slug: "sum-of-array-elements", title: "sum of array elements" },
  { slug: "binary-representation", title: "binary representation" },
  { slug: "power-of-2", title: "power of 2" },
  { slug: "count-set-bits", title: "count set bits" },
  { slug: "finding-missing-number", title: "finding missing number" },
  { slug: "check-isprime", title: "check isprime" },
  { slug: "trailing-zeros", title: "trailing zeros" },
  { slug: "triple-trouble", title: "triple trouble" },
];

function matchesFoundationalSpec(
  problem: Problem,
  spec: { slug: string; title: string }
): boolean {
  const normalizedTitle = problem.title.trim().toLowerCase();
  if (normalizedTitle === spec.title) return true;
  const normalizedUrl = problem.url.trim().toLowerCase().replace(/\/+$/, "");
  return normalizedUrl.endsWith(`/${spec.slug}`);
}

export function selectDashboardPracticeProblems(options: {
  isAuthenticated: boolean;
  problems: readonly Problem[];
  inProgressProblems: readonly Problem[];
  recentWorkedProblems: readonly Problem[];
  getProgress: (problemId: string) => UserProblemState;
  limit?: number;
}): Problem[] {
  const {
    isAuthenticated,
    problems,
    inProgressProblems,
    recentWorkedProblems,
    getProgress,
    limit = 4,
  } = options;

  const picked: Problem[] = [];
  const seenIds = new Set<string>();

  const pushUnique = (problem: Problem) => {
    if (picked.length >= limit || seenIds.has(problem.id)) return;
    seenIds.add(problem.id);
    picked.push(problem);
  };

  if (isAuthenticated) {
    // 1. Currently in-progress problems first
    for (const p of inProgressProblems) {
      pushUnique(p);
    }

    // 2. Unsolved recently worked items (skip completed so practice focuses on remaining work)
    for (const p of recentWorkedProblems) {
      if (getProgress(p.id).status !== "completed") {
        pushUnique(p);
      }
    }

    // 3. Foundational unstarted problems before falling back to general unstarted catalog order
    for (const spec of FOUNDATIONAL_PRIORITY) {
      if (picked.length >= limit) break;
      const match = problems.find(
        (p) => matchesFoundationalSpec(p, spec) && getProgress(p.id).status === "not-started"
      );
      if (match) pushUnique(match);
    }

    // 4. Remaining not-started problems in catalog order
    for (const p of problems) {
      if (picked.length >= limit) break;
      if (getProgress(p.id).status === "not-started") {
        pushUnique(p);
      }
    }

    return picked;
  }

  // Logged-out visitors receive curated foundational problems first
  for (const spec of FOUNDATIONAL_PRIORITY) {
    if (picked.length >= limit) break;
    const match = problems.find((p) => matchesFoundationalSpec(p, spec));
    if (match) pushUnique(match);
  }

  for (const p of problems) {
    if (picked.length >= limit) break;
    pushUnique(p);
  }

  return picked;
}

export function selectDashboardTopics(
  topicStats: readonly TopicStat[],
  isAuthenticated: boolean,
  limit = 8
): TopicStat[] {
  const sorted = [...topicStats].sort((a, b) => {
    if (isAuthenticated) {
      // Prioritize active/partially solved topics first for authenticated learners
      const aActive = a.inProgress > 0 || (a.completed > 0 && a.completed < a.total) ? 1 : 0;
      const bActive = b.inProgress > 0 || (b.completed > 0 && b.completed < b.total) ? 1 : 0;
      if (aActive !== bActive) return bActive - aActive;
    }
    if (b.total !== a.total) return b.total - a.total;
    return a.topic.localeCompare(b.topic);
  });

  return sorted.slice(0, limit);
}
