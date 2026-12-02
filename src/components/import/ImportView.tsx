import React, { useMemo, useState } from "react";
import { AlertTriangle, Download, Search, Upload, X } from "lucide-react";
import { useTracker } from "../../context/useTracker";
import { useAuth } from "../../context/useAuth";
import type { DatasetImportCandidate, Problem } from "../../types/tracker";
import { adminImportToCatalog } from "../../services/adminImportService";
import {
  buildImportCandidates,
  extractUrlLines,
  normalizeLabDate,
  parseBulkProblemText,
  recomputeImportCandidates,
  titleFromUrl,
} from "../../data/importer";

type ImportMode = "url" | "paste" | "manual";

interface ImportSummaryState {
  totalProcessed: number;
  newAdded: number;
  skippedDuplicates: number;
  labAssociationsCreated: number;
  invalidOrFailed: number;
  invalidDetails: string[];
  failedTransaction?: boolean;
}

const emptyManual = {
  title: "",
  url: "",
  platform: "",
  topics: "",
  labDate: "",
};

function actionLabel(action: DatasetImportCandidate["action"]): string {
  switch (action) {
    case "new":
      return "NEW";
    case "add-lab-date":
      return "ADD LAB DATE";
    case "already-exists":
      return "ALREADY EXISTS";
    case "possible-duplicate":
      return "POSSIBLE DUPLICATE";
    case "invalid":
    default:
      return "INVALID";
  }
}

async function fetchPageTitle(url: string): Promise<string> {
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 1500);
  try {
    const response = await fetch(url, { signal: controller.signal });
    if (!response.ok) return "";
    const text = await response.text();
    return text.match(/<title[^>]*>(.*?)<\/title>/i)?.[1]?.replace(/\s+/g, " ").trim() ?? "";
  } catch {
    return "";
  } finally {
    clearTimeout(timeoutId);
  }
}

async function mapWithConcurrency<T, R>(
  items: T[],
  limit: number,
  worker: (item: T, index: number) => Promise<R>
): Promise<R[]> {
  const results = new Array<R>(items.length);
  let nextIndex = 0;

  const runWorker = async () => {
    while (nextIndex < items.length) {
      const idx = nextIndex++;
      results[idx] = await worker(items[idx], idx);
    }
  };

  const workers = Array.from({ length: Math.min(limit, items.length) }, () => runWorker());
  await Promise.all(workers);
  return results;
}

