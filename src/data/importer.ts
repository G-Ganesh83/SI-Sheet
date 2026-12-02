import type { DatasetImportCandidate, Problem } from "../types/tracker";

export const DATASET_SCHEMA_VERSION = 1;

const MONTHS = new Map([
  ["jan", "Jan"],
  ["january", "Jan"],
  ["feb", "Feb"],
  ["february", "Feb"],
  ["mar", "Mar"],
  ["march", "Mar"],
  ["apr", "Apr"],
  ["april", "Apr"],
  ["may", "May"],
  ["jun", "Jun"],
  ["june", "Jun"],
  ["jul", "Jul"],
  ["july", "Jul"],
  ["aug", "Aug"],
  ["august", "Aug"],
  ["sep", "Sep"],
  ["sept", "Sep"],
  ["september", "Sep"],
  ["oct", "Oct"],
  ["october", "Oct"],
  ["nov", "Nov"],
  ["november", "Nov"],
  ["dec", "Dec"],
  ["december", "Dec"],
]);

const PLATFORM_BY_HOST: { pattern: RegExp; platform: string }[] = [
  { pattern: /(^|\.)leetcode\.(com|cn)$/i, platform: "LeetCode" },
  { pattern: /(^|\.)hive\.smartinterviews\.in$/i, platform: "Smart Interviews" },
  { pattern: /(^|\.)smartinterviews\.in$/i, platform: "Smart Interviews" },
  { pattern: /(^|\.)hackerrank\.com$/i, platform: "HackerRank" },
  { pattern: /(^|\.)interviewbit\.com$/i, platform: "InterviewBit" },
  { pattern: /(^|\.)geeksforgeeks\.org$/i, platform: "GeeksforGeeks" },
  { pattern: /(^|\.)codeforces\.com$/i, platform: "Codeforces" },
  { pattern: /(^|\.)codechef\.com$/i, platform: "CodeChef" },
  { pattern: /(^|\.)atcoder\.jp$/i, platform: "AtCoder" },
  { pattern: /(^|\.)cses\.fi$/i, platform: "CSES" },
  { pattern: /(^|\.)spoj\.com$/i, platform: "SPOJ" },
  { pattern: /(^|\.)(naukri|codingninjas)\.com$/i, platform: "Coding Ninjas" },
  { pattern: /(^|\.)takeuforward\.org$/i, platform: "TakeUForward" },
  { pattern: /(^|\.)lintcode\.com$/i, platform: "LintCode" },
  { pattern: /(^|\.)neetcode\.io$/i, platform: "NeetCode" },
];

const TOPIC_RULES: { pattern: RegExp; topics: string[] }[] = [
  { pattern: /\b(maximum xor|xor|set bits|bit|single number|missing number|power of two)\b/i, topics: ["Bit Manipulation"] },
  { pattern: /\b(daily temperatures|next greater|histogram|monotonic)\b/i, topics: ["Stack", "Monotonic Stack"] },
  { pattern: /\b(n-queens|queens|backtracking|permutations|combination sum|word search)\b/i, topics: ["Backtracking"] },
  { pattern: /\b(kmp)\b/i, topics: ["Strings", "String Matching", "KMP"] },
  { pattern: /\b(rabin|karp)\b/i, topics: ["Strings", "String Matching", "Rabin-Karp"] },
  { pattern: /\b(subset|subsequence)\b/i, topics: ["Recursion", "Dynamic Programming"] },
  { pattern: /\b(linked list|lru cache|reverse.*list|merge.*lists|cycle)\b/i, topics: ["Linked List", "Data Structures"] },
  { pattern: /\b(trie|rhyming)\b/i, topics: ["Trie", "Strings"] },
  { pattern: /\b(binary search|search in rotated|koko|median of two sorted)\b/i, topics: ["Binary Search"] },
  { pattern: /\b(sliding window|window|longest substring without repeating)\b/i, topics: ["Sliding Window"] },
  { pattern: /\b(prime|sieve)\b/i, topics: ["Number Theory", "Prime / Sieve"] },
  { pattern: /\b(game)\b/i, topics: ["Game Theory"] },
  { pattern: /\b(prefix sum)\b/i, topics: ["Prefix Sum", "Arrays"] },
  { pattern: /\b(binary tree|bst|tree|lca|lowest common ancestor|diameter|level order|serialize)\b/i, topics: ["Trees"] },
  { pattern: /\b(graph|island|islands|course schedule|topological|dijkstra|shortest path|clone graph|pacific atlantic|union find)\b/i, topics: ["Graphs"] },
  { pattern: /\b(heap|priority queue|kth largest|top k|median from data stream)\b/i, topics: ["Heap / Priority Queue"] },
  { pattern: /\b(interval|intervals|meeting rooms|insert interval|merge intervals)\b/i, topics: ["Intervals"] },
  { pattern: /\b(matrix|spiral|rotate image|set matrix zeroes)\b/i, topics: ["Matrix", "Arrays"] },
  { pattern: /\b(two sum|3sum|container with most water|trapping rain)\b/i, topics: ["Two Pointers", "Arrays"] },
  { pattern: /\b(climbing stairs|house robber|coin change|knapsack|edit distance|word break|longest increasing|unique paths|jump game)\b/i, topics: ["Dynamic Programming"] },
  { pattern: /\b(array|subarray|product of array|kadane|max subarray|stock)\b/i, topics: ["Arrays"] },
  { pattern: /\b(string|substring|palindrome|anagram|decode ways)\b/i, topics: ["Strings"] },
  { pattern: /\b(stack|parentheses|rpn|min stack)\b/i, topics: ["Stack"] },
  { pattern: /\b(queue|deque)\b/i, topics: ["Queue / Deque"] },
  { pattern: /\b(greedy)\b/i, topics: ["Greedy"] },
  { pattern: /\b(hash|group anagrams|longest consecutive)\b/i, topics: ["Hashing"] },
  { pattern: /\b(dp|dynamic programming)\b/i, topics: ["Dynamic Programming"] },
];

