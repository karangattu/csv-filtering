import { useEffect, useRef, useCallback } from 'react';

/**
 * Lazy module worker for heavy filter/join work.
 * Falls back to null if Worker is unavailable (SSR / restricted environments).
 */
export function useDataWorker() {
    const workerRef = useRef(null);
    const pendingRef = useRef(new Map());
    const seqRef = useRef(0);

    useEffect(() => {
        if (typeof Worker === 'undefined') return undefined;

        let worker;
        try {
            worker = new Worker(new URL('../workers/dataWorker.js', import.meta.url), {
                type: 'module',
            });
        } catch (e) {
            console.warn('[useDataWorker] Failed to start worker:', e);
            return undefined;
        }

        workerRef.current = worker;

        worker.onmessage = (event) => {
            const { id, ok, result, error } = event.data || {};
            const pending = pendingRef.current.get(id);
            if (!pending) return;
            pendingRef.current.delete(id);
            if (ok) pending.resolve(result);
            else pending.reject(new Error(error || 'Worker task failed'));
        };

        worker.onerror = (event) => {
            console.error('[useDataWorker]', event.message);
            // Reject all in-flight tasks so callers can fall back
            for (const [, pending] of pendingRef.current) {
                pending.reject(new Error(event.message || 'Worker error'));
            }
            pendingRef.current.clear();
        };

        return () => {
            worker.terminate();
            workerRef.current = null;
            for (const [, pending] of pendingRef.current) {
                pending.reject(new Error('Worker terminated'));
            }
            pendingRef.current.clear();
        };
    }, []);

    const run = useCallback((type, payload) => {
        const worker = workerRef.current;
        if (!worker) {
            return Promise.reject(new Error('Worker not available'));
        }

        const id = ++seqRef.current;
        return new Promise((resolve, reject) => {
            pendingRef.current.set(id, { resolve, reject });
            try {
                worker.postMessage({ id, type, payload });
            } catch (e) {
                pendingRef.current.delete(id);
                reject(e);
            }
        });
    }, []);

    return { run, isReady: () => Boolean(workerRef.current) };
}

/** Row count at which filter runs off the main thread. */
export const WORKER_FILTER_THRESHOLD = 25_000;

/**
 * Combined input rows across joined tables at which the join runs off the main
 * thread. Lower than the filter threshold because joins also build a hash index
 * and can materialize up to MAX_JOIN_RESULT_ROWS rows.
 */
export const WORKER_JOIN_THRESHOLD = 10_000;
