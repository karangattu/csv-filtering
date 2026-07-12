import { describe, it, expect } from 'vitest';
import { applyFilter } from '../../src/lib/utils.js';

const row = {
    name: 'Alice',
    age: '30',
    city: 'New York',
    note: '',
    joined: '2025-01-14',
    joinedAt: '2025-01-14 11:30:00',
};

function condition(field, operator, value) {
    return { type: 'condition', field, operator, value };
}

function group(logic, children) {
    return { type: 'group', logic, children };
}

describe('applyFilter', () => {
    it('returns true for empty group (no conditions)', () => {
        expect(applyFilter(row, group('AND', []))).toBe(true);
        expect(applyFilter(row, group('OR', []))).toBe(true);
    });

    it('handles AND / OR groups', () => {
        const andTree = group('AND', [
            condition('name', 'is', 'Alice'),
            condition('age', '=', '30'),
        ]);
        const orTree = group('OR', [
            condition('name', 'is', 'Bob'),
            condition('age', '=', '30'),
        ]);
        expect(applyFilter(row, andTree)).toBe(true);
        expect(applyFilter(row, orTree)).toBe(true);
        expect(
            applyFilter(
                row,
                group('AND', [condition('name', 'is', 'Bob'), condition('age', '=', '30')])
            )
        ).toBe(false);
    });

    it('supports nested groups', () => {
        const tree = group('AND', [
            condition('city', 'contains', 'York'),
            group('OR', [condition('name', 'is', 'Bob'), condition('name', 'is', 'Alice')]),
        ]);
        expect(applyFilter(row, tree)).toBe(true);
    });

    it('string operators: is, contains, startswith, endswith, in', () => {
        expect(applyFilter(row, condition('name', 'is', 'Alice'))).toBe(true);
        expect(applyFilter(row, condition('name', 'is not', 'Bob'))).toBe(true);
        expect(applyFilter(row, condition('city', 'contains', 'York'))).toBe(true);
        expect(applyFilter(row, condition('city', 'does not contain', 'Los'))).toBe(true);
        expect(applyFilter(row, condition('name', 'startswith', 'Al'))).toBe(true);
        expect(applyFilter(row, condition('name', 'endswith', 'ce'))).toBe(true);
        expect(applyFilter(row, condition('name', 'in', 'Alice,Bob'))).toBe(true);
        expect(applyFilter(row, condition('name', 'not in', 'Bob,Carol'))).toBe(true);
    });

    it('respects case sensitivity', () => {
        expect(applyFilter(row, condition('name', 'is', 'alice'), false)).toBe(true);
        expect(applyFilter(row, condition('name', 'is', 'alice'), true)).toBe(false);
    });

    it('empty checks', () => {
        expect(applyFilter(row, condition('note', 'is empty'))).toBe(true);
        expect(applyFilter(row, condition('name', 'is not empty'))).toBe(true);
        expect(applyFilter(row, condition('name', 'is empty'))).toBe(false);
    });

    it('numeric comparisons', () => {
        expect(applyFilter(row, condition('age', '=', '30'))).toBe(true);
        expect(applyFilter(row, condition('age', '≠', '25'))).toBe(true);
        expect(applyFilter(row, condition('age', '>', '20'))).toBe(true);
        expect(applyFilter(row, condition('age', '<', '40'))).toBe(true);
        expect(applyFilter(row, condition('age', '≥', '30'))).toBe(true);
        expect(applyFilter(row, condition('age', '≤', '30'))).toBe(true);
        expect(applyFilter(row, condition('age', '>', '100'))).toBe(false);
    });

    it('date operators: is on, is before, is after, is between', () => {
        expect(applyFilter(row, condition('joined', 'is on', '2025-01-14'))).toBe(true);
        expect(applyFilter(row, condition('joined', 'is not on', '2025-01-15'))).toBe(true);
        expect(applyFilter(row, condition('joined', 'is before', '2025-01-15'))).toBe(true);
        expect(applyFilter(row, condition('joined', 'is after', '2025-01-13'))).toBe(true);
        expect(applyFilter(row, condition('joined', 'is between', '2025-01-01|2025-01-31'))).toBe(true);
        // datetime row still matches calendar day
        expect(applyFilter(row, condition('joinedAt', 'is on', '2025-01-14'))).toBe(true);
    });

    it('invalid regex does not match (safe fallback)', () => {
        expect(applyFilter(row, condition('name', 'regexp', '['))).toBe(false);
    });

    it('valid regexp matches', () => {
        expect(applyFilter(row, condition('name', 'regexp', '^Al'))).toBe(true);
    });

    it('missing field condition is treated as pass-through when field empty', () => {
        expect(applyFilter(row, condition('', 'is', 'x'))).toBe(true);
    });
});