export function slugify(value: string): string {
  return value
    .trim()
    .toLowerCase()
    .replace(/&/g, " and ")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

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

export function detectPlatform(url: string): string {
  try {
    const host = new URL(url).hostname.replace(/^www\./i, "");
    return PLATFORM_BY_HOST.find((entry) => entry.pattern.test(host))?.platform ?? "Unknown";
  } catch {
    return "Unknown";
  }
}

export function normalizeUrl(value: string): string {
  const parsed = new URL(value.trim());
  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
    throw new Error("Please enter a valid HTTP/HTTPS URL.");
  }

  parsed.hash = "";
  const removablePrefixes = ["utm_", "itm_", "fbclid", "gclid", "yclid"];
  for (const key of Array.from(parsed.searchParams.keys())) {
    if (removablePrefixes.some((prefix) => key.toLowerCase().startsWith(prefix))) {
      parsed.searchParams.delete(key);
    }
  }

  const host = parsed.hostname.toLowerCase().replace(/^www\./, "");
  if ((host === "leetcode.com" || host === "leetcode.cn") && parsed.pathname.startsWith("/problems/")) {
    const [, , slug] = parsed.pathname.split("/");
    if (slug) {
      parsed.hostname = host;
      parsed.pathname = `/problems/${slug}/`;
      parsed.search = "";
    }
  } else if (host === "hive.smartinterviews.in" || host === "smartinterviews.in" || host.endsWith(".smartinterviews.in")) {
    parsed.hostname = host;
    parsed.search = "";
    const contestProblemMatch = parsed.pathname.match(/^(\/contests\/[^/]+\/problems\/[^/]+)/i);
    const directProblemMatch = parsed.pathname.match(/^(\/problems\/[^/]+)/i);
    if (contestProblemMatch) {
      parsed.pathname = contestProblemMatch[1];
    } else if (directProblemMatch) {
      parsed.pathname = directProblemMatch[1];
    } else {
      parsed.pathname = parsed.pathname.replace(/\/+$/, "") || "/";
    }
  } else {
    parsed.hostname = parsed.hostname.toLowerCase();
  }

  return parsed.toString();
}

export function canonicalUrlKey(value: string): string {
  try {
    const parsed = new URL(normalizeUrl(value));
    const host = parsed.hostname.toLowerCase().replace(/^www\./, "");
    if ((host === "leetcode.com" || host === "leetcode.cn") && parsed.pathname.startsWith("/problems/")) {
      const [, , slug] = parsed.pathname.split("/");
      if (slug) {
        return `${host}/problems/${slug.toLowerCase()}`;
      }
    }
    if (host === "hive.smartinterviews.in" || host === "smartinterviews.in" || host.endsWith(".smartinterviews.in")) {
      const cleanPath = parsed.pathname.replace(/\/+$/, "").toLowerCase();
      return `${host}${cleanPath}`;
    }
    const cleanPath = parsed.pathname.replace(/\/+$/, "");
    const search = parsed.search ? parsed.search.toLowerCase() : "";
    return `${host}${cleanPath.toLowerCase()}${search}`;
  } catch {
    return value.trim().toLowerCase();
  }
}

