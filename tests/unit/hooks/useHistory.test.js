import { describe, it, expect, vi } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import { useHistory } from '../../../src/hooks/useHistory.js';
import { SKIP_HISTORY_ROWS } from '../../../src/lib/memory.js';

describe('useHistory', () => {
    it('saves, undoes, and redoes snapshots', () => {
        const restored = [];
        const { result } = renderHook(() =>
            useHistory({
                onRestore: (table, data) => restored.push({ table, data }),
            })
        );

        const oldData = [{ v: 1 }];
        const newData = [{ v: 2 }];

        act(() => {
            result.current.saveToHistory('t', oldData, newData, 'edit');
        });

        expect(result.current.canUndo).toBe(true);
        expect(result.current.canRedo).toBe(false);

        act(() => {
            result.current.undo();
        });

        expect(restored[0]).toEqual({ table: 't', data: oldData });
        expect(result.current.canRedo).toBe(true);

        act(() => {
            result.current.redo();
        });

        expect(restored[1]).toEqual({ table: 't', data: newData });
    });

    it('skips history for huge tables and calls onSkip', () => {
        const onSkip = vi.fn();
        const { result } = renderHook(() => useHistory({ onSkip }));

        const huge = Array.from({ length: SKIP_HISTORY_ROWS }, (_, i) => ({ i }));
        let saved;
        act(() => {
            saved = result.current.saveToHistory('t', huge, huge, 'clean');
        });

        expect(saved).toBe(false);
        expect(onSkip).toHaveBeenCalled();
        expect(result.current.canUndo).toBe(false);
    });

    it('clearHistory resets stack', () => {
        const { result } = renderHook(() => useHistory({}));

        act(() => {
            result.current.saveToHistory('t', [{ a: 1 }], [{ a: 2 }], 'x');
            result.current.clearHistory();
        });

        expect(result.current.canUndo).toBe(false);
        expect(result.current.history).toEqual([]);
    });

    it('remapTableName retargets entries so undo still restores the renamed table', () => {
        const restored = [];
        const { result } = renderHook(() =>
            useHistory({
                onRestore: (table, data) => restored.push({ table, data }),
            })
        );

        const oldData = [{ v: 1 }];
        const newData = [{ v: 2 }];

        act(() => {
            result.current.saveToHistory('old_name', oldData, newData, 'clean');
            result.current.remapTableName('old_name', 'new_name');
        });

        expect(result.current.history[0].tableName).toBe('new_name');

        act(() => {
            result.current.undo();
        });

        expect(restored[0]).toEqual({ table: 'new_name', data: oldData });
    });
});
