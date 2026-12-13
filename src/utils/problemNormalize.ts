/**
 * Lightweight problem title and platform normalization helpers used across
 * core catalog hydration and user progress workflows without pulling in the
 * full dataset importer pipeline.
 */

export function normalizeTitle(value: string): string {
  return value
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

export function normalizePlatform(value: string): string {
  const cleaned = value.trim();
  const normalized = cleaned.toLowerCase().replace(/[^a-z0-9]+/g, "");
  if (!cleaned) return "Unknown";
  if (normalized === "leetcode") return "LeetCode";
  if (normalized === "smartinterviews" || normalized === "hivesmartinterviews") return "Smart Interviews";
  if (normalized === "hackerrank") return "HackerRank";
  if (normalized === "interviewbit") return "InterviewBit";
  if (normalized === "gfg" || normalized === "geeksforgeeks" || normalized === "practicegeeksforgeeks") return "GeeksforGeeks";
  if (normalized === "codeforces") return "Codeforces";
  if (normalized === "codechef") return "CodeChef";
  if (normalized === "atcoder") return "AtCoder";
  if (normalized === "cses") return "CSES";
  if (normalized === "spoj") return "SPOJ";
  if (normalized === "codingninjas" || normalized === "naukri") return "Coding Ninjas";
  if (normalized === "takeuforward" || normalized === "tuf") return "TakeUForward";
  if (normalized === "lintcode") return "LintCode";
  if (normalized === "neetcode") return "NeetCode";
  if (normalized === "unknown") return "Unknown";
  return cleaned;
}
