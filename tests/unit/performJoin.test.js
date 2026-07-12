import { describe, it, expect } from 'vitest';
import { performJoin } from '../../src/lib/utils.js';

function tables(left, right, leftName = 'a', rightName = 'b') {
    return {
        [leftName]: {
            data: left,
            types: Object.fromEntries(Object.keys(left[0] || {}).map((k) => [k, 'string'])),
        },
        [rightName]: {
            data: right,
            types: Object.fromEntries(Object.keys(right[0] || {}).map((k) => [k, 'string'])),
        },
    };
}

describe('performJoin', () => {
    const left = [
        { id: '1', name: 'Alice' },
        { id: '2', name: 'Bob' },
        { id: '3', name: 'Carol' },
    ];
    const right = [
        { id: '1', dept: 'Eng' },
        { id: '2', dept: 'Sales' },
        { id: '2', dept: 'Support' },
        { id: '9', dept: 'Other' },
    ];

    it('returns empty when fewer than 2 tables or no joins', () => {
        expect(performJoin({}, []).data).toEqual([]);
        expect(performJoin(tables(left, right), []).data).toEqual([]);
    });

    it('inner join matches keys case-insensitively and expands cardinality', () => {
        const result = performJoin(tables(left, right), [
            {
                leftTable: 'a',
                leftColumn: 'id',
                rightTable: 'b',
                rightColumn: 'id',
                joinType: 'inner',
            },
        ]);
        // id 1 → 1 row, id 2 → 2 rows, id 3 unmatched
        expect(result.data).toHaveLength(3);
        expect(result.data.filter((r) => r['a.name'] === 'Bob')).toHaveLength(2);
        expect(result.truncated).toBe(false);
    });

    it('left join keeps unmatched left rows with nulls', () => {
        const result = performJoin(tables(left, right), [
            {
                leftTable: 'a',
                leftColumn: 'id',
                rightTable: 'b',
                rightColumn: 'id',
                joinType: 'left',
            },
        ]);
        expect(result.data).toHaveLength(4);
        const carol = result.data.find((r) => r['a.name'] === 'Carol');
        expect(carol['b.dept']).toBeNull();
    });

    it('right join includes unmatched right rows', () => {
        const result = performJoin(tables(left, right), [
            {
                leftTable: 'a',
                leftColumn: 'id',
                rightTable: 'b',
                rightColumn: 'id',
                joinType: 'right',
            },
        ]);
        const orphan = result.data.find((r) => r['b.dept'] === 'Other');
        expect(orphan).toBeTruthy();
        expect(orphan['a.name']).toBeNull();
    });

    it('uses aliases for column prefixes', () => {
        const result = performJoin(
            tables(left, right),
            [
                {
                    leftTable: 'a',
                    leftColumn: 'id',
                    rightTable: 'b',
                    rightColumn: 'id',
                    joinType: 'inner',
                },
            ],
            { a: 'users', b: 'teams' }
        );
        expect(result.columns.some((c) => c.startsWith('users.'))).toBe(true);
        expect(result.columns.some((c) => c.startsWith('teams.'))).toBe(true);
    });

    it('truncates when result exceeds maxRows', () => {
        const bigLeft = Array.from({ length: 100 }, (_, i) => ({ id: 'x', n: i }));
        const bigRight = Array.from({ length: 100 }, (_, i) => ({ id: 'x', m: i }));
        // 100 * 100 = 10_000 matches
        const result = performJoin(
            tables(bigLeft, bigRight),
            [
                {
                    leftTable: 'a',
                    leftColumn: 'id',
                    rightTable: 'b',
                    rightColumn: 'id',
                    joinType: 'inner',
                },
            ],
            {},
            { maxRows: 50 }
        );
        expect(result.data).toHaveLength(50);
        expect(result.truncated).toBe(true);
        expect(result.totalBeforeCap).toBeGreaterThan(50);
    });

    it('handles multi-join chain', () => {
        const t = {
            a: { data: [{ id: '1', n: 'A' }], types: { id: 'string', n: 'string' } },
            b: { data: [{ id: '1', k: 'B' }], types: { id: 'string', k: 'string' } },
            c: { data: [{ id: '1', z: 'C' }], types: { id: 'string', z: 'string' } },
        };
        const result = performJoin(
            t,
            [
                {
                    leftTable: 'a',
                    leftColumn: 'id',
                    rightTable: 'b',
                    rightColumn: 'id',
                    joinType: 'inner',
                },
                {
                    leftTable: 'a',
                    leftColumn: 'id',
                    rightTable: 'c',
                    rightColumn: 'id',
                    joinType: 'inner',
                },
            ],
            { a: 'a', b: 'b', c: 'c' }
        );
        expect(result.data).toHaveLength(1);
        expect(result.data[0]['c.z']).toBe('C');
    });
});
