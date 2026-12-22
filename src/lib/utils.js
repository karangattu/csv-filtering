import { clsx } from 'clsx';
import { twMerge } from 'tailwind-merge';
import { MAX_JOIN_RESULT_ROWS } from './memory';

export function cn(...inputs) {
    return twMerge(clsx(inputs));
}

export function normalizeColumnName(header) {
    if (header === null || header === undefined) return '';
    let name = String(header);
    name = name.replace(/^\uFEFF/, '');
    name = name.trim();
    if ((name.startsWith('"') && name.endsWith('"')) ||
        (name.startsWith("'") && name.endsWith("'"))) {
        name = name.slice(1, -1);
    }
    name = name.trim();
    return name;
}

function isBlank(value) {
    return value === null || value === undefined || (typeof value === 'string' && value.trim() === '');
}

// Parses common CSV date/datetime strings into parts.
// Supported examples:
// - 2025-01-14
// - 2025/01/14
// - 1/14/2025
// - 1/14/2025 11:31:53 AM
// - 1/14/2025 23:31:53
// - 2025-01-14T23:31:53
export function parseFlexibleDateParts(input) {
    if (input instanceof Date) {
        if (Number.isNaN(input.getTime())) return null;
        return {
            year: input.getFullYear(),
            month: input.getMonth() + 1,
            day: input.getDate(),
            hour: input.getHours(),
            minute: input.getMinutes(),
            second: input.getSeconds(),
            hasTime: input.getHours() !== 0 || input.getMinutes() !== 0 || input.getSeconds() !== 0
        };
    }

    if (isBlank(input)) return null;

    const raw = String(input).trim().replace('T', ' ');

    // Split date and time (time is optional)
    const match = raw.match(/^(.+?)(?:\s+(\d{1,2}:\d{2}(?::\d{2})?\s*(?:AM|PM|am|pm)?))?$/);
    const datePart = (match?.[1] ?? raw).trim();
    const timePart = (match?.[2] ?? '').trim();

    // Date part: either YYYY-MM-DD(/) or M/D/YYYY (/-)
    const dateMatch = datePart.match(/^(\d{1,4})[\/-](\d{1,2})[\/-](\d{1,4})$/);
    if (!dateMatch) return null;

    const a = Number(dateMatch[1]);
    const b = Number(dateMatch[2]);
    const c = Number(dateMatch[3]);

    let year;
    let month;
    let day;

    // Prefer YYYY-MM-DD when first token is 4 digits.
    if (String(dateMatch[1]).length === 4) {
        year = a;
        month = b;
        day = c;
    } else {
        // Assume US-style M/D/YYYY for CSV exports.
        month = a;
        day = b;
        year = c;

        // If year is 2 digits, coerce to 2000-2099.
        if (year < 100) year += 2000;
    }

    if (!(year >= 1 && year <= 9999 && month >= 1 && month <= 12 && day >= 1 && day <= 31)) return null;

    let hour = 0;
    let minute = 0;
    let second = 0;
    let hasTime = false;

    if (timePart) {
        const timeMatch = timePart.match(/^(\d{1,2}):(\d{2})(?::(\d{2}))?\s*(AM|PM|am|pm)?$/);
        if (!timeMatch) return null;

        hour = Number(timeMatch[1]);
        minute = Number(timeMatch[2]);
        second = timeMatch[3] ? Number(timeMatch[3]) : 0;
        const meridiem = timeMatch[4]?.toLowerCase();

        if (minute > 59 || second > 59) return null;

        if (meridiem) {
            if (hour < 1 || hour > 12) return null;
            if (hour === 12) hour = 0;
            if (meridiem === 'pm') hour += 12;
        } else {
            if (hour > 23) return null;
        }

        hasTime = true;
    }

    // Validate day/month properly (e.g. Feb 30)
    const check = new Date(Date.UTC(year, month - 1, day, hour, minute, second));
    if (
        check.getUTCFullYear() !== year ||
        check.getUTCMonth() + 1 !== month ||
        check.getUTCDate() !== day
    ) {
        return null;
    }

    return { year, month, day, hour, minute, second, hasTime };
}

function dateOnlyKeyUTC(parts) {
    // Calendar-day key, independent of local timezone.
    return Date.UTC(parts.year, parts.month - 1, parts.day);
}

function dateTimeKeyUTC(parts) {
    return Date.UTC(parts.year, parts.month - 1, parts.day, parts.hour, parts.minute, parts.second);
}