export function titleFromUrl(value: string): string {
  try {
    const parsed = new URL(value);
    const parts = parsed.pathname.split("/").filter(Boolean);
    const problemIndex = parts.findIndex((part) => part.toLowerCase() === "problems" || part.toLowerCase() === "challenges");
    let slug = problemIndex >= 0 ? parts[problemIndex + 1] : parts[parts.length - 1];
    if (!slug) return "";
    // Strip trailing numeric problem suffixes common in GeeksforGeeks URLs if preceded by hyphen
    if (parsed.hostname.includes("geeksforgeeks.org") && /-\d+$/.test(slug)) {
      slug = slug.replace(/-\d+$/, "");
    }
    return slug
      .replace(/[-_]+/g, " ")
      .replace(/\b\w/g, (char) => char.toUpperCase())
      .replace(/\bXor\b/g, "XOR")
      .replace(/\bKmp\b/g, "KMP")
      .replace(/\bLru\b/g, "LRU")
      .replace(/\bBst\b/g, "BST")
      .replace(/\bDfs\b/g, "DFS")
      .replace(/\bBfs\b/g, "BFS")
      .replace(/\bDp\b/g, "DP");
  } catch {
    return "";
  }
}

export function normalizeLabDate(value: string): string {
  const trimmed = value.trim().replace(/\s+/g, " ");
  if (!trimmed) return "";

  const isoMatch = trimmed.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (isoMatch) {
    const monthNames = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
    const monthIdx = parseInt(isoMatch[2], 10) - 1;
    if (monthIdx >= 0 && monthIdx <= 11) {
      return `${isoMatch[3]} ${monthNames[monthIdx]} ${isoMatch[1]}`;
    }
    return "";
  }

  const match = trimmed.match(/^(\d{1,2})\s+([A-Za-z]+)\s+(\d{4})$/);
  if (!match) return "";
  const day = match[1].padStart(2, "0");
  const month = MONTHS.get(match[2].toLowerCase());
  const year = match[3];
  return month ? `${day} ${month} ${year}` : "";
}

export function normalizeTopics(rawTopics: string[], knownTopics: string[]): string[] {
  const known = new Map(knownTopics.map((topic) => [topic.toLowerCase(), topic]));
  const normalized: string[] = [];

  for (const raw of rawTopics) {
    const cleaned = raw.trim().replace(/\s+/g, " ");
    if (!cleaned) continue;
    const resolved = known.get(cleaned.toLowerCase()) ?? cleaned;
    if (!normalized.some((topic) => topic.toLowerCase() === resolved.toLowerCase())) {
      normalized.push(resolved);
    }
  }

  return normalized;
}

export function classifyTopics(source: string, knownTopics: string[]): string[] {
  const matches: string[] = [];
  for (const rule of TOPIC_RULES) {
    if (rule.pattern.test(source)) {
      matches.push(...rule.topics);
    }
  }
  return normalizeTopics(matches, knownTopics);
}

export function extractUrls(value: string): string[] {
  return Array.from(new Set((value.match(/https?:\/\/[^\s,]+/gi) ?? []).map((url) => url.trim())));
}

export function extractUrlLines(value: string): { url: string; rawLine: string }[] {
  const lines = value.split(/\r?\n/).map((line) => line.trim()).filter(Boolean);
  const results: { url: string; rawLine: string }[] = [];

  for (const line of lines) {
    const matches = line.match(/https?:\/\/[^\s,)]+/gi);
    if (matches && matches.length > 0) {
      for (const m of matches) {
        results.push({ url: m.trim(), rawLine: line });
      }
    } else {
      results.push({ url: "", rawLine: line });
    }
  }

  return results;
}