export const ImportView: React.FC = () => {
  const { user, profile, isLoading: isAuthLoading } = useAuth();
  const isAdmin = profile?.role === "admin";
  const {
    problems,
    allTopics,
    importHistory,
    refreshImportedProblems,
    recordImportHistory,
    exportDataset,
  } = useTracker();

  const [mode, setMode] = useState<ImportMode>("url");
  const [urlInput, setUrlInput] = useState("");
  const [sharedLabDate, setSharedLabDate] = useState("");
  const [pasteText, setPasteText] = useState("");
  const [manual, setManual] = useState(emptyManual);
  const [candidates, setCandidates] = useState<DatasetImportCandidate[]>([]);
  const [isExtracting, setIsExtracting] = useState(false);
  const [isImporting, setIsImporting] = useState(false);
  const [message, setMessage] = useState("");
  const [summary, setSummary] = useState<ImportSummaryState | null>(null);
  const [existingSearch, setExistingSearch] = useState("");

  const selectedImportable = useMemo(
    () =>
      candidates.filter(
        (candidate) =>
          candidate.selected &&
          (candidate.action === "new" || candidate.action === "add-lab-date")
      ),
    [candidates]
  );

  const previewCounts = useMemo(() => {
    let newCount = 0;
    let addLabCount = 0;
    let duplicateCount = 0;
    let possibleDupCount = 0;
    let invalidCount = 0;

    for (const c of candidates) {
      if (c.action === "new") newCount++;
      else if (c.action === "add-lab-date") addLabCount++;
      else if (c.action === "already-exists") duplicateCount++;
      else if (c.action === "possible-duplicate") possibleDupCount++;
      else invalidCount++;
    }

    return {
      total: candidates.length,
      newCount,
      addLabCount,
      duplicateCount,
      possibleDupCount,
      invalidCount,
    };
  }, [candidates]);

  const existingMatches = useMemo(() => {
    const query = existingSearch.trim().toLowerCase();
    if (!query) return [];
    return problems
      .filter(
        (problem) =>
          problem.title.toLowerCase().includes(query) ||
          problem.url.toLowerCase().includes(query) ||
          problem.topics.some((topic) => topic.toLowerCase().includes(query))
      )
      .slice(0, 5);
  }, [existingSearch, problems]);

  const updateCandidate = (id: string, updates: Partial<DatasetImportCandidate>) => {
    setCandidates((prev) =>
      recomputeImportCandidates(
        prev.map((candidate) => (candidate.id === id ? { ...candidate, ...updates } : candidate)),
        problems,
        allTopics
      )
    );
  };

  const approveAllPossibleDuplicates = () => {
    setCandidates((prev) =>
      recomputeImportCandidates(
        prev.map((candidate) =>
          candidate.action === "possible-duplicate"
            ? { ...candidate, forceNew: true, selected: true }
            : candidate
        ),
        problems,
        allTopics
      )
    );
  };

  const validateOptionalSharedLabDate = (): { ok: boolean; normalized: string } => {
    const trimmed = sharedLabDate.trim();
    if (!trimmed) return { ok: true, normalized: "" };
    const normalized = normalizeLabDate(trimmed);
    if (!normalized) {
      setMessage("Invalid lab date format. Use DD Mon YYYY (e.g. 21 Sep 2026), or leave empty.");
      return { ok: false, normalized: "" };
    }
    return { ok: true, normalized };
  };

  const extractFromUrls = async () => {
    setMessage("");
    setSummary(null);

    const urlLines = extractUrlLines(urlInput);
    if (urlLines.length === 0) {
      setMessage("Please enter at least one URL.");
      return;
    }

    const labCheck = validateOptionalSharedLabDate();
    if (!labCheck.ok) return;

    setIsExtracting(true);
    try {
      const isBulk = urlLines.length > 15;
      const inputs: Partial<Problem>[] = await mapWithConcurrency(urlLines, 8, async (entry) => {
        if (!entry.url) {
          return {
            title: entry.rawLine,
            url: "",
            labDates: labCheck.normalized ? [labCheck.normalized] : [],
          };
        }

        const derivedTitle = titleFromUrl(entry.url);
        const shouldFetchTitle = !isBulk || !derivedTitle;
        const pageTitle = shouldFetchTitle ? await fetchPageTitle(entry.url) : "";

        return {
          title: pageTitle || derivedTitle,
          url: entry.url,
          labDates: labCheck.normalized ? [labCheck.normalized] : [],
        };
      });

      const built = buildImportCandidates(inputs, labCheck.normalized, problems, allTopics);
      setCandidates(built);
    } finally {
      setIsExtracting(false);
    }
  };

  const extractFromPaste = () => {
    setMessage("");
    setSummary(null);
    if (!pasteText.trim()) {
      setMessage("Please paste problem text, URLs, CSV/TSV, or JSON first.");
      return;
    }

    const labCheck = validateOptionalSharedLabDate();
    if (!labCheck.ok) return;

    const parsedItems = parseBulkProblemText(pasteText);
    if (parsedItems.length === 0) {
      setMessage("No problem entries could be parsed from the pasted text.");
      return;
    }

    const built = buildImportCandidates(parsedItems, labCheck.normalized, problems, allTopics);
    setCandidates(built);
  };

  const addManualCandidate = () => {
    setMessage("");
    setSummary(null);
    const trimmedLab = manual.labDate.trim();
    if (trimmedLab && !normalizeLabDate(trimmedLab)) {
      setMessage("Invalid lab date format. Use DD Mon YYYY (e.g. 21 Sep 2026), or leave empty.");
      return;
    }

    const built = buildImportCandidates(
      [
        {
          title: manual.title,
          url: manual.url,
          platform: manual.platform,
          topics: manual.topics.split(",").map((topic) => topic.trim()).filter(Boolean),
          labDates: trimmedLab ? [trimmedLab] : [],
        },
      ],
      "",
      problems,
      allTopics
    );
    setCandidates(built);
  };

  const confirmImport = async () => {
    setMessage("");
    setSummary(null);

    if (candidates.length === 0) {
      setMessage("Extract or preview at least one row before confirming.");
      return;
    }

    const hasOnlyUnreviewedPossibleDups =
      selectedImportable.length === 0 &&
      previewCounts.duplicateCount === 0 &&
      previewCounts.invalidCount === 0 &&
      previewCounts.possibleDupCount > 0;

    if (hasOnlyUnreviewedPossibleDups) {
      setMessage("Review possible duplicates (click 'Import as New' or 'Approve Possible Duplicates') before confirming.");
      return;
    }

    const preSkippedDuplicates = candidates.filter(
      (c) =>
        c.action === "already-exists" ||
        (c.action === "possible-duplicate" && !c.selected) ||
        (!c.selected && (c.action === "new" || c.action === "add-lab-date"))
    ).length;

    const invalidRows = candidates.filter((c) => c.action === "invalid");
    const invalidDetails = invalidRows.map((row, idx) => {
      const label = row.title || row.url || `Row #${idx + 1}`;
      const reason = row.messages[0] || "Invalid row";
      return `${label}: ${reason}`;
    });

    setIsImporting(true);
    try {
      let addedCount = 0;
      let updatedCount = 0;
      let dbSkippedCount = 0;
      let labAssociationsCreated = 0;

      if (selectedImportable.length > 0) {
        const response = await adminImportToCatalog(candidates);
        if (!response.ok) {
          const failureMsg = response.error || "Import failed. No changes were made to the shared catalog.";
          setMessage(response.details ? `${failureMsg} (${response.details})` : failureMsg);
          setSummary({
            totalProcessed: candidates.length,
            newAdded: 0,
            skippedDuplicates: preSkippedDuplicates,
            labAssociationsCreated: 0,
            invalidOrFailed: invalidRows.length + selectedImportable.length,
            invalidDetails,
            failedTransaction: true,
          });
          return;
        }

        addedCount = response.added ?? 0;
        updatedCount = response.updated ?? 0;
        dbSkippedCount = response.skipped ?? 0;
        labAssociationsCreated = response.labAssociationsCreated ?? 0;

        // Refresh catalog and merge in TrackerContext
        await refreshImportedProblems();
      }

      const totalSkipped = preSkippedDuplicates + dbSkippedCount;
      const summaryData: ImportSummaryState = {
        totalProcessed: candidates.length,
        newAdded: addedCount,
        skippedDuplicates: totalSkipped,
        labAssociationsCreated,
        invalidOrFailed: invalidRows.length,
        invalidDetails,
      };

      recordImportHistory({
        processed: summaryData.totalProcessed,
        added: summaryData.newAdded,
        updated: updatedCount,
        skipped: summaryData.skippedDuplicates,
        labAssociationsCreated: summaryData.labAssociationsCreated,
        invalid: summaryData.invalidOrFailed,
      });

      setSummary(summaryData);
      setCandidates([]);
    } catch (err: unknown) {
      const errMsg = err instanceof Error ? err.message : String(err);
      setMessage(
        errMsg.includes("Import failed")
          ? errMsg
          : `Import failed. No changes were made to the shared catalog. (${errMsg})`
      );
      setSummary({
        totalProcessed: candidates.length,
        newAdded: 0,
        skippedDuplicates: preSkippedDuplicates,
        labAssociationsCreated: 0,
        invalidOrFailed: invalidRows.length + selectedImportable.length,
        invalidDetails,
        failedTransaction: true,
      });
    } finally {
      setIsImporting(false);
    }
  };

  if (isAuthLoading) {
    return (
      <div className="view-container" aria-busy="true" aria-label="Loading import view">
        <div className="skeleton-card" style={{ height: 180 }} />
      </div>
    );
  }

  if (!user || !isAdmin) {
    return (
      <div className="view-container">
        <div className="admin-page-container">
          <div className="empty-state" style={{ marginTop: 60 }}>
            <div className="empty-state-icon">
              <AlertTriangle size={32} />
            </div>
            <h2 className="empty-state-title">Access Denied</h2>
            <p className="empty-state-desc">
              You do not have administrative privileges to access this area.
            </p>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="view-container">
      <div className="view-header">
        <div className="view-title-row">
          <h1 className="view-title">Import Problems</h1>
          <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
            <button type="button" className="btn-secondary" onClick={exportDataset}>
              <Download size={13} />
              <span>Export Dataset</span>
            </button>
          </div>
        </div>
        <p className="view-subtitle">
          Admin tool: Import single or bulk problems into the shared catalog. Lab Task / Lab Date is optional — leave it empty to add directly to the main catalog without creating lab entries.
        </p>
      </div>

      <section className="import-panel">
        <div className="import-tabs" aria-label="Import method">
          {(["url", "paste", "manual"] as ImportMode[]).map((item) => (
            <button
              key={item}
              type="button"
              className={`import-tab ${mode === item ? "active" : ""}`}
              onClick={() => setMode(item)}
            >
              {item === "url" ? "URL" : item === "paste" ? "Paste Text" : "Manual"}
            </button>
          ))}
        </div>

        {mode === "url" && (
          <div className="import-form-grid">
            <label className="import-field import-field-wide">
              <span>Problem URLs (one or more)</span>
              <textarea
                className="import-textarea"
                value={urlInput}
                onChange={(e) => setUrlInput(e.target.value)}
                placeholder={"https://leetcode.com/problems/two-sum/\nhttps://leetcode.com/problems/daily-temperatures/"}
                aria-label="Problem URLs"
              />
            </label>
            <label className="import-field">
              <span>Lab Task / Lab Date (Optional)</span>
              <input
                className="import-input"
                value={sharedLabDate}
                onChange={(e) => setSharedLabDate(e.target.value)}
                placeholder="21 Sep 2026 (optional)"
                aria-label="Lab date (optional)"
              />
            </label>
            <div className="import-actions">
              <button type="button" className="btn-primary" onClick={extractFromUrls} disabled={isExtracting}>
                <Upload size={13} />
                <span>{isExtracting ? "Extracting..." : "Extract Problems"}</span>
              </button>
            </div>
          </div>
        )}

        {mode === "paste" && (
          <div className="import-form-grid">
            <label className="import-field import-field-wide">
              <span>Problem Text (Single or Bulk)</span>
              <textarea
                className="import-textarea"
                value={pasteText}
                onChange={(e) => setPasteText(e.target.value)}
                placeholder={"Paste 1 or 100+ problems:\n• URLs or Title - URL lines\n• CSV / TSV / Title | URL | Platform | Topics\n• JSON array or Title:/URL:/Topics: blocks"}
                aria-label="Pasted problem text"
              />
            </label>
            <label className="import-field">
              <span>Lab Task / Lab Date (Optional)</span>
              <input
                className="import-input"
                value={sharedLabDate}
                onChange={(e) => setSharedLabDate(e.target.value)}
                placeholder="21 Sep 2026 (optional)"
                aria-label="Lab date for pasted problems (optional)"
              />
            </label>
            <div className="import-actions">
              <button type="button" className="btn-primary" onClick={extractFromPaste}>
                <Upload size={13} />
                <span>Parse Text</span>
              </button>
            </div>
          </div>
        )}

        {mode === "manual" && (
          <div className="import-form-grid">
            <label className="import-field">
              <span>Title</span>
              <input className="import-input" value={manual.title} onChange={(e) => setManual((prev) => ({ ...prev, title: e.target.value }))} />
            </label>
            <label className="import-field">
              <span>URL</span>
              <input className="import-input" value={manual.url} onChange={(e) => setManual((prev) => ({ ...prev, url: e.target.value }))} />
            </label>
            <label className="import-field">
              <span>Platform</span>
              <input className="import-input" value={manual.platform} onChange={(e) => setManual((prev) => ({ ...prev, platform: e.target.value }))} />
            </label>
            <label className="import-field">
              <span>Topics</span>
              <input className="import-input" value={manual.topics} onChange={(e) => setManual((prev) => ({ ...prev, topics: e.target.value }))} placeholder="Bit Manipulation, Trie" />
            </label>
            <label className="import-field">
              <span>Lab Task / Lab Date (Optional)</span>
              <input className="import-input" value={manual.labDate} onChange={(e) => setManual((prev) => ({ ...prev, labDate: e.target.value }))} placeholder="21 Sep 2026 (optional)" />
            </label>
            <div className="import-actions">
              <button type="button" className="btn-primary" onClick={addManualCandidate}>
                <Upload size={13} />
                <span>Preview Entry</span>
              </button>
            </div>
          </div>
        )}

        {message && <div className="import-alert">{message}</div>}

        {summary && (
          <div className={summary.failedTransaction ? "import-alert" : "import-success"}>
            <div className="import-summary-header">
              <strong>
                {summary.failedTransaction
                  ? "Import failed — transaction rolled back"
                  : "Import completed"}
              </strong>
            </div>
            <div className="import-summary-grid">
              <div className="import-summary-stat">
                <span className="import-summary-label">Total rows processed</span>
                <span className="import-summary-value">{summary.totalProcessed}</span>
              </div>
              <div className="import-summary-stat">
                <span className="import-summary-label">New problems added</span>
                <span className="import-summary-value">{summary.newAdded}</span>
              </div>
              <div className="import-summary-stat">
                <span className="import-summary-label">Existing problems skipped (duplicates)</span>
                <span className="import-summary-value">{summary.skippedDuplicates}</span>
              </div>
              <div className="import-summary-stat">
                <span className="import-summary-label">Lab associations created</span>
                <span className="import-summary-value">{summary.labAssociationsCreated}</span>
              </div>
              <div className="import-summary-stat">
                <span className="import-summary-label">Invalid rows / failed imports</span>
                <span className="import-summary-value">{summary.invalidOrFailed}</span>
              </div>
            </div>
            {summary.invalidDetails.length > 0 && (
              <ul className="import-messages" style={{ marginTop: 8 }}>
                {summary.invalidDetails.slice(0, 10).map((detail, index) => (
                  <li key={`${index}-${detail}`}>{detail}</li>
                ))}
                {summary.invalidDetails.length > 10 && (
                  <li>...and {summary.invalidDetails.length - 10} more invalid rows.</li>
                )}
              </ul>
            )}
          </div>
        )}
      </section>

      {candidates.length > 0 && (
        <section className="import-panel">
          <div className="section-title-row">
            <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
              <h2 className="section-title">Import Preview ({previewCounts.total})</h2>
              <span className="import-preview-counts">
                {previewCounts.newCount} new · {previewCounts.addLabCount} add lab · {previewCounts.duplicateCount} duplicates · {previewCounts.invalidCount} invalid
                {previewCounts.possibleDupCount > 0 ? ` · ${previewCounts.possibleDupCount} review` : ""}
              </span>
            </div>
            <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
              {previewCounts.possibleDupCount > 0 && (
                <button type="button" className="section-action" onClick={approveAllPossibleDuplicates}>
                  Approve Possible Duplicates ({previewCounts.possibleDupCount})
                </button>
              )}
              <button type="button" className="section-action" onClick={() => setCandidates([])}>
                <X size={11} />
                <span>Clear</span>
              </button>
            </div>
          </div>

          <div className="import-preview-list">
            {candidates.map((candidate) => (
              <div key={candidate.id} className="import-preview-row">
                <label className="revision-toggle">
                  <input
                    type="checkbox"
                    checked={candidate.selected}
                    disabled={candidate.action === "invalid" || candidate.action === "already-exists"}
                    onChange={(e) => updateCandidate(candidate.id, { selected: e.target.checked })}
                    aria-label={`Select ${candidate.title || "candidate"} for import`}
                  />
                  <span>Select</span>
                </label>
                <label className="import-field">
                  <span>Title</span>
                  <input className="import-input" value={candidate.title} onChange={(e) => updateCandidate(candidate.id, { title: e.target.value })} />
                </label>
                <label className="import-field">
                  <span>Platform</span>
                  <input className="import-input" value={candidate.platform} onChange={(e) => updateCandidate(candidate.id, { platform: e.target.value })} />
                </label>
                <label className="import-field">
                  <span>Topics</span>
                  <input className="import-input" value={candidate.topics.join(", ")} onChange={(e) => updateCandidate(candidate.id, { topics: e.target.value.split(",").map((topic) => topic.trim()).filter(Boolean) })} />
                </label>
                <label className="import-field">
                  <span>Lab Date (Optional)</span>
                  <input
                    className="import-input"
                    value={candidate.labDates[0] ?? ""}
                    placeholder="Optional"
                    onChange={(e) => {
                      const val = e.target.value;
                      updateCandidate(candidate.id, { labDates: val ? [val] : [] });
                    }}
                  />
                </label>
                <label className="import-field import-field-wide">
                  <span>URL</span>
                  <input className="import-input" value={candidate.url} onChange={(e) => updateCandidate(candidate.id, { url: e.target.value })} />
                </label>
                <div className="import-row-meta">
                  <span className={`import-action-pill ${candidate.action}`}>{actionLabel(candidate.action)}</span>
                  <span>{candidate.confidence}</span>
                  {candidate.action === "possible-duplicate" && (
                    <button
                      type="button"
                      className="section-action"
                      onClick={() => updateCandidate(candidate.id, { forceNew: true, selected: true })}
                    >
                      Import as New
                    </button>
                  )}
                </div>
                {candidate.messages.length > 0 && (
                  <ul className="import-messages">
                    {candidate.messages.map((item) => (
                      <li key={item}>{item}</li>
                    ))}
                  </ul>
                )}
              </div>
            ))}
          </div>

          <div className="import-confirm-row">
            <label className="search-input-wrapper import-existing-search">
              <Search size={15} className="search-icon" />
              <input
                className="search-input"
                value={existingSearch}
                onChange={(e) => setExistingSearch(e.target.value)}
                placeholder="Search existing problems while reviewing..."
                aria-label="Search existing problems"
              />
            </label>
            <button
              type="button"
              className="btn-primary"
              onClick={() => void confirmImport()}
              disabled={isImporting || candidates.length === 0}
            >
              {isImporting
                ? "Importing to Catalog..."
                : selectedImportable.length > 0
                ? `Confirm Import (${selectedImportable.length})`
                : "Confirm Import (Summary Only)"}
            </button>
          </div>

          {existingMatches.length > 0 && (
            <div className="compact-list">
              {existingMatches.map((problem) => (
                <div key={problem.id} className="compact-item">
                  <div className="compact-item-left">
                    <span className="compact-item-title">{problem.title}</span>
                  </div>
                  <span className="compact-item-tag">
                    {problem.labDates.length > 0
                      ? `${problem.platform} · ${problem.labDates.join(", ")}`
                      : `${problem.platform} · Catalog only`}
                  </span>
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      <section className="import-panel">
        <div className="section-title-row">
          <h2 className="section-title">Recent Imports</h2>
        </div>
        {importHistory.length > 0 ? (
          <div className="compact-list">
            {importHistory.map((entry) => (
              <div key={entry.id} className="compact-item">
                <span className="compact-item-title">{new Date(entry.timestamp).toLocaleString()}</span>
                <span className="compact-item-tag">
                  {entry.processed} processed · {entry.added} added · {entry.skipped} skipped · {entry.labAssociationsCreated ?? entry.updated} lab links
                  {typeof entry.invalid === "number" && entry.invalid > 0 ? ` · ${entry.invalid} invalid` : ""}
                </span>
              </div>
            ))}
          </div>
        ) : (
          <p className="empty-state-desc">No imports yet.</p>
        )}
      </section>
    </div>
  );
};
