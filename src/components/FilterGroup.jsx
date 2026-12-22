import React from 'react';
import { FilterCondition } from './FilterCondition';
import { Plus, Trash2 } from 'lucide-react';
import { cn } from '../lib/utils';

export function FilterGroup({ node, columns, types, addCondition, addGroup, removeNode, updateNode, columnUniqueValues = {}, depth = 0 }) {
    const isRoot = depth === 0;

    return (
        <div className={cn(
            "flex flex-col gap-2",
            !isRoot && "ml-8 p-4 border-l-2 border-blue-200 dark:border-blue-800 bg-gray-50/50 dark:bg-gray-900/40 rounded-r-lg my-2"
        )}>
            <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
                {/* Logic Toggle: only matters once there are two things to combine */}
                {node.children.length > 1 && (
                <div className="flex items-center gap-2 text-sm text-gray-600 dark:text-gray-300">
                Show rows matching
                <div className="flex items-center bg-gray-200 dark:bg-gray-700 rounded p-1 text-xs font-semibold">
                    <button
                        className={cn("px-3 py-1 rounded transition-all", node.logic === 'AND' ? "bg-blue-600 text-white shadow-sm" : "text-gray-600 dark:text-gray-400 hover:text-blue-600 dark:hover:text-blue-400")}
                        onClick={() => updateNode(node.id, { logic: 'AND' })}
                        aria-pressed={node.logic === 'AND'}
                    >
                        all
                    </button>
                    <button
                        className={cn("px-3 py-1 rounded transition-all", node.logic === 'OR' ? "bg-blue-600 text-white shadow-sm" : "text-gray-600 dark:text-gray-400 hover:text-blue-600 dark:hover:text-blue-400")}
                        onClick={() => updateNode(node.id, { logic: 'OR' })}
                        aria-pressed={node.logic === 'OR'}
                    >
                        any
                    </button>
                </div>
                of these
                </div>
                )}

                {/* Action Buttons */}
                <div className="flex items-center gap-2">
                    <button
                        onClick={() => addCondition(node.id)}
                        className="flex items-center gap-1 text-xs font-medium text-gray-600 dark:text-gray-300 bg-white dark:bg-gray-800 border border-gray-300 dark:border-gray-600 px-2 py-1 rounded hover:bg-gray-50 dark:hover:bg-gray-700 hover:text-blue-600 dark:hover:text-blue-400 transition-colors shadow-sm"
                    >
                        <Plus size={14} aria-hidden="true" /> Add condition
                    </button>
                    <button
                        onClick={() => addGroup(node.id)}
                        title="Combine conditions, such as: region is North AND (status is Shipped OR Returned)"
                        className="flex items-center gap-1 text-xs font-medium text-gray-600 dark:text-gray-300 bg-white dark:bg-gray-800 border border-gray-300 dark:border-gray-600 px-2 py-1 rounded hover:bg-gray-50 dark:hover:bg-gray-700 hover:text-blue-600 dark:hover:text-blue-400 transition-colors shadow-sm"
                    >
                        <Plus size={14} aria-hidden="true" /> Add group
                    </button>
                </div>

                {!isRoot && (
                    <button
                        onClick={() => removeNode(node.id)}
                        className="ml-auto p-1 text-gray-400 dark:text-gray-500 hover:text-red-500 hover:bg-red-50 dark:hover:bg-red-900/30 rounded transition-colors"
                        title="Remove group"
                        aria-label="Remove group"
                    >
                        <Trash2 size={16} />
                    </button>
                )}
            </div>

            {/* Children */}
            <div className={cn("flex flex-col", isRoot && node.children.length === 0 && "hidden")}>
                {!isRoot && node.children.length === 0 && (
                    <div className="text-sm text-gray-500 dark:text-gray-400 py-2">This group is empty. Add a condition to use it.</div>
                )}
                {node.children.map((child, index) => (
                    <React.Fragment key={child.id}>
                        {/* Visual connector (optional) */}
                        {child.type === 'group' ? (
                            <FilterGroup
                                node={child}
                                columns={columns}
                                types={types}
                                addCondition={addCondition}
                                addGroup={addGroup}
                                removeNode={removeNode}
                                updateNode={updateNode}
                                columnUniqueValues={columnUniqueValues}
                                depth={depth + 1}
                            />
                        ) : (
                            <FilterCondition
                                node={child}
                                columns={columns}
                                types={types}
                                updateNode={updateNode}
                                removeNode={removeNode}
                                columnUniqueValues={columnUniqueValues}
                            />
                        )}
                        {/* Logic Label between items */}
                        {index < node.children.length - 1 && (
                            <div className="ml-4 text-xs font-bold text-gray-500 dark:text-gray-400 py-0.5">
                                {node.logic === 'AND' ? 'and' : 'or'}
                            </div>
                        )}
                    </React.Fragment>
                ))}
            </div>
        </div>
    );
}
