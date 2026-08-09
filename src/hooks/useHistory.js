import { useState, useCallback } from 'react';
import { getMaxHistoryDepth, shouldSkipHistory } from '../lib/memory';

/**
 * Undo/redo stack for table data mutations.
 * Stores full snapshots with adaptive depth based on row count.
 *
 * @param {Object} options
 * @param {(tableName: string, data: Array) => void} options.onRestore - Apply restored data to tables
 * @param {(message: string) => void} [options.onSkip] - Called when history is skipped (table too large)
 * @param {(message: string) => void} [options.onInfo] - Undo/redo toast messages
 */
export function useHistory({ onRestore, onSkip, onInfo } = {}) {
    const [history, setHistory] = useState([]);
    const [historyIndex, setHistoryIndex] = useState(-1);

    const canUndo = historyIndex >= 0;
    const canRedo = historyIndex < history.length - 1;

    const saveToHistory = useCallback(
        (tableName, oldData, newData, operation) => {
            const rowCount = Math.max(oldData?.length || 0, newData?.length || 0);

            if (shouldSkipHistory(rowCount)) {
                onSkip?.(
                    'Undo history skipped for this change (table too large). Export before making more edits if you need a backup.'
                );
                return false;
            }

            const maxDepth = getMaxHistoryDepth(rowCount);
            const historyEntry = {
                tableName,
                oldData,
                newData,
                operation,
                timestamp: Date.now(),
            };

            setHistory((prev) => {
                const next = prev.slice(0, historyIndex + 1);
                next.push(historyEntry);
                if (next.length > maxDepth) {
                    return next.slice(-maxDepth);
                }
                return next;
            });
            setHistoryIndex((prev) => Math.min(prev + 1, maxDepth - 1));
            return true;
        },
        [historyIndex, onSkip]
    );

    const undo = useCallback(() => {
        if (!canUndo) return false;

        const entry = history[historyIndex];
        if (!entry) return false;

        onRestore?.(entry.tableName, entry.oldData);
        setHistoryIndex((prev) => prev - 1);
        onInfo?.('Undo: Reverted changes');
        return true;
    }, [canUndo, history, historyIndex, onRestore, onInfo]);

    const redo = useCallback(() => {
        if (!canRedo) return false;

        const entry = history[historyIndex + 1];
        if (!entry) return false;

        onRestore?.(entry.tableName, entry.newData);
        setHistoryIndex((prev) => prev + 1);
        onInfo?.('Redo: Reapplied changes');
        return true;
    }, [canRedo, history, historyIndex, onRestore, onInfo]);

    const clearHistory = useCallback(() => {
        setHistory([]);
        setHistoryIndex(-1);
    }, []);

    /** Re-points entries at a renamed table so undo/redo keep working after rename. */
    const remapTableName = useCallback((oldName, newName) => {
        setHistory((prev) =>
            prev.map((entry) =>
                entry.tableName === oldName ? { ...entry, tableName: newName } : entry
            )
        );
    }, []);

    return {
        history,
        historyIndex,
        canUndo,
        canRedo,
        saveToHistory,
        undo,
        redo,
        clearHistory,
        remapTableName,
    };
}
