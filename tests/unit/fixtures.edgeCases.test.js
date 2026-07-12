import { describe, it, expect } from 'vitest';
import Papa from 'papaparse';
import {
    applyFilter,
    performJoin,
    normalizeColumnName,
    parseFlexibleDateParts,
    detectColumnTypes,
} from '../../src/lib/utils.js';
import { getMaxHistoryDepth, shouldSkipHistory, formatBytes } from '../../src/lib/memory.js';

/**
 * Property / fixture-style tests: malformed inputs, cardinality, empty trees, memory helpers.
 */

describe('CSV fixtures via PapaParse + normalizeColumnName', () => {
    it('handles BOM and quoted headers', () => {
        const csv = '\uFEFF"Name","Age"\n"Alice",30\n';
        const parsed = Papa.parse(csv, {
            header: true,
            skipEmptyLines: 'greedy',
            transformHeader: normalizeColumnName,
        });
        expect(parsed.data[0]).toMatchObject({ Name: 'Alice', Age: '30' });
        expect(Object.keys(parsed.data[0])).toEqual(['Name', 'Age']);
    });

    it('handles embedded quotes and commas', () => {
        const csv = 'name,note\n"Ada","said ""hello"", then left"\n';
        const parsed = Papa.parse(csv, {
            header: true,
            skipEmptyLines: 'greedy',
            transformHeader: normalizeColumnName,
        });
        expect(parsed.data[0].note).toContain('hello');
    });

    it('handles empty file body', () => {
        const parsed = Papa.parse('col1,col2\n', {
            header: true,
            skipEmptyLines: 'greedy',
        });
        expect(parsed.data.length === 0 || parsed.data.every((r) => !r.col1 && !r.col2)).toBe(true);
    });

    it('handles mismatched field counts without throwing', () => {
        const csv = 'a,b,c\n1,2\n3,4,5,6\n';
        const parsed = Papa.parse(csv, { header: true, skipEmptyLines: 'greedy' });
        expect(parsed.data.length).toBeGreaterThan(0);
        // Papa reports FieldMismatch errors but still returns rows
        expect(Array.isArray(parsed.errors)).toBe(true);
    });
});

describe('timezone-independent date keys', () => {
    it('same calendar day with different times matches is on', () => {
        const rows = [
            { d: '2025-03-10' },
            { d: '2025-03-10 00:00:00' },
            { d: '2025-03-10 23:59:59' },
            { d: '3/10/2025 11:00:00 PM' },
        ];
        const cond = { type: 'condition', field: 'd', operator: 'is on', value: '2025-03-10' };
        for (const row of rows) {
            expect(applyFilter(row, cond)).toBe(true);
        }
    });

    it('parseFlexibleDateParts is stable for ISO vs slash formats on same day', () => {
        const a = parseFlexibleDateParts('2025-07-04');
        const b = parseFlexibleDateParts('7/4/2025');
        expect(a.year).toBe(b.year);
        expect(a.month).toBe(b.month);
        expect(a.day).toBe(b.day);
    });
});

describe('join cardinality properties', () => {
    it('inner join size equals sum of match multiplicities', () => {
        const left = [
            { k: 'a' },
            { k: 'a' },
            { k: 'b' },
        ];
        const right = [
            { k: 'a' },
            { k: 'a' },
            { k: 'a' },
            { k: 'c' },
        ];
        // a: 2 * 3 = 6, b: 0
        const result = performJoin(
            {
                L: { data: left, types: { k: 'string' } },
                R: { data: right, types: { k: 'string' } },
            },
            [
                {
                    leftTable: 'L',
                    leftColumn: 'k',
                    rightTable: 'R',
                    rightColumn: 'k',
                    joinType: 'inner',
                },
            ]
        );
        expect(result.data).toHaveLength(6);
    });

    it('empty left or right yields empty inner join', () => {
        const result = performJoin(
            {
                L: { data: [], types: {} },
                R: { data: [{ k: '1' }], types: { k: 'string' } },
            },
            [
                {
                    leftTable: 'L',
                    leftColumn: 'k',
                    rightTable: 'R',
                    rightColumn: 'k',
                    joinType: 'inner',
                },
            ]
        );
        expect(result.data).toHaveLength(0);
    });
});

describe('empty filter trees', () => {
    it('empty AND/OR groups pass all rows', () => {
        const data = [{ x: 1 }, { x: 2 }, { x: 3 }];
        const emptyAnd = { type: 'group', logic: 'AND', children: [] };
        const emptyOr = { type: 'group', logic: 'OR', children: [] };
        expect(data.filter((r) => applyFilter(r, emptyAnd))).toHaveLength(3);
        expect(data.filter((r) => applyFilter(r, emptyOr))).toHaveLength(3);
    });
});

describe('memory helpers', () => {
    it('adapts history depth by size', () => {
        expect(getMaxHistoryDepth(100)).toBe(20);
        expect(getMaxHistoryDepth(25_000)).toBe(8);
        expect(getMaxHistoryDepth(100_000)).toBe(3);
        expect(shouldSkipHistory(500_000)).toBe(true);
        expect(shouldSkipHistory(1000)).toBe(false);
    });

    it('formats bytes', () => {
        expect(formatBytes(500)).toBe('500 B');
        expect(formatBytes(2048)).toContain('KB');
        expect(formatBytes(2 * 1024 * 1024)).toContain('MB');
    });
});

describe('type detection on sparse columns', () => {
    it('defaults empty-leading samples carefully', () => {
        const data = [
            { n: '', s: '' },
            { n: '12', s: 'hi' },
            { n: '13', s: 'there' },
        ];
        const types = detectColumnTypes(data);
        expect(types.n).toBe('number');
        expect(types.s).toBe('string');
    });
});
