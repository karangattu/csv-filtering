import React, { useMemo, useState } from 'react';
import { AlertTriangle, Info, CheckCircle } from 'lucide-react';
import { TypeBadge } from './SmartColumnBadge';
import { buildInsights, formatPercent, profileDataset } from '../lib/insights';

const INITIAL_COLUMN_COUNT = 24;

function StatTile({ label, value }) {
    return (
        <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-200 dark:border-gray-700 px-4 py-3">
            <div className="text-sm text-gray-500 dark:text-gray-400">{label}</div>
            <div className="text-2xl font-semibold text-gray-900 dark:text-gray-50">{value}</div>
        </div>
    );
}

function InsightItem({ insight, onAction }) {
    const isWarning = insight.tone === 'warning';
    const Icon = isWarning ? AlertTriangle : Info;
    return (
        <li className="flex flex-wrap items-center gap-x-3 gap-y-2 px-4 py-3">
            <Icon
                size={18}
                className={`flex-shrink-0 ${isWarning ? 'text-amber-600 dark:text-amber-400' : 'text-blue-600 dark:text-blue-400'}`}
                aria-label={isWarning ? 'Needs attention' : 'Good to know'}
            />
            <div className="flex-1 min-w-[12rem]">
                <p className="text-sm font-medium text-gray-800 dark:text-gray-100 break-words">{insight.title}</p>
                <p className="text-sm text-gray-500 dark:text-gray-400">{insight.detail}</p>
            </div>
            {insight.action && (
                <button
                    type="button"
                    onClick={() => onAction(insight.action)}
                    className="text-sm font-medium px-3 py-1.5 rounded-lg border border-gray-300 dark:border-gray-600 text-gray-700 dark:text-gray-200 hover:bg-gray-50 dark:hover:bg-gray-700 transition-colors"
                >
                    {insight.action.label}
                </button>
            )}
        </li>
    );
}

function Distribution({ buckets }) {
    const max = Math.max(...buckets);
    return (
        <div className="flex items-end gap-0.5 h-12" aria-hidden="true">
            {buckets.map((count, i) => (
                <div
                    key={i}
                    className="flex-1 rounded-t bg-[#257de0] dark:bg-[#338ced]"
                    style={{ height: count > 0 ? `${Math.max((count / max) * 100, 4)}%` : 0 }}
                />
            ))}
        </div>
    );
}

function NumberSummary({ stats }) {
    const items = [
        ['Lowest', stats.min],
        ['Average', stats.avg],
        ['Highest', stats.max],
        ['Median', stats.median],
        ['Most common', stats.mode],
        ['Std. dev.', stats.stdDev],
    ];
    return (
        <>
            <Distribution buckets={stats.distribution} />
            <dl className="grid grid-cols-3 gap-x-3 gap-y-2">
                {items.map(([label, value]) => (
                    <div key={label} className="min-w-0">
                        <dt className="text-xs text-gray-500 dark:text-gray-400">{label}</dt>
                        <dd className="text-sm font-medium text-gray-800 dark:text-gray-100 truncate" title={value?.toLocaleString()}>
                            {value?.toLocaleString() ?? '–'}
                        </dd>
                    </div>
                ))}
            </dl>
        </>
    );
}

function TopValues({ column, onFilter }) {
    return (
        <ul className="space-y-1">
            {column.topValues.map(({ value, count, percent }) => (
                <li key={value}>
                    <button
                        type="button"
                        onClick={() => onFilter(column.column, [{ operator: 'is', value }])}
                        className="w-full text-left rounded px-1.5 py-1 -mx-1.5 hover:bg-gray-100 dark:hover:bg-gray-700/60 transition-colors"
                        title={`Show rows where ${column.column} is ${value}`}
                    >
                        <span className="flex justify-between gap-3 text-sm">
                            <span className="truncate text-gray-700 dark:text-gray-200">{value}</span>
                            <span className="text-gray-500 dark:text-gray-400 tabular-nums">{count.toLocaleString()}</span>
                        </span>
                        <span className="block h-1.5 mt-0.5 rounded-full bg-[#cce3fd] dark:bg-[#0f4a96]/50" aria-hidden="true">
                            <span className="block h-full rounded-full bg-[#257de0] dark:bg-[#338ced]" style={{ width: `${percent}%` }} />
                        </span>
                    </button>
                </li>
            ))}
        </ul>
    );
}