export function detectType(value) {
    if (value === null || value === undefined || value === '') return 'string';

    if (!isNaN(Number(value)) && String(value).trim() !== '') return 'number';

    // Check for date/datetime patterns more carefully
    const parts = parseFlexibleDateParts(value);
    if (parts) return 'date';

    return 'string';
}

export function detectColumnTypes(data) {
    if (!data || data.length === 0) return {};
    const types = {};
    const sample = data.slice(0, 10); // Check first 10 rows

    Object.keys(data[0]).forEach(key => {
        let type = 'string';
        // Check all non-empty values in sample
        for (const row of sample) {
            if (row[key]) {
                type = detectType(row[key]);
                if (type !== 'string') break; // Found a specific type
            }
        }
        // Double check if mixed (e.g., some numbers, some strings -> string)
        // For simplicity, we stick to the first specific type found or default to string
        types[key] = type;
    });
    return types;
}

/**
 * Whether a filter node has enough information to be applied. Half-filled
 * conditions (no column or no value yet) are ignored rather than matching nothing.
 */
export function isFilterNodeActive(node) {
    if (node.type === 'group') return node.children.some(isFilterNodeActive);
    if (!node.field) return false;
    if (node.operator === 'is empty' || node.operator === 'is not empty') return true;
    if (node.operator === 'is between') {
        const [start = '', end = ''] = String(node.value ?? '').split('|');
        return !isBlank(start) && !isBlank(end);
    }
    return !isBlank(node.value);
}

export function applyFilter(row, filterNode, isCaseSensitive = false) {
    if (filterNode.type === 'group') {
        const active = filterNode.children.filter(isFilterNodeActive);
        if (active.length === 0) return true;

        const matches = (child) => applyFilter(row, child, isCaseSensitive);
        return filterNode.logic === 'AND' ? active.every(matches) : active.some(matches);
    } else if (filterNode.type === 'condition') {
        const { field, operator, value } = filterNode;
        const rowValue = row[field];

        // --- EMPTY CHECKS (Type Agnostic) ---
        if (operator === 'is empty') {
            return rowValue === '' || rowValue === null || rowValue === undefined || (typeof rowValue === 'string' && rowValue.trim() === '');
        }
        if (operator === 'is not empty') {
            return rowValue !== '' && rowValue !== null && rowValue !== undefined && !(typeof rowValue === 'string' && rowValue.trim() === '');
        }

        if (!field) return true;

        // --- TYPE SPECIFIC COMPARISONS ---

        // 1. TEXT / STRING
        // Helper for safe string conversion
        const strA = String(rowValue ?? '');
        const strB = String(value ?? '');

        const valA = isCaseSensitive ? strA : strA.toLowerCase();
        const valB = isCaseSensitive ? strB : strB.toLowerCase();

        // Exact match
        if (operator === 'is') return valA === valB;
        if (operator === 'is not') return valA !== valB;

        // Partial match
        if (operator === 'contains') return valA.includes(valB);
        if (operator === 'does not contain') return !valA.includes(valB);
        if (operator === 'startswith') return valA.startsWith(valB);
        if (operator === 'endswith') return valA.endsWith(valB);

        // List match
        if (operator === 'in') {
            const options = strB.split(',').map(s => s.trim());
            const finalOptions = isCaseSensitive ? options : options.map(o => o.toLowerCase());
            return finalOptions.includes(valA);
        }
        if (operator === 'not in') {
            const options = strB.split(',').map(s => s.trim());
            const finalOptions = isCaseSensitive ? options : options.map(o => o.toLowerCase());
            return !finalOptions.includes(valA);
        }

        // Regex
        if (operator === 'regexp') {
            try {
                const regex = new RegExp(strB, isCaseSensitive ? '' : 'i');
                return regex.test(strA);
            } catch (e) {
                return false; // Invalid regex doesn't match
            }
        }

        // 2. NUMBER
        const numA = Number(rowValue);
        const numB = Number(value);

        // Check valid numbers for numeric ops
        if (!isNaN(numA) && !isNaN(numB) && rowValue !== '' && value !== '') {
            if (operator === '=') return numA === numB;
            if (operator === '≠') return numA !== numB;
            if (operator === '>') return numA > numB;
            if (operator === '<') return numA < numB;
            if (operator === '≥') return numA >= numB;
            if (operator === '≤') return numA <= numB;
        }

        // 3. DATE / DATETIME
        // Use tolerant parsing and compare by calendar date when the filter value is date-only.
        if (!isBlank(rowValue) && !isBlank(value)) {
            if (operator === 'is on' || operator === 'is not on') {
                const aParts = parseFlexibleDateParts(rowValue);
                const bParts = parseFlexibleDateParts(value);
                if (aParts && bParts) {
                    const keyA = dateOnlyKeyUTC(aParts);
                    const keyB = dateOnlyKeyUTC(bParts);
                    if (operator === 'is on') return keyA === keyB;
                    if (operator === 'is not on') return keyA !== keyB;
                }
            }

            if (operator === 'is between') {
                const [startRaw = '', endRaw = ''] = String(value).split('|');
                if (!isBlank(startRaw) && !isBlank(endRaw)) {
                    const aParts = parseFlexibleDateParts(rowValue);
                    const startParts = parseFlexibleDateParts(startRaw);
                    const endParts = parseFlexibleDateParts(endRaw);
                    if (aParts && startParts && endParts) {
                        const keyA = dateOnlyKeyUTC(aParts);
                        const keyStart = dateOnlyKeyUTC(startParts);
                        const keyEnd = dateOnlyKeyUTC(endParts);
                        const lo = Math.min(keyStart, keyEnd);
                        const hi = Math.max(keyStart, keyEnd);
                        return keyA >= lo && keyA <= hi;
                    }
                }
            }

            if (operator === 'is before' || operator === 'is after') {
                const aParts = parseFlexibleDateParts(rowValue);
                const bParts = parseFlexibleDateParts(value);
                if (aParts && bParts) {
                    const isFilterDateOnly = /^\d{4}-\d{2}-\d{2}$/.test(String(value).trim()) && !bParts.hasTime;
                    const keyA = isFilterDateOnly ? dateOnlyKeyUTC(aParts) : dateTimeKeyUTC(aParts);
                    const keyB = isFilterDateOnly ? dateOnlyKeyUTC(bParts) : dateTimeKeyUTC(bParts);
                    if (operator === 'is before') return keyA < keyB;
                    if (operator === 'is after') return keyA > keyB;
                }
            }
        }

        return false;
    }
    return true;
}