export function parseProblemText(value: string): Partial<Problem> {
  const lines = value.split(/\r?\n/).map((line) => line.trim()).filter(Boolean);
  const urls = extractUrls(value);
  const labelled = (label: string) => {
    const line = lines.find((entry) => entry.toLowerCase().startsWith(`${label.toLowerCase()}:`));
    return line?.split(":").slice(1).join(":").trim() ?? "";
  };

  return {
    title: labelled("title") || lines.find((line) => !line.startsWith("http")) || "",
    url: labelled("url") || urls[0] || "",
    platform: labelled("platform") || "",
    topics: (labelled("topics") || labelled("topic"))
      .split(/[,;]/)
      .map((topic) => topic.trim())
      .filter(Boolean),
    labDates: [labelled("lab date") || labelled("lab")].filter(Boolean),
  };
}

function splitDelimitedRow(line: string, delimiter: string): string[] {
  if (delimiter !== ",") {
    return line.split(delimiter).map((cell) => cell.trim());
  }
  const cells: string[] = [];
  let current = "";
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === "," && !inQuotes) {
      cells.push(current.trim());
      current = "";
    } else {
      current += ch;
    }
  }
  cells.push(current.trim());
  return cells;
}

function splitTopicsField(value: string): string[] {
  return value
    .split(/[;|,]/)
    .map((topic) => topic.trim())
    .filter(Boolean);
}

function parseJsonProblems(trimmed: string): Partial<Problem>[] | null {
  try {
    const parsed = JSON.parse(trimmed) as unknown;
    const items = Array.isArray(parsed)
      ? parsed
      : parsed && typeof parsed === "object" && Array.isArray((parsed as { problems?: unknown[] }).problems)
      ? (parsed as { problems: unknown[] }).problems
      : parsed && typeof parsed === "object" && Array.isArray((parsed as { candidates?: unknown[] }).candidates)
      ? (parsed as { candidates: unknown[] }).candidates
      : parsed && typeof parsed === "object"
      ? [parsed]
      : null;

    if (!items) return null;

    return items
      .filter((item): item is Record<string, unknown> => Boolean(item && typeof item === "object"))
      .map((item) => {
        const rawTopics = item.topics ?? item.topic ?? item.tags;
        const topics = Array.isArray(rawTopics)
          ? rawTopics.filter((t): t is string => typeof t === "string").map((t) => t.trim()).filter(Boolean)
          : typeof rawTopics === "string"
          ? splitTopicsField(rawTopics)
          : [];

        const rawLabDates = item.labDates ?? item.lab_dates;
        const singleLab = item.labDate ?? item.lab_date ?? item.lab;
        const labDates = Array.isArray(rawLabDates)
          ? rawLabDates.filter((d): d is string => typeof d === "string").map((d) => d.trim()).filter(Boolean)
          : typeof singleLab === "string" && singleLab.trim()
          ? [singleLab.trim()]
          : [];

        return {
          title: typeof item.title === "string" ? item.title : typeof item.name === "string" ? item.name : "",
          url: typeof item.url === "string" ? item.url : typeof item.link === "string" ? item.link : "",
          platform: typeof item.platform === "string" ? item.platform : "",
          topics,
          labDates,
        };
      });
  } catch {
    return null;
  }
}

/**
 * Parse pasted bulk problem text in any common format:
 *  - JSON array / object
 *  - Multi-block labelled text (Title: / URL: / Platform: / Topics: / Lab Date:)
 *  - CSV / TSV / pipe-delimited rows (with or without header row)
 *  - Markdown links, numbered lists, or one-URL-per-line
 */
