/** Soft caps to keep large in-browser CSV work from OOMing the tab. */

/** Max rows retained from a join result (beyond this, result is truncated). */
export const MAX_JOIN_RESULT_ROWS = 500_000;

/** Rows above this get a reduced undo history depth. */
export const LARGE_TABLE_ROWS = 25_000;
export const VERY_LARGE_TABLE_ROWS = 100_000;

/** Skip storing undo snapshots entirely above this row count. */
export const SKIP_HISTORY_ROWS = 500_000;

/** File size (bytes) at which we warn before loading into memory. */
export const LARGE_FILE_WARN_BYTES = 25 * 1024 * 1024;

/**
 * Adaptive undo stack depth based on table size.
 * Full row snapshots are expensive; large tables get fewer steps.
 */
export function getMaxHistoryDepth(rowCount = 0) {
    if (rowCount >= VERY_LARGE_TABLE_ROWS) return 3;
    if (rowCount >= LARGE_TABLE_ROWS) return 8;
    return 20;
}

export function shouldSkipHistory(rowCount = 0) {
    return rowCount >= SKIP_HISTORY_ROWS;
}

/**
 * Rough heap estimate for a table of plain objects (very approximate).
 * Used only for user-facing warnings, not exact accounting.
 */
export function estimateTableMemoryBytes(rowCount, columnCount) {
    // ~40 bytes object overhead + ~24 bytes per field key/value ref + ~16 avg string payload
    const perRow = 40 + columnCount * 40;
    return rowCount * perRow;
}

export function formatBytes(bytes) {
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    if (bytes < 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
    return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`;
}