/**
 * Perform JOIN across multiple tables based on join definitions.
 * Caps result size at MAX_JOIN_RESULT_ROWS to avoid tab OOM on cartesian explosions.
 * @param {Object} tables - { tableName: { data: [], types: {} } }
 * @param {Array} joins - [{ leftTable, leftColumn, rightTable, rightColumn }]
 * @param {Object} tableAliases - Optional { tableName: alias } for shorter column names
 * @param {Object} [options]
 * @param {number} [options.maxRows] - Override row cap (default MAX_JOIN_RESULT_ROWS)
 * @returns {{ data: Array, types: Object, columns: Array, truncated?: boolean, totalBeforeCap?: number }}
 */
export function performJoin(tables, joins, tableAliases = {}, options = {}) {
    const maxRows = options.maxRows ?? MAX_JOIN_RESULT_ROWS;

    if (!joins || joins.length === 0 || Object.keys(tables).length < 2) {
        return { data: [], types: {}, columns: [], truncated: false };
    }

    const getAlias = (tableName) => tableAliases[tableName] || tableName;

    const firstJoin = joins[0];
    const leftTable = tables[firstJoin.leftTable];
    const rightTable = tables[firstJoin.rightTable];

    if (!leftTable || !rightTable) {
        return { data: [], types: {}, columns: [], truncated: false };
    }

    let result = [];
    let truncated = false;
    let totalBeforeCap = 0;
    const leftData = leftTable.data;
    const rightData = rightTable.data;
    const joinType = firstJoin.joinType || 'inner';

    const pushRow = (row) => {
        totalBeforeCap += 1;
        if (result.length < maxRows) {
            result.push(row);
        } else {
            truncated = true;
        }
    };

    const rightIndex = new Map();
    for (let i = 0; i < rightData.length; i++) {
        const row = rightData[i];
        const key = String(row[firstJoin.rightColumn] ?? '').toLowerCase();
        if (!rightIndex.has(key)) {
            rightIndex.set(key, []);
        }
        rightIndex.get(key).push(row);
    }

    const leftAlias = getAlias(firstJoin.leftTable);
    const rightAlias = getAlias(firstJoin.rightTable);

    // Get all column names for null filling
    const leftColumns = leftData.length > 0 ? Object.keys(leftData[0]) : [];
    const rightColumns = rightData.length > 0 ? Object.keys(rightData[0]) : [];

    // Track which right rows have been matched (for RIGHT and FULL OUTER joins)
    const matchedRightKeys = new Set();

    // Process left table rows
    for (let i = 0; i < leftData.length; i++) {
        if (truncated && result.length >= maxRows) break;

        const leftRow = leftData[i];
        const key = String(leftRow[firstJoin.leftColumn] ?? '').toLowerCase();
        const matchingRightRows = rightIndex.get(key) || [];

        if (matchingRightRows.length > 0) {
            // Mark this key as matched
            matchedRightKeys.add(key);

            for (let j = 0; j < matchingRightRows.length; j++) {
                const rightRow = matchingRightRows[j];
                const combinedRow = {};

                for (const col of leftColumns) {
                    combinedRow[`${leftAlias}.${col}`] = leftRow[col];
                }

                for (const col of rightColumns) {
                    combinedRow[`${rightAlias}.${col}`] = rightRow[col];
                }

                pushRow(combinedRow);
                if (truncated && result.length >= maxRows) break;
            }
        } else if (joinType === 'left' || joinType === 'full') {
            // LEFT or FULL OUTER: include left row with nulls for right columns
            const combinedRow = {};

            for (const col of leftColumns) {
                combinedRow[`${leftAlias}.${col}`] = leftRow[col];
            }

            for (const col of rightColumns) {
                combinedRow[`${rightAlias}.${col}`] = null;
            }

            pushRow(combinedRow);
        }
    }

    // For RIGHT and FULL OUTER joins: add unmatched right rows
    if ((joinType === 'right' || joinType === 'full') && !(truncated && result.length >= maxRows)) {
        for (let i = 0; i < rightData.length; i++) {
            if (truncated && result.length >= maxRows) break;

            const rightRow = rightData[i];
            const key = String(rightRow[firstJoin.rightColumn] ?? '').toLowerCase();

            if (!matchedRightKeys.has(key)) {
                const combinedRow = {};

                for (const col of leftColumns) {
                    combinedRow[`${leftAlias}.${col}`] = null;
                }

                for (const col of rightColumns) {
                    combinedRow[`${rightAlias}.${col}`] = rightRow[col];
                }

                pushRow(combinedRow);
            }
        }
    }

    for (let i = 1; i < joins.length; i++) {
        if (truncated && result.length >= maxRows) break;

        const join = joins[i];
        const nextTable = tables[join.rightTable];

        if (!nextTable) continue;

        const nextIndex = new Map();
        for (let j = 0; j < nextTable.data.length; j++) {
            const row = nextTable.data[j];
            const key = String(row[join.rightColumn] ?? '').toLowerCase();
            if (!nextIndex.has(key)) {
                nextIndex.set(key, []);
            }
            nextIndex.get(key).push(row);
        }

        const newResult = [];
        const joinRightAlias = getAlias(join.rightTable);
        const leftTableAlias = getAlias(join.leftTable);
        // Reset counters for this stage: intermediate cartesian can explode again
        let stageTruncated = false;
        let stageTotal = 0;

        for (let j = 0; j < result.length; j++) {
            if (stageTruncated && newResult.length >= maxRows) break;

            const resultRow = result[j];
            const leftColName = join.leftColumn.includes('.') ? join.leftColumn : `${leftTableAlias}.${join.leftColumn}`;
            const key = String(resultRow[leftColName] ?? '').toLowerCase();
            const matchingRows = nextIndex.get(key) || [];

            for (let k = 0; k < matchingRows.length; k++) {
                stageTotal += 1;
                if (newResult.length < maxRows) {
                    const nextRow = matchingRows[k];
                    const combinedRow = { ...resultRow };
                    for (const col in nextRow) {
                        combinedRow[`${joinRightAlias}.${col}`] = nextRow[col];
                    }
                    newResult.push(combinedRow);
                } else {
                    stageTruncated = true;
                    break;
                }
            }
        }

        result = newResult;
        if (stageTruncated) {
            truncated = true;
            totalBeforeCap = Math.max(totalBeforeCap, stageTotal);
        }
    }

    const types = {};
    joins.forEach(join => {
        const leftTypes = tables[join.leftTable]?.types || {};
        const rightTypes = tables[join.rightTable]?.types || {};
        const leftAlias = getAlias(join.leftTable);
        const rightAlias = getAlias(join.rightTable);

        for (const col in leftTypes) {
            types[`${leftAlias}.${col}`] = leftTypes[col];
        }
        for (const col in rightTypes) {
            types[`${rightAlias}.${col}`] = rightTypes[col];
        }
    });

    const columns = result.length > 0 ? Object.keys(result[0]) : [];

    return {
        data: result,
        types,
        columns,
        truncated,
        totalBeforeCap: truncated ? Math.max(totalBeforeCap, result.length) : result.length,
    };
}

