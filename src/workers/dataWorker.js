/**
 * Off-main-thread filter/join for large datasets.
 * Vite bundles this as a module worker: `new Worker(new URL('./dataWorker.js', import.meta.url), { type: 'module' })`
 *
 * Note: postMessage still structured-clones the payload. Callers should only use this
 * when the main-thread freeze cost outweighs the clone cost (medium-large tables).
 */
import { applyFilter, performJoin, detectSmartColumnTypes } from '../lib/utils.js';

self.onmessage = (event) => {
    const { id, type, payload } = event.data || {};

    try {
        if (type === 'filter') {
            const { data, filterTree, isCaseSensitive } = payload;
            const result = (data || []).filter((row) =>
                applyFilter(row, filterTree, isCaseSensitive)
            );
            self.postMessage({ id, ok: true, type, result });
            return;
        }

        if (type === 'join') {
            const { tables, joins, tableAliases } = payload;
            const result = performJoin(tables, joins, tableAliases);
            // Smart-type detection is O(rows x cols); keep it off the main thread too
            const smartTypes = detectSmartColumnTypes(result.data);
            self.postMessage({ id, ok: true, type, result: { ...result, smartTypes } });
            return;
        }

        self.postMessage({ id, ok: false, error: `Unknown worker task: ${type}` });
    } catch (err) {
        self.postMessage({
            id,
            ok: false,
            error: err?.message || String(err),
        });
    }
};