export function parseBulkProblemText(value: string): Partial<Problem>[] {
  const trimmed = value.trim();
  if (!trimmed) return [];

  // 1. JSON array or object
  if (trimmed.startsWith("[") || trimmed.startsWith("{")) {
    const jsonItems = parseJsonProblems(trimmed);
    if (jsonItems && jsonItems.length > 0) {
      return jsonItems;
    }
  }

  // 2. Labelled blocks (e.g. "Title: ...\nURL: ...\nTopics: ...")
  const hasLabelledKey = /^(title|url|platform|topics?|lab\s*date|lab)\s*:/im.test(trimmed);
  if (hasLabelledKey) {
    // Split on "---" or blank lines, or on repeated "Title:" / "URL:" lines
    const rawLines = value.split(/\r?\n/);
    const blocks: string[][] = [];
    let currentBlock: string[] = [];

    for (const rawLine of rawLines) {
      const line = rawLine.trim();
      if (!line || /^-{3,}$/.test(line)) {
        if (currentBlock.length > 0) {
          blocks.push(currentBlock);
          currentBlock = [];
        }
        continue;
      }

      const startsTitle = /^title\s*:/i.test(line);
      const startsUrl = /^url\s*:/i.test(line);
      const hasTitleAlready = currentBlock.some((l) => /^title\s*:/i.test(l));
      const hasUrlAlready = currentBlock.some((l) => /^url\s*:/i.test(l));

      if ((startsTitle && (hasTitleAlready || hasUrlAlready)) || (startsUrl && hasUrlAlready)) {
        blocks.push(currentBlock);
        currentBlock = [];
      }

      currentBlock.push(line);
    }

    if (currentBlock.length > 0) {
      blocks.push(currentBlock);
    }

    if (blocks.length > 0) {
      return blocks.map((blockLines) => parseProblemText(blockLines.join("\n")));
    }
  }

  // 3. Line-oriented bulk formats (TSV, CSV, Pipe-separated, Markdown links, URL lists)
  const lines = value
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line.length > 0 && !/^\|?[\s:-]+\|[\s|:-]*$/.test(line));

  if (lines.length === 0) return [];

  // Detect table delimiter across lines
  const tabCount = lines.filter((l) => l.includes("\t")).length;
  const pipeCount = lines.filter((l) => l.includes("|")).length;
  const commaCount = lines.filter((l) => l.includes(",")).length;

  const delimiter =
    tabCount >= Math.max(1, Math.floor(lines.length * 0.5))
      ? "\t"
      : pipeCount >= Math.max(1, Math.floor(lines.length * 0.5))
      ? "|"
      : commaCount >= Math.max(1, Math.floor(lines.length * 0.5)) &&
        lines.some((l) => splitDelimitedRow(l, ",").length >= 2)
      ? ","
      : null;

  if (delimiter) {
    const rows = lines.map((line) => {
      const cells = splitDelimitedRow(line, delimiter);
      // Trim outer empty cells produced by leading/trailing markdown pipes: | a | b |
      if (delimiter === "|") {
        if (cells.length > 0 && cells[0] === "") cells.shift();
        if (cells.length > 0 && cells[cells.length - 1] === "") cells.pop();
      }
      return cells;
    });

    const firstRowLower = rows[0].map((c) => c.toLowerCase());
    const hasHeader =
      firstRowLower.some((c) => /^(title|name|problem|problem title)$/.test(c)) &&
      firstRowLower.some((c) => /^(url|link|problem url)$/.test(c));

    let titleIdx = -1;
    let urlIdx = -1;
    let platformIdx = -1;
    let topicsIdx = -1;
    let labIdx = -1;
    let startRow = 0;

    if (hasHeader) {
      startRow = 1;
      firstRowLower.forEach((col, idx) => {
        if (titleIdx === -1 && /^(title|name|problem|problem title)$/.test(col)) titleIdx = idx;
        else if (urlIdx === -1 && /^(url|link|problem url)$/.test(col)) urlIdx = idx;
        else if (platformIdx === -1 && /^(platform|source|site)$/.test(col)) platformIdx = idx;
        else if (topicsIdx === -1 && /^(topics?|tags?|category)$/.test(col)) topicsIdx = idx;
        else if (labIdx === -1 && /^(lab|lab\s*date|labdates?)$/.test(col)) labIdx = idx;
      });
    }

    const parsedRows: Partial<Problem>[] = [];
    for (let i = startRow; i < rows.length; i++) {
      const cells = rows[i];
      if (cells.every((c) => c === "")) continue;

      if (hasHeader) {
        const rawUrlCell = urlIdx >= 0 ? cells[urlIdx] ?? "" : "";
        const mdMatch = rawUrlCell.match(/^\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)$/i);
        const url = mdMatch ? mdMatch[2] : (rawUrlCell.match(/https?:\/\/[^\s,)]+/i)?.[0] ?? rawUrlCell);
        const titleCell = titleIdx >= 0 ? cells[titleIdx] ?? "" : mdMatch?.[1] ?? "";
        const platform = platformIdx >= 0 ? cells[platformIdx] ?? "" : "";
        const topics = topicsIdx >= 0 && cells[topicsIdx] ? splitTopicsField(cells[topicsIdx]) : [];
        const labCell = labIdx >= 0 ? cells[labIdx] ?? "" : "";

        parsedRows.push({
          title: titleCell,
          url,
          platform,
          topics,
          labDates: labCell ? [labCell] : [],
        });
      } else {
        const detectedUrlIdx = cells.findIndex((c) => /https?:\/\/[^\s]+/i.test(c));
        const rawUrlCell = detectedUrlIdx >= 0 ? cells[detectedUrlIdx] : "";
        const mdMatch = rawUrlCell.match(/^\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)$/i);
        const url = mdMatch ? mdMatch[2] : (rawUrlCell.match(/https?:\/\/[^\s,)]+/i)?.[0] ?? "");
        const otherCells = cells.filter((_, idx) => idx !== detectedUrlIdx);

        let title = mdMatch?.[1] ?? "";
        let platform = "";
        let topics: string[] = [];
        const labDates: string[] = [];

        for (const cell of otherCells) {
          if (!cell) continue;
          if (normalizeLabDate(cell)) {
            labDates.push(cell);
          } else if (!platform && normalizePlatform(cell) !== "Unknown" && ["LeetCode", "Smart Interviews", "HackerRank", "InterviewBit", "GeeksforGeeks", "Codeforces", "CodeChef", "AtCoder", "CSES", "SPOJ", "Coding Ninjas", "TakeUForward", "LintCode", "NeetCode"].includes(normalizePlatform(cell))) {
            platform = cell;
          } else if (!title) {
            title = cell.replace(/^\d+[.)]\s*/, "");
          } else {
            topics = [...topics, ...splitTopicsField(cell)];
          }
        }

        parsedRows.push({
          title,
          url,
          platform,
          topics,
          labDates,
        });
      }
    }

    return parsedRows;
  }

  // 4. Plain lines (one problem per line: markdown link, "Title - URL", numbered URL, or raw text)
  return lines.map((line) => {
    const mdMatch = line.match(/\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/i);
    if (mdMatch) {
      const remainder = line
        .replace(mdMatch[0], "")
        .replace(/^[\s\-–—*•\d.)]+/, "")
        .replace(/^[\s\-–—:|]+/, "")
        .trim();
      return {
        title: mdMatch[1].trim(),
        url: mdMatch[2].trim(),
        topics: remainder ? splitTopicsField(remainder.replace(/^[([](.*)[)\]]$/, "$1")) : [],
      };
    }

    const urlMatch = line.match(/https?:\/\/[^\s,)]+/i);
    if (urlMatch) {
      const url = urlMatch[0].trim();
      const beforeUrl = line.slice(0, urlMatch.index).trim();
      const cleanedTitle = beforeUrl
        .replace(/^\d+[.)]\s*/, "")
        .replace(/^[-*•]\s*/, "")
        .replace(/[\s\-–—:|]+$/, "")
        .trim();

      return {
        title: cleanedTitle,
        url,
      };
    }

    // No URL on this line -> return as invalid candidate so it appears in preview & summary
    return {
      title: line.replace(/^\d+[.)]\s*/, "").trim(),
      url: "",
    };
  });
}

