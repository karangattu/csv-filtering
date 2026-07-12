import React, { useCallback } from 'react';
import { Plus, Trash2, Merge } from 'lucide-react';

const DELIMITER_PRESETS = [
    { label: 'Space', value: ' ' },
    { label: 'Comma', value: ',' },
    { label: 'Hyphen', value: '-' },
    { label: 'Underscore', value: '_' },
    { label: 'Pipe', value: '|' },
    { label: 'Tab', value: '\t' },
    { label: 'Custom', value: '__custom__' }
];

export function CombineColumnsSection({ columns, rules, onRulesChange, accentColor = 'blue' }) {
    const addRule = useCallback(() => {
        onRulesChange([
            ...rules,
            {
                id: `rule-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
                sourceColumns: [],
                delimiter: ' ',
                customDelimiter: '',
                outputName: '',
                removeSources: false
            }
        ]);
    }, [rules, onRulesChange]);

    const removeRule = useCallback((id) => {
        onRulesChange(rules.filter(r => r.id !== id));
    }, [rules, onRulesChange]);

    const updateRule = useCallback((id, updates) => {
        onRulesChange(rules.map(r => (r.id === id ? { ...r, ...updates } : r)));
    }, [rules, onRulesChange]);

    const toggleSource = useCallback((ruleId, col) => {
        onRulesChange(rules.map(r => {
            if (r.id !== ruleId) return r;
            if (r.sourceColumns.includes(col)) {
                return { ...r, sourceColumns: r.sourceColumns.filter(c => c !== col) };
            }
            return { ...r, sourceColumns: [...r.sourceColumns, col] };
        }));
    }, [rules, onRulesChange]);

    const getEffectiveDelimiter = (rule) => {
        if (rule.delimiter === '__custom__') return rule.customDelimiter || '';
        return rule.delimiter;
    };

    const accentClasses = {
        blue: {
            selected: 'bg-blue-500 text-white',
            unselected: 'bg-gray-100 dark:bg-gray-700 text-gray-600 dark:text-gray-300 hover:bg-gray-200 dark:hover:bg-gray-600',
            addButton: 'bg-blue-100 dark:bg-blue-900/30 text-blue-700 dark:text-blue-300 hover:bg-blue-200 dark:hover:bg-blue-900/50',
            checkbox: 'text-blue-600 focus:ring-blue-500',
            inputBorder: 'border-gray-200 dark:border-gray-700'
        },
        orange: {
            selected: 'bg-orange-500 text-white',
            unselected: 'bg-gray-100 dark:bg-gray-700 text-gray-600 dark:text-gray-300 hover:bg-gray-200 dark:hover:bg-gray-600',
            addButton: 'bg-orange-100 dark:bg-orange-900/30 text-orange-700 dark:text-orange-300 hover:bg-orange-200 dark:hover:bg-orange-900/50',
            checkbox: 'text-orange-600 focus:ring-orange-500',
            inputBorder: 'border-gray-200 dark:border-gray-700'
        }
    };

    const colors = accentClasses[accentColor] || accentClasses.blue;

    return (
        <div className="space-y-3">
            <div className="flex items-center justify-between">
                <h3 className="font-semibold text-gray-700 dark:text-gray-200 flex items-center gap-2">
                    <Merge size={16} />
                    Combine Columns
                </h3>
                <button
                    onClick={addRule}
                    className={`text-xs px-3 py-1.5 rounded-lg ${colors.addButton} transition-colors flex items-center gap-1`}
                >
                    <Plus size={12} />
                    Add Rule
                </button>
            </div>

            {rules.length === 0 ? (
                <p className="text-sm text-gray-400 dark:text-gray-500 text-center py-4 border border-dashed border-gray-200 dark:border-gray-700 rounded-xl">
                    No combine rules. Click &quot;Add Rule&quot; to merge multiple columns into one using a delimiter.
                </p>
            ) : (
                <div className="space-y-3">
                    {rules.map((rule) => {
                        const isCustom = rule.delimiter === '__custom__';
                        const canCombine = rule.sourceColumns.length >= 2 && rule.outputName;

                        return (
                            <div
                                key={rule.id}
                                className={`border rounded-xl p-3 space-y-3 transition-all ${canCombine
                                    ? 'border-blue-300 dark:border-blue-700 bg-blue-50/50 dark:bg-blue-900/10'
                                    : 'border-gray-200 dark:border-gray-700'
                                }`}
                            >
                                <div>
                                    <label className="text-xs text-gray-500 dark:text-gray-400 block mb-1.5">
                                        Source Columns ({rule.sourceColumns.length} selected{rule.sourceColumns.length < 2 ? ' — select at least 2' : ''})
                                    </label>
                                    <div className="flex flex-wrap gap-1.5 max-h-32 overflow-y-auto">
                                        {columns.map(col => {
                                            const isSelected = rule.sourceColumns.includes(col);
                                            return (
                                                <button
                                                    key={col}
                                                    onClick={() => toggleSource(rule.id, col)}
                                                    className={`text-xs px-2 py-1 rounded-lg transition-colors ${isSelected
                                                        ? colors.selected
                                                        : colors.unselected
                                                    }`}
                                                >
                                                    {col}
                                                </button>
                                            );
                                        })}
                                    </div>
                                </div>

                                <div className="flex flex-wrap items-end gap-3">
                                    <div>
                                        <label className="text-xs text-gray-500 dark:text-gray-400 block mb-1">Delimiter</label>
                                        <select
                                            value={rule.delimiter}
                                            onChange={(e) => updateRule(rule.id, { delimiter: e.target.value })}
                                            className="text-sm border border-gray-200 dark:border-gray-700 rounded-lg px-2 py-1.5 bg-white dark:bg-gray-800 text-gray-700 dark:text-gray-200"
                                        >
                                            {DELIMITER_PRESETS.map(preset => (
                                                <option key={preset.value} value={preset.value}>
                                                    {preset.label}
                                                </option>
                                            ))}
                                        </select>
                                    </div>

                                    {isCustom && (
                                        <div>
                                            <label className="text-xs text-gray-500 dark:text-gray-400 block mb-1">Custom</label>
                                            <input
                                                type="text"
                                                value={rule.customDelimiter}
                                                onChange={(e) => updateRule(rule.id, { customDelimiter: e.target.value })}
                                                placeholder="e.g. - "
                                                className="text-sm border border-gray-200 dark:border-gray-700 rounded-lg px-2 py-1.5 bg-white dark:bg-gray-800 text-gray-700 dark:text-gray-200 w-24"
                                            />
                                        </div>
                                    )}

                                    <div>
                                        <label className="text-xs text-gray-500 dark:text-gray-400 block mb-1">Output Column Name</label>
                                        <input
                                            type="text"
                                            value={rule.outputName}
                                            onChange={(e) => updateRule(rule.id, { outputName: e.target.value })}
                                            placeholder="e.g. full_name"
                                            className="text-sm border border-gray-200 dark:border-gray-700 rounded-lg px-2 py-1.5 bg-white dark:bg-gray-800 text-gray-700 dark:text-gray-200 w-40"
                                        />
                                    </div>

                                    <label className="flex items-center gap-1.5 text-xs text-gray-600 dark:text-gray-400 cursor-pointer pb-1.5">
                                        <input
                                            type="checkbox"
                                            checked={rule.removeSources}
                                            onChange={(e) => updateRule(rule.id, { removeSources: e.target.checked })}
                                            className={`rounded border-gray-300 ${colors.checkbox}`}
                                        />
                                        Remove sources
                                    </label>

                                    <button
                                        onClick={() => removeRule(rule.id)}
                                        className="text-xs px-2 py-1.5 rounded-lg bg-red-100 dark:bg-red-900/30 text-red-700 dark:text-red-300 hover:bg-red-200 dark:hover:bg-red-900/50 transition-colors ml-auto"
                                        aria-label="Remove combine rule"
                                    >
                                        <Trash2 size={14} />
                                    </button>
                                </div>

                                {canCombine && (
                                    <div className="text-xs text-gray-500 dark:text-gray-400 bg-gray-50 dark:bg-gray-900/50 rounded-lg px-3 py-2">
                                        Preview: <span className="font-mono">{rule.sourceColumns.join(` ${getEffectiveDelimiter(rule) || '␣'} `)}</span>
                                        {' → '}
                                        <span className="font-medium text-blue-600 dark:text-blue-400">{rule.outputName}</span>
                                        {rule.removeSources && (
                                            <span className="text-gray-400 dark:text-gray-500 ml-1">(sources removed)</span>
                                        )}
                                    </div>
                                )}
                            </div>
                        );
                    })}
                </div>
            )}
        </div>
    );
}

export function resolveCombineRules(rules) {
    return (rules || []).map(r => ({
        ...r,
        delimiter: r.delimiter === '__custom__' ? (r.customDelimiter || '') : r.delimiter
    })).filter(r => r.sourceColumns && r.sourceColumns.length >= 2 && r.outputName);
}
