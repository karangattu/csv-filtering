import { describe, it, expect } from 'vitest';
import {
    detectType,
    detectColumnTypes,
    parseFlexibleDateParts,
    normalizeColumnName,
} from '../../src/lib/utils.js';

describe('normalizeColumnName', () => {
    it('strips BOM, quotes, and whitespace', () => {
        expect(normalizeColumnName('\uFEFF" Name "')).toBe('Name');
        expect(normalizeColumnName("  'Age'  ")).toBe('Age');
        expect(normalizeColumnName(null)).toBe('');
    });
});

describe('detectType', () => {
    it('detects number, date, string', () => {
        expect(detectType('42')).toBe('number');
        expect(detectType('2025-01-14')).toBe('date');
        expect(detectType('1/14/2025')).toBe('date');
        expect(detectType('hello')).toBe('string');
        expect(detectType('')).toBe('string');
    });
});

describe('detectColumnTypes', () => {
    it('returns empty object for empty data', () => {
        expect(detectColumnTypes([])).toEqual({});
        expect(detectColumnTypes(null)).toEqual({});
    });

    it('samples early rows and picks first non-string type', () => {
        const data = [
            { name: 'Alice', age: '30', when: '2025-06-01' },
            { name: 'Bob', age: '25', when: '2025-06-02' },
        ];
        const types = detectColumnTypes(data);
        expect(types.name).toBe('string');
        expect(types.age).toBe('number');
        expect(types.when).toBe('date');
    });
});

describe('parseFlexibleDateParts', () => {
    it('parses ISO date', () => {
        const p = parseFlexibleDateParts('2025-01-14');
        expect(p).toMatchObject({ year: 2025, month: 1, day: 14, hasTime: false });
    });

    it('parses US date with time and AM/PM', () => {
        const p = parseFlexibleDateParts('1/14/2025 11:31:53 PM');
        expect(p).toMatchObject({ year: 2025, month: 1, day: 14, hour: 23, minute: 31, second: 53, hasTime: true });
    });

    it('parses ISO datetime with T separator', () => {
        const p = parseFlexibleDateParts('2025-01-14T23:31:53');
        expect(p).toMatchObject({ year: 2025, month: 1, day: 14, hour: 23, hasTime: true });
    });

    it('rejects invalid calendar days', () => {
        expect(parseFlexibleDateParts('2025-02-30')).toBeNull();
        expect(parseFlexibleDateParts('not-a-date')).toBeNull();
        expect(parseFlexibleDateParts('')).toBeNull();
    });

    it('coerces 2-digit years to 2000s', () => {
        const p = parseFlexibleDateParts('1/14/25');
        expect(p.year).toBe(2025);
    });

    it('handles Date instances', () => {
        const d = new Date(2025, 0, 14, 10, 0, 0);
        const p = parseFlexibleDateParts(d);
        expect(p.year).toBe(2025);
        expect(p.month).toBe(1);
        expect(p.day).toBe(14);
    });
});
