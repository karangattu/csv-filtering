import { describe, it, expect } from 'vitest';
import { estimateSessionBytes, SESSION_SAVE_MAX_BYTES } from '../../src/lib/session.js';
import { estimateTableMemoryBytes } from '../../src/lib/memory.js';

describe('estimateSessionBytes', () => {
    it('returns 0 for empty input', () => {
        expect(estimateSessionBytes({})).toBe(0);
        expect(estimateSessionBytes(undefined)).toBe(0);
        expect(estimateSessionBytes(null)).toBe(0);
    });

    it('sums estimates across tables', () => {
        const tables = {
            a: { data: [{ x: '1', y: '2' }, { x: '3', y: '4' }] },
            b: { data: [{ id: '1' }] },
        };

        const expected =
            estimateTableMemoryBytes(2, 2) + estimateTableMemoryBytes(1, 1);
        expect(estimateSessionBytes(tables)).toBe(expected);
    });

    it('ignores tables with missing or empty data', () => {
        const tables = {
            empty: { data: [] },
            broken: {},
            fine: { data: [{ a: '1' }] },
        };

        expect(estimateSessionBytes(tables)).toBe(estimateTableMemoryBytes(1, 1));
    });

    it('stays below the save cap for small sessions', () => {
        const tables = { small: { data: [{ a: '1' }] } };
        expect(estimateSessionBytes(tables)).toBeLessThan(SESSION_SAVE_MAX_BYTES);
    });
});
