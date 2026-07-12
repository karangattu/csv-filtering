import { describe, it, expect } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import { useTables } from '../../../src/hooks/useTables.js';

describe('useTables', () => {
    it('adds a table with types and short alias', () => {
        const { result } = renderHook(() => useTables());

        act(() => {
            result.current.addTable(
                [
                    { name: 'Ada', age: '36' },
                    { name: 'Alan', age: '41' },
                ],
                'people'
            );
        });

        expect(result.current.hasData).toBe(true);
        expect(result.current.activeTable).toBe('people');
        expect(result.current.tableAliases.people).toBe('people');
        expect(result.current.tables.people.types.age).toBe('number');
        expect(result.current.isAddingTable).toBe(false);
    });

    it('uses tN alias for long table names', () => {
        const { result } = renderHook(() => useTables());

        act(() => {
            result.current.addTable([{ x: '1' }], 'very_long_table_name');
        });

        expect(result.current.tableAliases.very_long_table_name).toBe('t1');
    });

    it('removes table and switches active table', () => {
        const { result } = renderHook(() => useTables());

        act(() => {
            result.current.addTable([{ a: '1' }], 'one');
            result.current.addTable([{ b: '2' }], 'two');
        });

        expect(result.current.tableNames).toHaveLength(2);

        act(() => {
            result.current.removeTable('one');
        });

        expect(result.current.tables.one).toBeUndefined();
        expect(result.current.activeTable).toBe('two');
    });

    it('clears joins when a joined table is removed', () => {
        const { result } = renderHook(() => useTables());

        act(() => {
            result.current.addTable([{ id: '1' }], 'a');
            result.current.addTable([{ id: '1' }], 'b');
            result.current.setJoins([
                { leftTable: 'a', leftColumn: 'id', rightTable: 'b', rightColumn: 'id' },
            ]);
        });

        act(() => {
            result.current.removeTable('b');
        });

        expect(result.current.joins).toHaveLength(0);
    });

    it('clearAllTables resets everything', () => {
        const { result } = renderHook(() => useTables());

        act(() => {
            result.current.addTable([{ x: '1' }], 't');
            result.current.clearAllTables();
        });

        expect(result.current.hasData).toBe(false);
        expect(result.current.activeTable).toBeNull();
        expect(result.current.joins).toEqual([]);
    });
});