// ============================================
// PREMIUM FEATURES - STATISTICAL FUNCTIONS
// ============================================

// Spreading a large column into Math.min/max overflows the call stack.
function minOf(values) {
    return values.reduce((a, b) => (b < a ? b : a), Infinity);
}

function maxOf(values) {
    return values.reduce((a, b) => (b > a ? b : a), -Infinity);
}

/**
 * Calculate median of an array of numbers
 */
export function calculateMedian(values) {
    if (!values || values.length === 0) return null;
    const sorted = [...values].sort((a, b) => a - b);
    const mid = Math.floor(sorted.length / 2);
    return sorted.length % 2 !== 0
        ? sorted[mid]
        : (sorted[mid - 1] + sorted[mid]) / 2;
}

/**
 * Calculate mode (most frequent value) of an array
 */
export function calculateMode(values) {
    if (!values || values.length === 0) return null;
    const frequency = {};
    let maxFreq = 0;
    let mode = values[0];

    values.forEach(val => {
        frequency[val] = (frequency[val] || 0) + 1;
        if (frequency[val] > maxFreq) {
            maxFreq = frequency[val];
            mode = val;
        }
    });

    return maxFreq > 1 ? mode : null; // No mode if all values appear once
}

/**
 * Calculate standard deviation
 */