function createId(title: string, platform: string, existingIds: Set<string>): string {
  const base = slugify(title) || "imported-problem";
  const platformSlug = platform && platform !== "Unknown" ? slugify(platform) : "";
  const candidates = [base, platformSlug ? `${base}-${platformSlug}` : ""].filter(Boolean);
  for (const candidate of candidates) {
    if (!existingIds.has(candidate)) {
      existingIds.add(candidate);
      return candidate;
    }
  }
  let i = 2;
  while (existingIds.has(`${base}-${i}`)) i++;
  const finalId = `${base}-${i}`;
  existingIds.add(finalId);
  return finalId;
}

function titleSimilarity(a: string, b: string): number {
  const left = new Set(normalizeTitle(a).split(/\s+/).filter(Boolean));
  const right = new Set(normalizeTitle(b).split(/\s+/).filter(Boolean));
  if (left.size === 0 || right.size === 0) return 0;
  const intersection = Array.from(left).filter((token) => right.has(token)).length;
  return intersection / Math.max(left.size, right.size);
}

export interface BuildCandidateOptions {
  forceNew?: boolean;
  existingIds?: Set<string>;
}

export function buildImportCandidate(
  input: Partial<Problem>,
  labDateInput: string,
  existingProblems: Problem[],
  knownTopics: string[],
  options?: BuildCandidateOptions
): DatasetImportCandidate {
  const messages: string[] = [];
  const existingIds = options?.existingIds ?? new Set(existingProblems.map((problem) => problem.id));

  const rawLabInput = (input.labDates?.[0] ?? labDateInput ?? "").trim();
  const normalizedLab = rawLabInput ? normalizeLabDate(rawLabInput) : "";
  const hasInvalidLab = rawLabInput !== "" && !normalizedLab;

  const rawUrl = input.url?.trim() ?? "";
  let url = rawUrl;
  let urlValid = false;

  try {
    url = normalizeUrl(rawUrl);
    urlValid = true;
  } catch {
    messages.push("Please enter a valid HTTP/HTTPS URL.");
  }

  const title = (input.title?.trim() || (urlValid ? titleFromUrl(url) : "")).replace(/\s+/g, " ");
  const platform = normalizePlatform(input.platform || (urlValid ? detectPlatform(url) : ""));
  const topics = normalizeTopics(input.topics ?? [], knownTopics);
  const classifiedTopics = topics.length > 0 ? topics : classifyTopics(`${title} ${url}`, knownTopics);
  const finalTopics = classifiedTopics.length > 0 ? classifiedTopics : ["Imported"];
  const canonical = urlValid ? canonicalUrlKey(url) : "";

  if (!title) messages.push("Problem title could not be determined. Please enter it manually.");
  if (hasInvalidLab) messages.push("Invalid lab date format. Use DD Mon YYYY (e.g. 21 Sep 2026) or leave empty.");
  if (platform === "Unknown") messages.push("Platform needs review.");

  const byUrl = canonical
    ? existingProblems.find((problem) => canonicalUrlKey(problem.url) === canonical)
    : undefined;
  const byPlatformTitle =
    platform !== "Unknown" && title
      ? existingProblems.find(
          (problem) =>
            normalizePlatform(problem.platform) === platform &&
            normalizeTitle(problem.title) === normalizeTitle(title)
        )
      : undefined;
  const existing = byUrl ?? byPlatformTitle;

  const possible =
    !existing && !options?.forceNew && title
      ? existingProblems.find((problem) => {
          // Two distinct canonical URLs on the same platform are distinct problems
          // (e.g. "Best Time to Buy and Sell Stock" vs "... II", or "... Game-1" vs "... Game-2")
          if (
            canonical &&
            platform !== "Unknown" &&
            normalizePlatform(problem.platform) === platform &&
            canonicalUrlKey(problem.url) !== canonical
          ) {
            return false;
          }
          return titleSimilarity(problem.title, title) >= 0.75;
        })
      : undefined;

  const alreadyHasLab = Boolean(normalizedLab && existing?.labDates.includes(normalizedLab));

  let action: DatasetImportCandidate["action"] = "new";
  if (!urlValid || !title || hasInvalidLab || platform === "Unknown") {
    action = "invalid";
  } else if (existing) {
    if (normalizedLab) {
      if (alreadyHasLab) {
        action = "already-exists";
        messages.push("This problem is already assigned to this lab date.");
      } else {
        action = "add-lab-date";
        messages.push("Existing problem found. Import will add the lab date only.");
      }
    } else {
      action = "already-exists";
      messages.push("Already exists in catalog (no lab selected — will be skipped as duplicate).");
    }
  } else if (possible) {
    action = "possible-duplicate";
    messages.push(`Possible duplicate: ${possible.title} (${possible.platform}). Review before importing as new.`);
  } else if (classifiedTopics.length === 0) {
    messages.push("No specific topic matched; defaulted to Imported (editable).");
  }

  const id =
    action === "invalid" || !existing
      ? createId(title || rawUrl, platform, existingIds)
      : existing.id;

  return {
    id,
    title,
    url,
    platform,
    topics: finalTopics,
    labDates: normalizedLab ? [normalizedLab] : hasInvalidLab ? [rawLabInput] : [],
    selected: action === "new" || action === "add-lab-date",
    action,
    confidence:
      messages.length === 0
        ? "high"
        : action === "possible-duplicate"
        ? "low"
        : action === "new" && classifiedTopics.length === 0
        ? "medium"
        : "needs-review",
    existingProblemId: existing?.id,
    existingProblemUrl: existing?.url,
    forceNew: options?.forceNew,
    messages,
  };
}

