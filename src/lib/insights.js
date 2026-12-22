/**
 * Plain-language dataset summaries: per-column profiles and the short list of
 * findings shown in the overview.
 */
import { calculateColumnStats, findDuplicates, findOutliers, parseFlexibleDateParts } from './utils';

const MAX_TOP_VALUES = 5;

export function isMissing(value) {
    return value === null || value === undefined || (typeof value === 'string' && value.trim() === '');
}

/** True for columns named like identifiers (id, order_id, guestId), where sums and averages mean nothing. */
export function isIdentifierColumn(column) {
    return /(^|[\s_.-])id$/i.test(column) || /[a-z]I[dD]$/.test(column);
}

export function formatDateKey(key) {
    return new Date(key).toISOString().slice(0, 10);
}

/** Calendar-day timestamp (UTC) for a CSV date value, or null when it can't be parsed. */
export function toDateKey(value) {
    const parts = parseFlexibleDateParts(value);
    return parts ? Date.UTC(parts.year, parts.month - 1, parts.day) : null;
}

function profileColumn(data, column, type) {
    const counts = new Map();
    let missing = 0;
    let firstDate = Infinity;
    let lastDate = -Infinity;

    for (const row of data) {
        const value = row[column];
        if (isMissing(value)) {
            missing += 1;
            continue;
        }
        const label = String(value);
        counts.set(label, (counts.get(label) || 0) + 1);
        if (type === 'date') {
            const key = toDateKey(value);
            if (key !== null) {
                if (key < firstDate) firstDate = key;
                if (key > lastDate) lastDate = key;
            }
        }
    }

    const topValues = [...counts.entries()]
        .sort((a, b) => b[1] - a[1])
        .slice(0, MAX_TOP_VALUES)
        .map(([value, count]) => ({ value, count, percent: (count / data.length) * 100 }));

    return {
        column,
        type,
        isIdentifier: isIdentifierColumn(column),
        missing,
        missingPercent: (missing / data.length) * 100,
        distinct: counts.size,
        topValues,
        stats: type === 'number' ? calculateColumnStats(data, column) : null,
        dateRange: firstDate <= lastDate
            ? { from: formatDateKey(firstDate), to: formatDateKey(lastDate) }
            : null,
    };
}

export function profileDataset(data, types = {}) {
    if (!data || data.length === 0) {
        return { rowCount: 0, columns: [], duplicateRows: 0, completeness: 0 };
    }
    const names = Object.keys(data[0]);
    const columns = names.map((name) => profileColumn(data, name, types[name] || 'string'));
    const missing = columns.reduce((total, col) => total + col.missing, 0);

    return {
        rowCount: data.length,
        columns,
        duplicateRows: findDuplicates(data).duplicateCount,
        completeness: 100 - (missing / (data.length * names.length)) * 100,
    };
}

/** Rounds for display without ever showing a real, non-zero share as 0% or an incomplete one as 100%. */
export function formatPercent(percent) {
    if (percent > 0 && percent < 1) return '<1%';
    if (percent > 99 && percent < 100) return '>99%';
    return `${Math.round(percent)}%`;
}

function plural(count, noun) {
    return `${count.toLocaleString()} ${noun}${count === 1 ? '' : 's'}`;
}

/**
 * Turns a profile into findings, problems first.
 * action is { type: 'clean' } | { type: 'quality' } | { type: 'filter', field, conditions }.
 */
export function buildInsights(data, profile) {
    const problems = [];
    const facts = [];
    if (profile.rowCount === 0) return [];

    if (profile.duplicateRows > 0) {
        problems.push({
            id: 'duplicates',
            tone: 'warning',
            title: `${plural(profile.duplicateRows, 'duplicate row')} found`,
            detail: 'Exact copies can inflate your counts and totals.',
            action: { type: 'clean', label: 'Remove duplicates' },
        });
    }

    [...profile.columns]
        .filter((col) => col.missing > 0)
        .sort((a, b) => b.missing - a.missing)
        .slice(0, 3)
        .forEach((col) => {
            problems.push({
                id: `missing-${col.column}`,
                tone: 'warning',
                title: `${col.column} is blank in ${plural(col.missing, 'row')}`,
                detail: `That is ${formatPercent(col.missingPercent)} of the rows shown.`,
                action: {
                    type: 'filter',
                    label: 'Show these rows',
                    field: col.column,
                    conditions: [{ operator: 'is empty' }],
                },
            });
        });

    const numeric = profile.columns.filter((col) => col.stats && !col.isIdentifier);

    numeric
        .map((col) => ({ col, outliers: findOutliers(data, col.column) }))
        .filter(({ outliers }) => outliers.outlierCount > 0)
        .sort((a, b) => b.outliers.outlierCount - a.outliers.outlierCount)
        .slice(0, 2)
        .forEach(({ col, outliers }) => {
            problems.push({
                id: `outliers-${col.column}`,
                tone: 'warning',
                title: `${col.column} has ${plural(outliers.outlierCount, 'unusual value')}`,
                detail: `Most values fall between ${Math.max(outliers.bounds.lower, col.stats.min).toLocaleString()} and ${Math.min(outliers.bounds.upper, col.stats.max).toLocaleString()}.`,
                action: { type: 'quality', label: 'Review quality' },
            });
        });

    const dominant = profile.columns
        .filter((col) => col.type === 'string' && col.distinct > 1 && col.distinct <= 20)
        .sort((a, b) => b.topValues[0].percent - a.topValues[0].percent)[0];
    if (dominant && dominant.topValues[0].percent >= 30) {
        const top = dominant.topValues[0];
        facts.push({
            id: `dominant-${dominant.column}`,
            tone: 'info',
            title: `${formatPercent(top.percent)} of rows have ${dominant.column} “${top.value}”`,
            detail: `It is the most common of ${dominant.distinct} values.`,
            action: {
                type: 'filter',
                label: 'Show these rows',
                field: dominant.column,
                conditions: [{ operator: 'is', value: top.value }],
            },
        });
    }

    numeric.slice(0, 2).forEach((col) => {
        facts.push({
            id: `numeric-${col.column}`,
            tone: 'info',
            title: `${col.column} averages ${col.stats.avg.toLocaleString()}`,
            detail: `Ranges from ${col.stats.min.toLocaleString()} to ${col.stats.max.toLocaleString()}.`,
        });
    });

    const dated = profile.columns.find((col) => col.dateRange && col.dateRange.from !== col.dateRange.to);
    if (dated) {
        facts.push({
            id: `dates-${dated.column}`,
            tone: 'info',
            title: `${dated.column} covers ${dated.dateRange.from} to ${dated.dateRange.to}`,
            detail: 'Open Charts to see how things change over time.',
        });
    }

    return [...problems, ...facts];
}