function ColumnCard({ column, rowCount, onFilter }) {
    const filled = rowCount - column.missing;
    const allDifferent = column.distinct === filled && filled > 1;

    let body;
    if (filled === 0) {
        body = <p className="text-sm text-gray-500 dark:text-gray-400">This column is empty.</p>;
    } else if (column.stats && !column.isIdentifier) {
        body = <NumberSummary stats={column.stats} />;
    } else if (column.dateRange) {
        body = (
            <p className="text-sm text-gray-700 dark:text-gray-200">
                {column.dateRange.from} to {column.dateRange.to}
            </p>
        );
    } else if (allDifferent || column.isIdentifier) {
        body = (
            <p className="text-sm text-gray-500 dark:text-gray-400">
                {allDifferent ? 'Every value is different' : 'Some values repeat'}, for example “{column.topValues[0].value}”.
            </p>
        );
    } else {
        body = <TopValues column={column} onFilter={onFilter} />;
    }

    return (
        <li className="bg-white dark:bg-gray-800 rounded-xl border border-gray-200 dark:border-gray-700 p-4 space-y-3 min-w-0">
            <div>
                <div className="flex items-center gap-2">
                    <TypeBadge type={column.type} />
                    <h4 className="text-sm font-semibold text-gray-800 dark:text-gray-100 truncate" title={column.column}>
                        {column.column}
                    </h4>
                </div>
                <p className="text-xs text-gray-500 dark:text-gray-400 mt-1">
                    {column.distinct.toLocaleString()} different {column.distinct === 1 ? 'value' : 'values'}
                    {column.missing > 0 && `, ${formatPercent(column.missingPercent)} blank`}
                </p>
            </div>
            {body}
        </li>
    );
}

/**
 * Answers "what is in this file?" before asking the user to build anything.
 */
export function OverviewPanel({ data, types, onFilter, onAction }) {
    const [showAll, setShowAll] = useState(false);
    const profile = useMemo(() => profileDataset(data, types), [data, types]);
    const insights = useMemo(() => buildInsights(data, profile), [data, profile]);
    const columns = showAll ? profile.columns : profile.columns.slice(0, INITIAL_COLUMN_COUNT);

    if (profile.rowCount === 0) {
        return (
            <p className="text-center py-12 text-gray-600 dark:text-gray-300 bg-white dark:bg-gray-800 rounded-xl border border-gray-200 dark:border-gray-700">
                No rows match your filters, so there is nothing to summarize.
            </p>
        );
    }

    return (
        <div className="space-y-6">
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                <StatTile label="Rows" value={profile.rowCount.toLocaleString()} />
                <StatTile label="Columns" value={profile.columns.length.toLocaleString()} />
                <StatTile label="Cells filled in" value={formatPercent(profile.completeness)} />
                <StatTile label="Duplicate rows" value={profile.duplicateRows.toLocaleString()} />
            </div>

            <section aria-labelledby="insights-title">
                <h3 id="insights-title" className="text-base font-semibold text-gray-800 dark:text-gray-100 mb-2">
                    What stands out
                </h3>
                <ul className="bg-white dark:bg-gray-800 rounded-xl border border-gray-200 dark:border-gray-700 divide-y divide-gray-200 dark:divide-gray-700">
                    {insights.length === 0 ? (
                        <li className="flex items-center gap-3 px-4 py-3 text-sm text-gray-600 dark:text-gray-300">
                            <CheckCircle size={18} className="text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
                            No blanks, duplicates, or unusual values found.
                        </li>
                    ) : (
                        insights.map((insight) => <InsightItem key={insight.id} insight={insight} onAction={onAction} />)
                    )}
                </ul>
            </section>

            <section aria-labelledby="columns-title">
                <h3 id="columns-title" className="text-base font-semibold text-gray-800 dark:text-gray-100">
                    What each column contains
                </h3>
                <p className="text-sm text-gray-500 dark:text-gray-400 mb-3">Select a value to see only the rows that have it.</p>
                <ul className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
                    {columns.map((column) => (
                        <ColumnCard key={column.column} column={column} rowCount={profile.rowCount} onFilter={onFilter} />
                    ))}
                </ul>
                {profile.columns.length > columns.length && (
                    <button
                        type="button"
                        onClick={() => setShowAll(true)}
                        className="mt-3 text-sm font-medium text-blue-600 dark:text-blue-400 hover:underline"
                    >
                        Show all {profile.columns.length} columns
                    </button>
                )}
            </section>
        </div>
    );
}
