import React, { useState, useMemo, useEffect, useRef } from 'react';
import { Search, ArrowUpAZ, ArrowDownZA, Check, X, Filter } from 'lucide-react';

export function ColumnFilterDropdown({
    column,
    distinctValues = [],
    selectedValues = null, // null means all selected / no filter active
    onApply,
    onSort,
    onClose,
    sortDirection = null,
}) {
    const [searchTerm, setSearchTerm] = useState('');
    const [localSelected, setLocalSelected] = useState(() => {
        if (selectedValues instanceof Set) {
            return new Set(selectedValues);
        }
        return new Set(distinctValues.map(d => d.value));
    });

    const dropdownRef = useRef(null);

    useEffect(() => {
        const handleClickOutside = (e) => {
            if (dropdownRef.current && !dropdownRef.current.contains(e.target)) {
                onClose();
            }
        };
        const handleKeyDown = (e) => {
            if (e.key === 'Escape') {
                onClose();
            }
        };
        document.addEventListener('mousedown', handleClickOutside);
        document.addEventListener('keydown', handleKeyDown);
        return () => {
            document.removeEventListener('mousedown', handleClickOutside);
            document.removeEventListener('keydown', handleKeyDown);
        };
    }, [onClose]);

    const filteredDistinctValues = useMemo(() => {
        if (!searchTerm) return distinctValues;
        const term = searchTerm.toLowerCase();
        return distinctValues.filter(item => item.label.toLowerCase().includes(term));
    }, [distinctValues, searchTerm]);

    const isAllSelected = useMemo(() => {
        if (distinctValues.length === 0) return false;
        return distinctValues.every(d => localSelected.has(d.value));
    }, [distinctValues, localSelected]);

    const toggleSelectAll = () => {
        if (isAllSelected) {
            setLocalSelected(new Set());
        } else {
            setLocalSelected(new Set(distinctValues.map(d => d.value)));
        }
    };

    const toggleValue = (val) => {
        setLocalSelected(prev => {
            const next = new Set(prev);
            if (next.has(val)) {
                next.delete(val);
            } else {
                next.add(val);
            }
            return next;
        });
    };

    const handleApply = () => {
        if (localSelected.size === distinctValues.length) {
            onApply(null); // No filter needed if all are selected
        } else {
            onApply(new Set(localSelected));
        }
        onClose();
    };

    const handleClear = () => {
        onApply(null);
        onClose();
    };

    return (
        <div
            ref={dropdownRef}
            onClick={(e) => e.stopPropagation()}
            className="absolute left-0 top-full mt-1.5 w-64 bg-white dark:bg-gray-800 rounded-xl shadow-2xl border border-gray-200 dark:border-gray-700 z-50 p-2.5 text-xs text-gray-800 dark:text-gray-200 animate-in fade-in zoom-in-95 duration-150"
            role="dialog"
            aria-label={`Filter column ${column}`}
        >
            {/* Quick Sort Actions */}
            <div className="flex flex-col gap-1 pb-2 border-b border-gray-100 dark:border-gray-700/60">
                <button
                    type="button"
                    onClick={() => { onSort('asc'); onClose(); }}
                    className={`flex items-center gap-2 px-2 py-1.5 rounded-lg text-left transition-colors ${
                        sortDirection === 'asc'
                            ? 'bg-blue-50 dark:bg-blue-900/30 text-blue-600 dark:text-blue-400 font-semibold'
                            : 'hover:bg-gray-100 dark:hover:bg-gray-700 text-gray-700 dark:text-gray-300'
                    }`}
                >
                    <ArrowUpAZ size={14} className="text-blue-500" />
                    Sort Ascending (A to Z)
                </button>
                <button
                    type="button"
                    onClick={() => { onSort('desc'); onClose(); }}
                    className={`flex items-center gap-2 px-2 py-1.5 rounded-lg text-left transition-colors ${
                        sortDirection === 'desc'
                            ? 'bg-blue-50 dark:bg-blue-900/30 text-blue-600 dark:text-blue-400 font-semibold'
                            : 'hover:bg-gray-100 dark:hover:bg-gray-700 text-gray-700 dark:text-gray-300'
                    }`}
                >
                    <ArrowDownZA size={14} className="text-blue-500" />
                    Sort Descending (Z to A)
                </button>
            </div>

            {/* Search Filter for Values */}
            <div className="py-2">
                <div className="relative">
                    <Search size={13} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-gray-400" />
                    <input
                        type="text"
                        value={searchTerm}
                        onChange={(e) => setSearchTerm(e.target.value)}
                        placeholder="Search values..."
                        className="w-full pl-7 pr-2.5 py-1.5 bg-gray-50 dark:bg-gray-900 border border-gray-200 dark:border-gray-700 rounded-lg text-xs outline-none focus:ring-1 focus:ring-blue-500"
                        aria-label={`Search distinct values in ${column}`}
                    />
                </div>
            </div>

            {/* Select All Toggle */}
            <div className="flex items-center justify-between px-1 py-1 mb-1">
                <label className="flex items-center gap-2 cursor-pointer select-none font-medium">
                    <input
                        type="checkbox"
                        checked={isAllSelected}
                        onChange={toggleSelectAll}
                        className="rounded border-gray-300 text-blue-600 focus:ring-blue-500"
                    />
                    <span>(Select All)</span>
                </label>
                <span className="text-[10px] text-gray-400">
                    {localSelected.size}/{distinctValues.length}
                </span>
            </div>

            {/* Distinct Values List */}
            <div className="max-h-40 overflow-y-auto space-y-0.5 border border-gray-100 dark:border-gray-700/60 rounded-lg p-1 bg-gray-50/50 dark:bg-gray-900/30">
                {filteredDistinctValues.map(item => {
                    const isChecked = localSelected.has(item.value);
                    return (
                        <label
                            key={String(item.value)}
                            className="flex items-center justify-between px-2 py-1 hover:bg-gray-100 dark:hover:bg-gray-700/60 rounded cursor-pointer select-none group"
                        >
                            <div className="flex items-center gap-2 min-w-0 pr-2">
                                <input
                                    type="checkbox"
                                    checked={isChecked}
                                    onChange={() => toggleValue(item.value)}
                                    className="rounded border-gray-300 text-blue-600 focus:ring-blue-500 flex-shrink-0"
                                />
                                <span className="truncate" title={item.label}>
                                    {item.label}
                                </span>
                            </div>
                            <span className="text-[10px] text-gray-400 group-hover:text-gray-600 dark:group-hover:text-gray-300 font-mono">
                                {item.count}
                            </span>
                        </label>
                    );
                })}
                {filteredDistinctValues.length === 0 && (
                    <div className="text-center py-2 text-[11px] text-gray-400">
                        No values found
                    </div>
                )}
            </div>

            {/* Footer Buttons */}
            <div className="flex items-center justify-between pt-2.5 mt-2 border-t border-gray-100 dark:border-gray-700/60 gap-2">
                <button
                    type="button"
                    onClick={handleClear}
                    className="px-2.5 py-1 text-gray-500 hover:text-gray-700 dark:hover:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-700 rounded transition-colors"
                >
                    Clear Filter
                </button>
                <button
                    type="button"
                    onClick={handleApply}
                    className="px-3 py-1 bg-blue-600 hover:bg-blue-700 text-white font-medium rounded-lg shadow-sm transition-colors flex items-center gap-1"
                >
                    <Check size={12} />
                    Apply
                </button>
            </div>
        </div>
    );
}