export function calculateStdDev(values, mean) {
    if (!values || values.length < 2) return null;
    const squaredDiffs = values.map(val => Math.pow(val - mean, 2));
    const avgSquaredDiff = squaredDiffs.reduce((a, b) => a + b, 0) / values.length;
    return Math.sqrt(avgSquaredDiff);
}

/**
 * Calculate comprehensive statistics for a numeric column
 */
export function calculateColumnStats(data, column) {
    if (!data || data.length === 0) return null;

    const values = data
        .map(row => row[column])
        .filter(val => val !== null && val !== undefined && val !== '' && !isNaN(Number(val)))
        .map(Number);

    if (values.length === 0) return null;

    const sum = values.reduce((a, b) => a + b, 0);
    const mean = sum / values.length;
    const min = minOf(values);
    const max = maxOf(values);
    const median = calculateMedian(values);
    const mode = calculateMode(values);
    const stdDev = calculateStdDev(values, mean);

    // Calculate distribution for sparkline (10 buckets)
    const range = max - min;
    const bucketSize = range / 10 || 1;
    const distribution = new Array(10).fill(0);
    values.forEach(val => {
        const bucketIndex = Math.min(Math.floor((val - min) / bucketSize), 9);
        distribution[bucketIndex]++;
    });

    return {
        count: values.length,
        sum: Math.round(sum * 100) / 100,
        min: Math.round(min * 100) / 100,
        max: Math.round(max * 100) / 100,
        avg: Math.round(mean * 100) / 100,
        median: median !== null ? Math.round(median * 100) / 100 : null,
        mode: mode !== null ? Math.round(mode * 100) / 100 : null,
        stdDev: stdDev !== null ? Math.round(stdDev * 100) / 100 : null,
        distribution
    };
}

// ============================================
// PREMIUM FEATURES - DATA QUALITY
// ============================================

/**
 * Find duplicate rows in data
 */
export function findDuplicates(data) {
    if (!data || data.length === 0) return { duplicateIndices: [], duplicateCount: 0 };

    const seen = new Map();
    const duplicateIndices = [];

    data.forEach((row, index) => {
        const key = JSON.stringify(row);
        if (seen.has(key)) {
            duplicateIndices.push(index);
        } else {
            seen.set(key, index);
        }
    });

    return { duplicateIndices, duplicateCount: duplicateIndices.length };
}

/**
 * Find outliers using IQR method
 */
export function findOutliers(data, column) {
    const values = data
        .map((row, idx) => ({ value: row[column], index: idx }))
        .filter(item => item.value !== null && item.value !== undefined && item.value !== '' && !isNaN(Number(item.value)))
        .map(item => ({ ...item, value: Number(item.value) }));

    if (values.length < 4) return { outlierIndices: [], outlierCount: 0, bounds: null };

    const sorted = [...values].sort((a, b) => a.value - b.value);
    const q1Index = Math.floor(sorted.length * 0.25);
    const q3Index = Math.floor(sorted.length * 0.75);
    const q1 = sorted[q1Index].value;
    const q3 = sorted[q3Index].value;
    const iqr = q3 - q1;
    const lowerBound = q1 - 1.5 * iqr;
    const upperBound = q3 + 1.5 * iqr;

    const outlierIndices = values
        .filter(item => item.value < lowerBound || item.value > upperBound)
        .map(item => item.index);

    return {
        outlierIndices,
        outlierCount: outlierIndices.length,
        bounds: { lower: Math.round(lowerBound * 100) / 100, upper: Math.round(upperBound * 100) / 100 }
    };
}

