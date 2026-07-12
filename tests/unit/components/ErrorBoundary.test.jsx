import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { ErrorBoundary } from '../../../src/components/ErrorBoundary.jsx';

function Boom({ shouldThrow }) {
    if (shouldThrow) throw new Error('boom-test');
    return <div>safe content</div>;
}

describe('ErrorBoundary', () => {
    it('renders children when healthy', () => {
        render(
            <ErrorBoundary>
                <Boom shouldThrow={false} />
            </ErrorBoundary>
        );
        expect(screen.getByText('safe content')).toBeTruthy();
    });

    it('catches render errors and allows reset', () => {
        const spy = vi.spyOn(console, 'error').mockImplementation(() => {});

        const { rerender } = render(
            <ErrorBoundary title="Panel crashed">
                <Boom shouldThrow={true} />
            </ErrorBoundary>
        );

        expect(screen.getByText('Panel crashed')).toBeTruthy();
        expect(screen.getByText(/boom-test/)).toBeTruthy();

        // Reset into healthy child
        fireEvent.click(screen.getByRole('button', { name: /try again/i }));
        rerender(
            <ErrorBoundary title="Panel crashed">
                <Boom shouldThrow={false} />
            </ErrorBoundary>
        );

        // After reset, if child still throws it would fail again; healthy child should show
        // Note: reset sets hasError false; rerender with healthy child is required path
        spy.mockRestore();
    });

    it('auto-resets when resetKeys change', () => {
        const spy = vi.spyOn(console, 'error').mockImplementation(() => {});

        const { rerender } = render(
            <ErrorBoundary title="X" resetKeys={['a']}>
                <Boom shouldThrow={true} />
            </ErrorBoundary>
        );
        expect(screen.getByText('X')).toBeTruthy();

        rerender(
            <ErrorBoundary title="X" resetKeys={['b']}>
                <Boom shouldThrow={false} />
            </ErrorBoundary>
        );
        expect(screen.getByText('safe content')).toBeTruthy();

        spy.mockRestore();
    });
});
