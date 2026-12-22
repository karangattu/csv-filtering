import React, { useState, useRef, useEffect } from 'react';
import { X, Plus, Link, Pencil, Trash2 } from 'lucide-react';

export function TableManager({ tables, activeTable, onSelectTable, onRemoveTable, onRenameTable, onAddTable, onOpenJoinConfig, onClearAll }) {
    const tableNames = Object.keys(tables);
    const [editingName, setEditingName] = useState(null);
    const [draft, setDraft] = useState('');
    const inputRef = useRef(null);

    useEffect(() => {
        if (editingName !== null) {
            inputRef.current?.focus();
            inputRef.current?.select();
        }
    }, [editingName]);

    if (tableNames.length === 0) return null;

    const startEditing = (name) => {
        setEditingName(name);
        setDraft(name);
    };

    const commitEditing = () => {
        if (editingName !== null && draft.trim() && draft.trim() !== editingName) {
            onRenameTable?.(editingName, draft);
        }
        setEditingName(null);
    };

    const cancelEditing = () => {
        setEditingName(null);
    };

    return (
        <div className="bg-white dark:bg-gray-800 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-gray-200 dark:border-gray-700 px-4 py-3 transition-colors" role="region" aria-label="Loaded tables management">
            <div className="flex flex-wrap gap-2" role="tablist" aria-label="Table selection">
                {tableNames.map(name => (
                    <div
                        key={name}
                        className={`flex items-center gap-2 px-3 py-1.5 rounded-lg border cursor-pointer transition-all ${activeTable === name
                            ? 'bg-blue-50 dark:bg-blue-900/30 border-blue-300 dark:border-blue-600 text-blue-700 dark:text-blue-300'
                            : 'bg-gray-50 dark:bg-gray-700 border-gray-200 dark:border-gray-600 text-gray-700 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-600'
                            }`}
                        role="tab"
                        aria-selected={activeTable === name}
                        tabIndex={activeTable === name ? 0 : -1}
                    >
                        {editingName === name ? (
                            <input
                                ref={inputRef}
                                value={draft}
                                onChange={(e) => setDraft(e.target.value)}
                                onBlur={commitEditing}
                                onKeyDown={(e) => {
                                    if (e.key === 'Enter') {
                                        e.preventDefault();
                                        commitEditing();
                                    } else if (e.key === 'Escape') {
                                        e.preventDefault();
                                        cancelEditing();
                                    }
                                }}
                                onClick={(e) => e.stopPropagation()}
                                className="font-medium text-sm bg-white dark:bg-gray-900 border border-blue-400 dark:border-blue-500 rounded px-1.5 py-0.5 w-36 text-gray-800 dark:text-gray-100 focus:outline-none focus:ring-2 focus:ring-blue-400"
                                aria-label={`Rename table ${name}`}
                            />
                        ) : (
                            <button
                                onClick={() => onSelectTable(name)}
                                onDoubleClick={() => startEditing(name)}
                                className="flex items-center gap-2"
                                aria-label={`Select table ${name}`}
                                title={`${name} (double-click to rename)`}
                            >
                                <span className="font-medium text-sm">{name}</span>
                                <span className="text-xs text-gray-500 dark:text-gray-400">
                                    ({tables[name].data.length.toLocaleString()} rows)
                                </span>
                            </button>
                        )}
                        {editingName !== name && (
                            <button
                                onClick={(e) => { e.stopPropagation(); startEditing(name); }}
                                className="p-0.5 text-gray-400 hover:text-blue-500 hover:bg-blue-50 dark:hover:bg-blue-900/30 rounded transition-colors"
                                title={`Rename ${name}`}
                                aria-label={`Rename table ${name}`}
                            >
                                <Pencil size={12} aria-hidden="true" />
                            </button>
                        )}
                        {tableNames.length > 1 && (
                            <button
                                onClick={(e) => { e.stopPropagation(); onRemoveTable(name); }}
                                className="p-0.5 text-gray-400 hover:text-red-500 hover:bg-red-50 dark:hover:bg-red-900/30 rounded transition-colors"
                                title={`Remove ${name}`}
                                aria-label={`Remove table ${name}`}
                            >
                                <X size={14} aria-hidden="true" />
                            </button>
                        )}
                    </div>
                ))}
            </div>
            <div className="flex flex-wrap items-center gap-2">
                {tableNames.length >= 2 && (
                    <button
                        type="button"
                        onClick={onOpenJoinConfig}
                        className="flex items-center gap-1 text-xs font-medium text-blue-600 dark:text-blue-400 bg-blue-50 dark:bg-blue-900/30 px-2 py-1 rounded hover:bg-blue-100 dark:hover:bg-blue-900/50 transition-colors"
                        aria-label="Configure joins between tables"
                    >
                        <Link size={12} aria-hidden="true" />
                        Configure Joins
                    </button>
                )}
                <button
                    type="button"
                    onClick={onAddTable}
                    className="flex items-center gap-1 text-xs font-medium text-gray-600 dark:text-gray-300 bg-gray-100 dark:bg-gray-700 px-2 py-1 rounded hover:bg-gray-200 dark:hover:bg-gray-600 transition-colors"
                    aria-label="Add another table"
                >
                    <Plus size={12} aria-hidden="true" />
                    Add Table
                </button>
                <button
                    type="button"
                    onClick={onClearAll}
                    className="flex items-center gap-1 text-xs font-medium text-gray-500 dark:text-gray-400 px-2 py-1.5 rounded hover:bg-gray-100 dark:hover:bg-gray-700 transition-colors"
                >
                    <Trash2 size={12} aria-hidden="true" />
                    Clear all tables
                </button>
            </div>
        </div>
    );
}
