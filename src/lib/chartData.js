/**
 * Groups rows into chart points. Each point carries the filter conditions that
 * reproduce it, so clicking a mark can narrow the table to those rows.
 */
import { formatDateKey, isIdentifierColumn, isMissing, toDateKey } from './insights';

const MAX_CATEGORIES = 12;
const HISTOGRAM_BINS = 10;
const MAX_DISCRETE_NUMBERS = 12;
const MAX_FILLED_BUCKETS = 400;
const DAY_MS = 24 * 60 * 60 * 1000;

export const BLANK_LABEL = '(Blank)';

export function getMeasureColumns(columns, types) {
    return columns.filter((col) => types[col] === 'number' && !isIdentifierColumn(col));
}

function round(value) {
    return Math.round(value * 100) / 100;
}

function createBucket(label, conditions) {
    return { label, conditions, rows: 0, sum: 0, values: 0 };
}

function addRow(bucket, row, measure) {
    bucket.rows += 1;
    if (!measure || isMissing(row[measure])) return;
    const number = Number(row[measure]);
    if (Number.isNaN(number)) return;
    bucket.sum += number;
    bucket.values += 1;
}

function toPoint(bucket, agg) {
    let value = bucket.rows;
    if (agg === 'sum') value = round(bucket.sum);
    if (agg === 'avg') value = bucket.values > 0 ? round(bucket.sum / bucket.values) : null;
    return { label: bucket.label, value, rows: bucket.rows, conditions: bucket.conditions };
}

function groupByCategory(data, { groupBy, measure, agg, isNumber }) {
    const buckets = new Map();
    for (const row of data) {
        const raw = row[groupBy];
        let key = isMissing(raw) ? BLANK_LABEL : String(raw);
        if (isNumber) key = String(Number(raw)); // "1" and "1.0" are the same number
        if (!buckets.has(key)) {
            const conditions = isMissing(raw)
                ? [{ operator: 'is empty' }]
                : [{ operator: isNumber ? '=' : 'is', value: key }];
            buckets.set(key, createBucket(key, conditions));
        }
        addRow(buckets.get(key), row, measure);
    }

    const list = [...buckets.values()];
    if (isNumber) {
        list.sort((a, b) => Number(a.label) - Number(b.label));
        return { kind: 'bar', points: list.map((bucket) => toPoint(bucket, agg)) };
    }

    list.sort((a, b) => (toPoint(b, agg).value ?? -Infinity) - (toPoint(a, agg).value ?? -Infinity));
    const points = list.slice(0, MAX_CATEGORIES).map((bucket) => toPoint(bucket, agg));
    const rest = list.slice(MAX_CATEGORIES);
    if (rest.length > 0) {
        const other = createBucket(`Other (${rest.length.toLocaleString()} values)`, null);
        rest.forEach((bucket) => {
            other.rows += bucket.rows;
            other.sum += bucket.sum;
            other.values += bucket.values;
        });
        points.push(toPoint(other, agg));
    }
    return { kind: 'bar', points };
}

function niceStep(rawStep) {
    const magnitude = 10 ** Math.floor(Math.log10(rawStep));
    const multiple = [1, 2, 5, 10].find((candidate) => candidate * magnitude >= rawStep);
    return multiple * magnitude;
}

function groupByNumber(data, options) {
    const { groupBy, measure, agg } = options;
    const distinct = new Set();
    let min = Infinity;
    let max = -Infinity;
    for (const row of data) {
        const number = Number(row[groupBy]);
        if (isMissing(row[groupBy]) || !Number.isFinite(number)) continue;
        distinct.add(number);
        if (number < min) min = number;
        if (number > max) max = number;
    }
    if (distinct.size === 0) return { kind: 'bar', points: [], skipped: data.length };

    const usable = data.filter((row) => !isMissing(row[groupBy]) && Number.isFinite(Number(row[groupBy])));
    const skipped = data.length - usable.length;
    if (distinct.size <= MAX_DISCRETE_NUMBERS) {
        return { ...groupByCategory(usable, { ...options, isNumber: true }), skipped };
    }

    const step = niceStep((max - min) / HISTOGRAM_BINS);
    const first = Math.floor(min / step);
    const last = Math.floor(max / step);
    const edge = (index) => Number((index * step).toPrecision(12));
    const buckets = [];
    for (let i = first; i <= last; i += 1) {
        const from = edge(i);
        const to = edge(i + 1);
        buckets.push(createBucket(`${from.toLocaleString()} to <${to.toLocaleString()}`, [
            { operator: '≥', value: String(from) },
            { operator: '<', value: String(to) },
        ]));
    }
    usable.forEach((row) => {
        const number = Number(row[groupBy]);
        // Compare with the published edges so points agree with their filters.
        let index = Math.min(Math.max(Math.floor(number / step), first), last);
        if (number < edge(index) && index > first) index -= 1;
        else if (number >= edge(index + 1) && index < last) index += 1;
        addRow(buckets[index - first], row, measure);
    });
    return { kind: 'bar', points: buckets.map((bucket) => toPoint(bucket, agg)), skipped };
}