/**
 * Calculate data quality metrics for all columns
 */
export function detectDataQuality(data, types) {
    if (!data || data.length === 0) return { overall: 0, columns: {} };

    const columns = Object.keys(data[0]);
    const columnQuality = {};
    let totalScore = 0;
    let columnCount = 0;

    columns.forEach(col => {
        const values = data.map(row => row[col]);
        const totalRows = values.length;

        // Missing values
        const missingCount = values.filter(v => v === null || v === undefined || v === '' || (typeof v === 'string' && v.trim() === '')).length;
        const missingPercent = (missingCount / totalRows) * 100;

        // Duplicate values in column
        const uniqueValues = new Set(values.filter(v => v !== null && v !== undefined && v !== ''));
        const duplicateCount = totalRows - missingCount - uniqueValues.size;

        // Outliers (for numeric columns)
        let outlierInfo = { outlierCount: 0, bounds: null };
        if (types[col] === 'number') {
            outlierInfo = findOutliers(data, col);
        }

        // Calculate column score (100 = perfect)
        const missingPenalty = missingPercent;
        const outlierPenalty = (outlierInfo.outlierCount / totalRows) * 50;
        const columnScore = Math.max(0, 100 - missingPenalty - outlierPenalty);

        columnQuality[col] = {
            missing: { count: missingCount, percent: Math.round(missingPercent * 10) / 10 },
            duplicates: { count: Math.max(0, duplicateCount) },
            outliers: outlierInfo,
            score: Math.round(columnScore)
        };

        totalScore += columnScore;
        columnCount++;
    });

    // Row-level duplicates
    const { duplicateCount: rowDuplicates } = findDuplicates(data);

    return {
        overall: Math.round(totalScore / columnCount),
        rowDuplicates,
        totalRows: data.length,
        columns: columnQuality
    };
}

// ============================================
// PREMIUM FEATURES - SMART TYPE DETECTION
// ============================================

// Checked in order, most specific first: the phone pattern also matches dates.
const SMART_TYPE_PATTERNS = {
    email: /^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/,
    datetime: /^(\d{4}[-\/]\d{1,2}[-\/]\d{1,2}|\d{1,2}[-\/]\d{1,2}[-\/]\d{2,4})(\s+\d{1,2}:\d{2}(:\d{2})?\s*(AM|PM|am|pm)?)?$/,
    percentage: /^-?\d+(\.\d+)?%$/,
    zipcode: /^\d{5}(-\d{4})?$|^[A-Z]{1,2}\d[A-Z\d]?\s?\d[A-Z]{2}$/i,
    phone: /^[\+]?[(]?[0-9]{1,3}[)]?[-\s\.]?[(]?[0-9]{1,4}[)]?[-\s\.]?[0-9]{1,4}[-\s\.]?[0-9]{1,9}$/,
    url: /^(https?:\/\/)?([\da-z\.-]+)\.([a-z\.]{2,6})[\/\w \.-]*\/?$/i,
    currency: /^[$€£¥₹]?\s?-?\d{1,3}(,\d{3})*(\.\d{1,2})?$|^-?\d+(\.\d{1,2})?\s?[$€£¥₹]?$/
};

/**
 * Detect smart type for a single value
 */
export function detectSmartType(value) {
    if (value === null || value === undefined || value === '') return null;

    const str = String(value).trim();

    // A bare number (id, quantity, price) isn't a currency, zip, or phone number,
    // unless it is a whole number long enough to be a full phone number.
    if (str !== '' && !isNaN(Number(str))) {
        return /^\+?\d{10,15}$/.test(str) ? 'phone' : null;
    }

    for (const [type, pattern] of Object.entries(SMART_TYPE_PATTERNS)) {
        if (pattern.test(str)) {
            return type;
        }
    }

    return null;
}

/**
 * Detect smart types for all columns with validation stats
 */
