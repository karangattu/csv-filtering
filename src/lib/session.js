/**
 * Session persistence via IndexedDB. Stores the whole workspace
 * (tables, active table, joins, aliases, filter tree) as a single record
 * so a page refresh restores where the user left off.
 */
import { estimateTableMemoryBytes } from './memory';

const DB_NAME = 'csv-filtering-session';
const STORE_NAME = 'session';
const SESSION_KEY = 'current';

/** Skip persisting above this estimated heap size to avoid slow multi-MB writes. */
export const SESSION_SAVE_MAX_BYTES = 200 * 1024 * 1024;

function openDb() {
    return new Promise((resolve, reject) => {
        if (typeof indexedDB === 'undefined') {
            reject(new Error('IndexedDB is not available'));
            return;
        }
        const request = indexedDB.open(DB_NAME, 1);
        request.onupgradeneeded = () => {
            if (!request.result.objectStoreNames.contains(STORE_NAME)) {
                request.result.createObjectStore(STORE_NAME);
            }
        };
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error || new Error('Failed to open IndexedDB'));
    });
}

async function withStore(mode, fn) {
    const db = await openDb();
    try {
        return await new Promise((resolve, reject) => {
            const tx = db.transaction(STORE_NAME, mode);
            const request = fn(tx.objectStore(STORE_NAME));
            request.onsuccess = () => resolve(request.result);
            request.onerror = () => reject(request.error || new Error('IndexedDB request failed'));
        });
    } finally {
        db.close();
    }
}

export function saveSession(session) {
    return withStore('readwrite', (store) => store.put(session, SESSION_KEY));
}

export function loadSession() {
    return withStore('readonly', (store) => store.get(SESSION_KEY));
}

export function clearSession() {
    return withStore('readwrite', (store) => store.delete(SESSION_KEY));
}

/** Rough heap estimate for all tables combined; used to skip oversized saves. */
export function estimateSessionBytes(tables) {
    return Object.values(tables || {}).reduce((total, table) => {
        const rows = table?.data?.length || 0;
        const cols = rows > 0 ? Object.keys(table.data[0]).length : 0;
        return total + estimateTableMemoryBytes(rows, cols);
    }, 0);
}
