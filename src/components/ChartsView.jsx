import React, { useMemo, useState } from 'react';
import {
    BarChart, Bar, LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, LabelList, ResponsiveContainer
} from 'recharts';
import { Table as TableIcon, BarChart3 } from 'lucide-react';
import { buildChartData, getMeasureColumns, suggestCharts } from '../lib/chartData';

const THEME_COLORS = {
    light: { series: '#257de0', text: '#4b5563', strong: '#1f2937', grid: '#e5e7eb', surface: '#ffffff' },
    dark: { series: '#338ced', text: '#9ca3af', strong: '#f3f4f6', grid: '#374151', surface: '#1f2937' },
};
const AGG_LABELS = { sum: 'Total', avg: 'Average' };
const BAR_ROW_HEIGHT = 36;

const compactNumber = new Intl.NumberFormat('en-US', { notation: 'compact', maximumFractionDigits: 1 });

function formatTick(value) {
    return Math.abs(value) >= 10000 ? compactNumber.format(value) : value.toLocaleString();
}

function truncateLabel(label) {
    const text = String(label);
    return text.length > 20 ? `${text.slice(0, 19)}…` : text;
}

function ChartTooltip({ active, payload, measureLabel }) {
    const point = payload?.[0]?.payload;
    if (!active || !point) return null;
    return (
        <div className="bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-700 rounded-lg shadow-lg px-3 py-2 text-sm">
            <div className="font-medium text-gray-900 dark:text-gray-100">{point.label}</div>
            <div className="text-gray-600 dark:text-gray-300">
                {measureLabel}: {point.value?.toLocaleString() ?? 'no data'}
            </div>
            {measureLabel !== 'Rows' && (
                <div className="text-gray-500 dark:text-gray-400">{point.rows.toLocaleString()} rows</div>
            )}
        </div>
    );
}

function Select({ label, value, onChange, children }) {
    return (
        <label className="text-sm text-gray-600 dark:text-gray-300 min-w-0">
            <span className="block mb-1">{label}</span>
            <select
                aria-label={label}
                value={value}
                onChange={(e) => onChange(e.target.value)}
                className="w-full sm:w-56 border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-700 text-gray-800 dark:text-gray-100 rounded-lg px-3 py-2 text-sm"
            >
                {children}
            </select>
        </label>
    );
}

