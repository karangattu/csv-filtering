import React from 'react';
import { Filter } from 'lucide-react';
import { FilterGroup } from './FilterGroup';
import { cn } from '../lib/utils';

/**
 * Filter builder. Takes a single slim row until the first condition is added.
 */
export function FilterPanel({
    filterTree,
    matchCount,
    totalCount,
    status,
    isCaseSensitive,
    onToggleCaseSensitive,
    onClear,
    ...groupProps
}) {
    const hasConditions = filterTree.children.length > 0;

    return (
        <section
            className="bg-white dark:bg-gray-800 rounded-xl border border-gray-200 dark:border-gray-700 px-4 py-3 transition-colors"
            aria-label="Filters"
        >
            <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
                <h2 className="text-sm font-semibold text-gray-800 dark:text-gray-100 flex items-center gap-2">
                    <Filter size={16} aria-hidden="true" />
                    Filters
                </h2>
                <div className="text-sm text-gray-500 dark:text-gray-400" aria-live="polite">
                    {status ? (
                        <span className="text-blue-600 dark:text-blue-400">{status}</span>
                    ) : (
                        <>
                            <span className="font-semibold text-gray-800 dark:text-gray-100">{matchCount.toLocaleString()}</span>
                            {' matches found'}
                            {matchCount !== totalCount && ` out of ${totalCount.toLocaleString()} rows`}
                        </>
                    )}
                </div>
                {hasConditions && (
                    <div className="ml-auto flex items-center gap-2">
                        <button
                            type="button"
                            onClick={onToggleCaseSensitive}
                            aria-pressed={isCaseSensitive}
                            title="Treat upper and lower case as different"
                            className={cn(
                                'text-xs px-2.5 py-1.5 rounded-md border font-medium transition-colors',
                                isCaseSensitive
                                    ? 'bg-blue-50 border-blue-300 text-blue-700 dark:bg-blue-900/40 dark:border-blue-700 dark:text-blue-300'
                                    : 'border-gray-200 text-gray-600 dark:border-gray-700 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-gray-700'
                            )}
                        >
                            Match case
                        </button>
                        <button
                            type="button"
                            onClick={onClear}
                            className="text-xs px-2.5 py-1.5 rounded-md font-medium text-blue-600 dark:text-blue-400 hover:bg-blue-50 dark:hover:bg-blue-900/30 transition-colors"
                        >
                            Clear filters
                        </button>
                    </div>
                )}
                <div className={hasConditions ? 'w-full' : 'ml-auto'}>
                    <FilterGroup node={filterTree} {...groupProps} />
                </div>
            </div>
        </section>
    );
}