function dateBucket(key, unit) {
    const date = new Date(key);
    const year = date.getUTCFullYear();
    const month = date.getUTCMonth();
    if (unit === 'day') return { start: key, next: key + DAY_MS, label: formatDateKey(key) };
    if (unit === 'month') {
        const start = Date.UTC(year, month, 1);
        return { start, next: Date.UTC(year, month + 1, 1), label: formatDateKey(start).slice(0, 7) };
    }
    return { start: Date.UTC(year, 0, 1), next: Date.UTC(year + 1, 0, 1), label: String(year) };
}

function groupByDate(data, { groupBy, measure, agg }) {
    const dated = [];
    let min = Infinity;
    let max = -Infinity;
    for (const row of data) {
        const key = toDateKey(row[groupBy]);
        if (key === null) continue;
        dated.push({ row, key });
        if (key < min) min = key;
        if (key > max) max = key;
    }
    const skipped = data.length - dated.length;
    if (dated.length === 0) return { kind: 'line', points: [], skipped };

    const days = (max - min) / DAY_MS;
    let unit = 'year';
    if (days <= 62) unit = 'day';
    else if (days <= 366 * 3) unit = 'month';

    const buckets = new Map();
    const ensure = ({ start, next, label }) => {
        if (!buckets.has(start)) {
            buckets.set(start, createBucket(label, [
                { operator: 'is between', value: `${formatDateKey(start)}|${formatDateKey(next - DAY_MS)}` },
            ]));
        }
        return buckets.get(start);
    };

    // Include empty periods so a gap in the data reads as a gap, not a straight line.
    let cursor = dateBucket(min, unit);
    for (let i = 0; i < MAX_FILLED_BUCKETS && cursor.start <= max; i += 1) {
        ensure(cursor);
        cursor = dateBucket(cursor.next, unit);
    }
    dated.forEach(({ row, key }) => addRow(ensure(dateBucket(key, unit)), row, measure));

    const points = [...buckets.entries()]
        .sort((a, b) => a[0] - b[0])
        .map(([, bucket]) => toPoint(bucket, agg));
    return { kind: 'line', unit, points, skipped };
}

/**
 * @param {Array} data
 * @param {{ groupBy: string, groupType: string, measure?: string, agg: 'count'|'sum'|'avg' }} options
 */
export function buildChartData(data, options) {
    if (!data || data.length === 0 || !options.groupBy) return { kind: 'bar', points: [], skipped: 0 };
    if (options.groupType === 'date') return groupByDate(data, options);
    if (options.groupType === 'number') return groupByNumber(data, options);
    return { ...groupByCategory(data, options), skipped: 0 };
}

/** A few useful starting charts, so nobody faces an empty form. */
export function suggestCharts(data, columns, types) {
    if (!data || data.length === 0) return [];
    const measures = getMeasureColumns(columns, types);
    const dates = columns.filter((col) => types[col] === 'date');
    const categories = columns
        .filter((col) => types[col] === 'string')
        .map((col) => ({ col, distinct: new Set(data.map((row) => row[col])).size }))
        .filter(({ distinct }) => distinct > 1 && distinct <= 20 && distinct < data.length)
        .sort((a, b) => a.distinct - b.distinct) // fewer groups are easier to read
        .map(({ col }) => col);
    // Prefer the last numeric column: totals usually sit to the right of their inputs.
    const measure = measures[measures.length - 1];

    const suggestions = [];
    if (categories[0]) {
        suggestions.push({ label: `Rows by ${categories[0]}`, groupBy: categories[0], agg: 'count', measure: '' });
    }
    if (categories[0] && measure) {
        suggestions.push({ label: `Total ${measure} by ${categories[0]}`, groupBy: categories[0], agg: 'sum', measure });
    }
    if (dates[0]) {
        suggestions.push(
            measure
                ? { label: `Total ${measure} over time`, groupBy: dates[0], agg: 'sum', measure }
                : { label: 'Rows over time', groupBy: dates[0], agg: 'count', measure: '' }
        );
    }
    if (categories[1]) {
        suggestions.push({ label: `Rows by ${categories[1]}`, groupBy: categories[1], agg: 'count', measure: '' });
    }
    if (measure) {
        suggestions.push({ label: `Spread of ${measure}`, groupBy: measure, agg: 'count', measure: '' });
    }
    return suggestions.slice(0, 5);
}