/**
 * Evaluate a list of inputs as an ordered batch, catching intra-batch duplicates
 * and preserving unique preview row IDs.
 */
export function buildImportCandidates(
  inputs: Partial<Problem>[],
  sharedLabDateInput: string,
  existingProblems: Problem[],
  knownTopics: string[]
): DatasetImportCandidate[] {
  const catalogSoFar: Problem[] = existingProblems.map((p) => ({
    ...p,
    labDates: [...p.labDates],
  }));
  const usedIds = new Set(existingProblems.map((p) => p.id));
  const rowKeys = new Set<string>();
  const results: DatasetImportCandidate[] = [];

  for (let i = 0; i < inputs.length; i++) {
    const candidate = buildImportCandidate(inputs[i], sharedLabDateInput, catalogSoFar, knownTopics, {
      existingIds: usedIds,
    });

    // Ensure every preview row has a unique React key even when action reuses existing.id
    let uniqueRowId = candidate.id;
    if (rowKeys.has(uniqueRowId)) {
      let suffix = 2;
      while (rowKeys.has(`${candidate.id}#${suffix}`)) suffix++;
      uniqueRowId = `${candidate.id}#${suffix}`;
    }
    rowKeys.add(uniqueRowId);

    const rowCandidate: DatasetImportCandidate = {
      ...candidate,
      id: uniqueRowId,
    };
    results.push(rowCandidate);

    // Register actionable rows in catalogSoFar so subsequent rows in the same batch detect duplicates
    if (rowCandidate.action === "new") {
      catalogSoFar.push({
        id: rowCandidate.id,
        title: rowCandidate.title,
        url: rowCandidate.url,
        platform: rowCandidate.platform,
        topics: rowCandidate.topics,
        labDates: [...rowCandidate.labDates],
      });
    } else if (rowCandidate.action === "add-lab-date" && rowCandidate.existingProblemId) {
      const target = catalogSoFar.find((p) => p.id === rowCandidate.existingProblemId);
      if (target) {
        for (const d of rowCandidate.labDates) {
          if (!target.labDates.includes(d)) {
            target.labDates.push(d);
          }
        }
      }
    }
  }

  return results;
}