export function detectSmartColumnTypes(data) {
    if (!data || data.length === 0) return {};

    const columns = Object.keys(data[0]);
    const result = {};

    columns.forEach(col => {
        const nonEmptyValues = data
            .map(row => row[col])
            .filter(v => v !== null && v !== undefined && v !== '');

        if (nonEmptyValues.length === 0) {
            result[col] = { smartType: null, validCount: 0, invalidCount: 0, validPercent: 0 };
            return;
        }

        // Check each smart type
        const typeCounts = {};
        nonEmptyValues.forEach(val => {
            const smartType = detectSmartType(val);
            if (smartType) {
                typeCounts[smartType] = (typeCounts[smartType] || 0) + 1;
            }
        });

        // Find dominant type (>50% of values)
        const totalNonEmpty = nonEmptyValues.length;
        let dominantType = null;
        let maxCount = 0;

        for (const [type, count] of Object.entries(typeCounts)) {
            if (count > maxCount && count >= totalNonEmpty * 0.5) {
                maxCount = count;
                dominantType = type;
            }
        }

        if (dominantType) {
            const validCount = typeCounts[dominantType];
            const invalidCount = totalNonEmpty - validCount;
            result[col] = {
                smartType: dominantType,
                validCount,
                invalidCount,
                validPercent: Math.round((validCount / totalNonEmpty) * 100)
            };
        } else {
            result[col] = { smartType: null, validCount: 0, invalidCount: 0, validPercent: 0 };
        }
    });

    return result;
}

// ============================================
// PREMIUM FEATURES - DATA CLEANING
// ============================================

/**
 * Clean a column with specified operation
 */
export function cleanColumn(data, column, operation) {
    return data.map(row => {
        const newRow = { ...row };
        let value = row[column];

        if (value === null || value === undefined) {
            return newRow;
        }

        const strValue = String(value);

        switch (operation) {
            case 'trim':
                newRow[column] = strValue.trim();
                break;
            case 'uppercase':
                newRow[column] = strValue.toUpperCase();
                break;
            case 'lowercase':
                newRow[column] = strValue.toLowerCase();
                break;
            case 'titlecase':
                newRow[column] = strValue
                    .toLowerCase()
                    .split(' ')
                    .map(word => word.charAt(0).toUpperCase() + word.slice(1))
                    .join(' ');
                break;
            case 'removeSpecialChars':
                newRow[column] = strValue.replace(/[^a-zA-Z0-9\s]/g, '');
                break;
            case 'removeNumbers':
                newRow[column] = strValue.replace(/[0-9]/g, '');
                break;
            case 'numbersOnly':
                newRow[column] = strValue.replace(/[^0-9.-]/g, '');
                break;
            default:
                break;
        }

        return newRow;
    });
}

/**
 * Remove duplicate rows from data
 */
export function removeDuplicateRows(data) {
    const seen = new Set();
    return data.filter(row => {
        const key = JSON.stringify(row);
        if (seen.has(key)) {
            return false;
        }
        seen.add(key);
        return true;
    });
}

/**
 * Fill empty values with a specified value
 */
export function fillEmpty(data, column, fillValue) {
    return data.map(row => {
        const newRow = { ...row };
        if (row[column] === null || row[column] === undefined || row[column] === '' ||
            (typeof row[column] === 'string' && row[column].trim() === '')) {
            newRow[column] = fillValue;
        }
        return newRow;
    });
}

// ============================================
// PREMIUM FEATURES - REVERSIBLE CIPHER
// ============================================

const CIPHER_PREFIX = 'ENC:';

/**
 * Encode a value using XOR cipher with a key, then Base64 for CSV safety.
 * The result is prefixed with 'ENC:' so it can be identified during decoding.
 * This is reversible: cipherDecode(cipherEncode(value, key), key) === value.
 * @param {*} value - The value to encode
 * @param {string} key - The secret key
 * @returns {string} The encoded string (or original value if blank/no key)
 */
export function cipherEncode(value, key) {
    if (value === null || value === undefined || value === '') return value;
    if (!key) return value;

    const str = String(value);
    const keyBytes = [...String(key)].map(c => c.charCodeAt(0));

    const xored = [...str].map((c, i) =>
        String.fromCharCode(c.charCodeAt(0) ^ keyBytes[i % keyBytes.length])
    ).join('');

    try {
        const base64 = btoa(unescape(encodeURIComponent(xored)));
        return `${CIPHER_PREFIX}${base64}`;
    } catch (e) {
        return value;
    }
}

/**
 * Decode a value that was encoded with cipherEncode using the same key.
 * If the value doesn't have the 'ENC:' prefix, it is returned unchanged.
 * @param {*} value - The encoded value
 * @param {string} key - The secret key (must match the encoding key)
 * @returns {string} The decoded original value
 */
export function cipherDecode(value, key) {
    if (value === null || value === undefined || value === '') return value;
    if (!key) return value;

    const str = String(value);
    if (!str.startsWith(CIPHER_PREFIX)) return value;

    try {
        const base64 = str.slice(CIPHER_PREFIX.length);
        const xored = decodeURIComponent(escape(atob(base64)));

        const keyBytes = [...String(key)].map(c => c.charCodeAt(0));
        const decoded = [...xored].map((c, i) =>
            String.fromCharCode(c.charCodeAt(0) ^ keyBytes[i % keyBytes.length])
        ).join('');

        return decoded;
    } catch (e) {
        return value;
    }
}