export function ChartsView({ data, columns, types, theme = 'light', onFilter }) {
    const [selection, setSelection] = useState(null);
    const [showTable, setShowTable] = useState(false);

    const measures = useMemo(() => getMeasureColumns(columns, types), [columns, types]);
    const suggestions = useMemo(() => suggestCharts(data, columns, types), [data, columns, types]);

    // Fall back to the best suggestion until the user picks, or when their pick no longer exists.
    const isValid = selection
        && columns.includes(selection.groupBy)
        && (!selection.measure || measures.includes(selection.measure));
    const { groupBy, agg, measure } = isValid
        ? selection
        : suggestions[0] || { groupBy: columns[0] || '', agg: 'count', measure: '' };

    const chart = useMemo(
        () => buildChartData(data, { groupBy, groupType: types[groupBy], agg, measure }),
        [data, groupBy, types, agg, measure]
    );

    const update = (changes) => setSelection({ groupBy, agg, measure, ...changes });

    if (!data || data.length === 0 || columns.length === 0) {
        return (
            <div className="p-10 text-center text-gray-500 bg-white dark:bg-gray-800 rounded-xl border border-gray-200 dark:border-gray-700">
                There are no rows to chart.
            </div>
        );
    }

    const colors = THEME_COLORS[theme] || THEME_COLORS.light;
    const measureLabel = agg === 'count' ? 'Rows' : `${AGG_LABELS[agg]} ${measure}`;
    const title = `${measureLabel} by ${groupBy}${chart.unit ? ` (per ${chart.unit})` : ''}`;
    const handleSelect = (point) => {
        if (point?.conditions) onFilter?.(groupBy, point.conditions);
    };

    return (
        <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-200 dark:border-gray-700 p-4 sm:p-6 space-y-5">
            {suggestions.length > 0 && (
                <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm text-gray-500 dark:text-gray-400 mr-1">Try:</span>
                    {suggestions.map((suggestion) => {
                        const isActive = suggestion.groupBy === groupBy && suggestion.agg === agg && suggestion.measure === measure;
                        return (
                            <button
                                key={suggestion.label}
                                type="button"
                                aria-pressed={isActive}
                                onClick={() => setSelection(suggestion)}
                                className={`text-sm px-3 py-1.5 rounded-full border transition-colors ${isActive
                                    ? 'bg-blue-50 border-blue-300 text-blue-700 dark:bg-blue-900/40 dark:border-blue-700 dark:text-blue-200'
                                    : 'border-gray-300 text-gray-700 dark:border-gray-600 dark:text-gray-200 hover:bg-gray-50 dark:hover:bg-gray-700'
                                    }`}
                            >
                                {suggestion.label}
                            </button>
                        );
                    })}
                </div>
            )}

            <div className="flex flex-wrap items-end gap-3">
                <Select
                    label="Show"
                    value={agg === 'count' ? 'count' : `${agg}:${measure}`}
                    onChange={(value) => {
                        const split = value.indexOf(':');
                        update(split === -1
                            ? { agg: 'count', measure: '' }
                            : { agg: value.slice(0, split), measure: value.slice(split + 1) });
                    }}
                >
                    <option value="count">Number of rows</option>
                    {measures.map((col) => (
                        <React.Fragment key={col}>
                            <option value={`sum:${col}`}>Total {col}</option>
                            <option value={`avg:${col}`}>Average {col}</option>
                        </React.Fragment>
                    ))}
                </Select>
                <Select label="For each" value={groupBy} onChange={(value) => update({ groupBy: value })}>
                    {columns.map((col) => <option key={col} value={col}>{col}</option>)}
                </Select>
                <button
                    type="button"
                    onClick={() => setShowTable((shown) => !shown)}
                    className="sm:ml-auto flex items-center gap-2 px-3 py-2 text-sm font-medium border border-gray-300 dark:border-gray-600 rounded-lg text-gray-700 dark:text-gray-200 hover:bg-gray-50 dark:hover:bg-gray-700 transition-colors"
                >
                    {showTable ? <BarChart3 size={16} aria-hidden="true" /> : <TableIcon size={16} aria-hidden="true" />}
                    {showTable ? 'Show as chart' : 'Show as numbers'}
                </button>
            </div>

            <div>
                <h3 className="text-base font-semibold text-gray-800 dark:text-gray-100">{title}</h3>
                <p className="text-sm text-gray-500 dark:text-gray-400">
                    Select a {showTable ? 'row' : chart.kind === 'line' ? 'point' : 'bar'} to filter your data to it.
                    {chart.skipped > 0 && ` ${chart.skipped.toLocaleString()} rows without a usable ${groupBy} are left out.`}
                </p>
            </div>

            {chart.points.length === 0 ? (
                <p className="py-10 text-center text-gray-500 dark:text-gray-400">
                    {groupBy} has no values to chart. Choose another column.
                </p>
            ) : showTable ? (
                <div className="max-h-[28rem] overflow-auto">
                    <table className="w-full text-sm">
                        <thead>
                            <tr className="text-left text-gray-500 dark:text-gray-400 border-b border-gray-200 dark:border-gray-700">
                                <th className="py-2 pr-4 font-medium">{groupBy}</th>
                                <th className="py-2 pr-4 font-medium text-right">{measureLabel}</th>
                                {agg !== 'count' && <th className="py-2 font-medium text-right">Rows</th>}
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-gray-100 dark:divide-gray-700">
                            {chart.points.map((point) => (
                                <tr key={point.label} className="text-gray-800 dark:text-gray-100">
                                    <td className="py-2 pr-4">
                                        {point.conditions ? (
                                            <button type="button" onClick={() => handleSelect(point)} className="text-left hover:underline">
                                                {point.label}
                                            </button>
                                        ) : point.label}
                                    </td>
                                    <td className="py-2 pr-4 text-right tabular-nums">{point.value?.toLocaleString() ?? '–'}</td>
                                    {agg !== 'count' && <td className="py-2 text-right tabular-nums">{point.rows.toLocaleString()}</td>}
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
            ) : chart.kind === 'line' ? (
                <ResponsiveContainer width="100%" height={340}>
                    <LineChart
                        data={chart.points}
                        margin={{ top: 10, right: 24, bottom: 4, left: 4 }}
                        onClick={(state) => handleSelect(chart.points[Number(state?.activeTooltipIndex)])}
                        className="cursor-pointer"
                    >
                        <CartesianGrid vertical={false} stroke={colors.grid} />
                        <XAxis dataKey="label" tick={{ fill: colors.text, fontSize: 12 }} tickLine={false} axisLine={{ stroke: colors.grid }} minTickGap={24} />
                        <YAxis tickFormatter={formatTick} allowDecimals={agg !== 'count'} tick={{ fill: colors.text, fontSize: 12 }} tickLine={false} axisLine={false} width={56} />
                        <Tooltip content={<ChartTooltip measureLabel={measureLabel} />} cursor={{ stroke: colors.text, strokeWidth: 1 }} />
                        <Line
                            dataKey="value"
                            stroke={colors.series}
                            strokeWidth={2}
                            dot={chart.points.length <= 31 ? { r: 4, fill: colors.series, stroke: colors.surface, strokeWidth: 2 } : false}
                            activeDot={{ r: 6, fill: colors.series, stroke: colors.surface, strokeWidth: 2 }}
                            isAnimationActive={false}
                        />
                    </LineChart>
                </ResponsiveContainer>
            ) : (
                <ResponsiveContainer width="100%" height={chart.points.length * BAR_ROW_HEIGHT + 16}>
                    <BarChart data={chart.points} layout="vertical" margin={{ top: 4, right: 72, bottom: 4, left: 4 }}>
                        <XAxis type="number" hide />
                        <YAxis type="category" dataKey="label" width={150} interval={0} tickFormatter={truncateLabel} tick={{ fill: colors.text, fontSize: 13 }} tickLine={false} axisLine={{ stroke: colors.grid }} />
                        <Tooltip content={<ChartTooltip measureLabel={measureLabel} />} cursor={{ fill: colors.grid, opacity: 0.4 }} />
                        <Bar
                            dataKey="value"
                            fill={colors.series}
                            barSize={20}
                            radius={[0, 4, 4, 0]}
                            isAnimationActive={false}
                            onClick={(entry) => handleSelect(entry?.payload)}
                            className="cursor-pointer"
                        >
                            <LabelList dataKey="value" position="right" formatter={(value) => value?.toLocaleString()} fill={colors.strong} fontSize={13} />
                        </Bar>
                    </BarChart>
                </ResponsiveContainer>
            )}
        </div>
    );
}