/**
 * Re-evaluate an edited/toggled batch of candidates so intra-batch duplicate status
 * and selection remain consistent after user edits.
 */
export function recomputeImportCandidates(
  candidates: DatasetImportCandidate[],
  existingProblems: Problem[],
  knownTopics: string[]
): DatasetImportCandidate[] {
  const catalogSoFar: Problem[] = existingProblems.map((p) => ({
    ...p,
    labDates: [...p.labDates],
  }));
  const usedIds = new Set(existingProblems.map((p) => p.id));
  const rowKeys = new Set<string>();
  const results: DatasetImportCandidate[] = [];

  for (const prev of candidates) {
    const rebuilt = buildImportCandidate(
      {
        title: prev.title,
        url: prev.url,
        platform: prev.platform,
        topics: prev.topics,
        labDates: prev.labDates,
      },
      "",
      catalogSoFar,
      knownTopics,
      {
        forceNew: prev.forceNew,
        existingIds: usedIds,
      }
    );

    let uniqueRowId = prev.id;
    if (!uniqueRowId || rowKeys.has(uniqueRowId)) {
      uniqueRowId = rebuilt.id;
      if (rowKeys.has(uniqueRowId)) {
        let suffix = 2;
        while (rowKeys.has(`${rebuilt.id}#${suffix}`)) suffix++;
        uniqueRowId = `${rebuilt.id}#${suffix}`;
      }
    }
    rowKeys.add(uniqueRowId);

    const isSelectable = rebuilt.action === "new" || rebuilt.action === "add-lab-date";
    const nextSelected = isSelectable
      ? prev.action === rebuilt.action
        ? prev.selected
        : true
      : false;

    const nextCandidate: DatasetImportCandidate = {
      ...rebuilt,
      id: uniqueRowId,
      selected: nextSelected,
    };
    results.push(nextCandidate);

    if (nextCandidate.selected && nextCandidate.action === "new") {
      catalogSoFar.push({
        id: nextCandidate.id,
        title: nextCandidate.title,
        url: nextCandidate.url,
        platform: nextCandidate.platform,
        topics: nextCandidate.topics,
        labDates: [...nextCandidate.labDates],
      });
    } else if (nextCandidate.selected && nextCandidate.action === "add-lab-date" && nextCandidate.existingProblemId) {
      const target = catalogSoFar.find((p) => p.id === nextCandidate.existingProblemId);
      if (target) {
        for (const d of nextCandidate.labDates) {
          if (!target.labDates.includes(d)) {
            target.labDates.push(d);
          }
        }
      }
    }
  }

  return results;
}

export function countLabAssignments(problems: Problem[]): number {
  return problems.reduce((total, problem) => total + problem.labDates.length, 0);
}