/**
 * Check if a value appears to be cipher-encoded (has the 'ENC:' prefix).
 * @param {*} value
 * @returns {boolean}
 */
export function isCipherEncoded(value) {
    if (value === null || value === undefined || value === '') return false;
    return String(value).startsWith(CIPHER_PREFIX);
}

// ============================================
// PREMIUM FEATURES - PIVOT TABLE
// ============================================

/**
 * Aggregate function implementations
 */
const AGGREGATION_FUNCTIONS = {
    sum: (values) => values.reduce((a, b) => a + b, 0),
    avg: (values) => values.length ? values.reduce((a, b) => a + b, 0) / values.length : 0,
    count: (values) => values.length,
    min: (values) => values.length ? minOf(values) : 0,
    max: (values) => values.length ? maxOf(values) : 0,
    countDistinct: (values) => new Set(values).size
};

/**
 * Create pivot table data
 */
export function createPivotData(data, config) {
    const { rowField, columnField, valueField, aggFunc = 'sum' } = config;

    if (!rowField || !data || data.length === 0) {
        return { rows: [], columns: [], pivotData: {}, totals: {} };
    }

    // Get unique row and column values
    const uniqueRows = [...new Set(data.map(row => row[rowField] ?? '(Empty)'))].sort();
    const uniqueCols = columnField
        ? [...new Set(data.map(row => row[columnField] ?? '(Empty)'))].sort()
        : ['Total'];

    // Build pivot structure
    const pivotData = {};
    const totals = { row: {}, column: {}, grand: 0 };

    uniqueRows.forEach(rowVal => {
        pivotData[rowVal] = {};
        uniqueCols.forEach(colVal => {
            // Filter data for this cell
            const cellData = data.filter(row => {
                const matchRow = (row[rowField] ?? '(Empty)') === rowVal;
                const matchCol = !columnField || (row[columnField] ?? '(Empty)') === colVal;
                return matchRow && matchCol;
            });

            // Get values and aggregate
            const values = cellData
                .map(row => valueField ? row[valueField] : 1)
                .filter(v => v !== null && v !== undefined && v !== '')
                .map(v => isNaN(Number(v)) ? 0 : Number(v));

            const aggregator = AGGREGATION_FUNCTIONS[aggFunc] || AGGREGATION_FUNCTIONS.sum;
            const result = values.length > 0 ? aggregator(values) : 0;
            pivotData[rowVal][colVal] = Math.round(result * 100) / 100;
        });

        // Row total
        const rowValues = Object.values(pivotData[rowVal]);
        totals.row[rowVal] = Math.round(rowValues.reduce((a, b) => a + b, 0) * 100) / 100;
    });

    // Column totals
    uniqueCols.forEach(colVal => {
        const colSum = uniqueRows.reduce((sum, rowVal) => sum + (pivotData[rowVal][colVal] || 0), 0);
        totals.column[colVal] = Math.round(colSum * 100) / 100;
    });

    // Grand total
    totals.grand = Math.round(Object.values(totals.row).reduce((a, b) => a + b, 0) * 100) / 100;

    return {
        rows: uniqueRows,
        columns: uniqueCols,
        pivotData,
        totals
    };
}

/**
 * Apply column combine rules to data.
 * Each rule specifies sourceColumns to join with a delimiter into a new outputName column.
 * If removeSources is true, the source columns are removed from the output.
 * @param {Array} data - Array of row objects
 * @param {Array} rules - Array of { sourceColumns: string[], delimiter: string, outputName: string, removeSources: boolean }
 * @returns {Array} Transformed data with combined columns
 */
export function applyCombineRules(data, rules) {
    if (!data || data.length === 0 || !rules || rules.length === 0) return data;

    const validRules = rules.filter(
        r => r.sourceColumns && r.sourceColumns.length >= 2 && r.outputName
    );
    if (validRules.length === 0) return data;

    return data.map(row => {
        const newRow = { ...row };
        validRules.forEach(rule => {
            const combinedValue = rule.sourceColumns
                .map(col => row[col])
                .filter(v => v !== null && v !== undefined && v !== '')
                .join(rule.delimiter);
            newRow[rule.outputName] = combinedValue;
            if (rule.removeSources) {
                rule.sourceColumns.forEach(col => {
                    delete newRow[col];
                });
            }
        });
        return newRow;
    });
}
