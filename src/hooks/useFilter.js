import { useState, useCallback } from 'react';

const generateId = () => Math.random().toString(36).substr(2, 9);

export function useFilter(initialData) {
    const [filterTree, setFilterTree] = useState({
        id: generateId(),
        type: 'group',
        logic: 'AND',
        children: []
    });

    const addCondition = (parentId) => {
        const newCondition = {
            id: generateId(),
            type: 'condition',
            field: '',
            operator: 'is',
            value: ''
        };

        setFilterTree(prev => insertNode(prev, parentId, newCondition));
    };

    const addGroup = (parentId) => {
        const newGroup = {
            id: generateId(),
            type: 'group',
            logic: 'AND',
            children: []
        };
        setFilterTree(prev => insertNode(prev, parentId, newGroup));
    };

    const removeNode = (nodeId) => {
        setFilterTree(prev => deleteNode(prev, nodeId));
    };

    const updateNode = (nodeId, updates) => {
        setFilterTree(prev => modifyNode(prev, nodeId, updates));
    };

    /**
     * Narrows results to one field, replacing any top-level conditions on it.
     * Used by "click to filter" in the overview and charts.
     */
    const setFieldFilter = useCallback((field, conditions) => {
        setFilterTree(prev => withFieldFilter(prev, field, conditions));
    }, []);

    const clearFilters = useCallback(() => {
        setFilterTree(prev => ({ ...prev, logic: 'AND', children: [] }));
    }, []);

    return {
        filterTree,
        setFieldFilter,
        clearFilters,
        addCondition,
        addGroup,
        removeNode,
        updateNode,
        setFilterTree
    };
}

export function withFieldFilter(root, field, conditions) {
    const added = conditions.map(({ operator, value = '' }) => ({
        id: generateId(),
        type: 'condition',
        field,
        operator,
        value
    }));
    const kept = root.children.filter(child => child.type === 'group' || child.field !== field);

    // Under OR, appending would widen the results, so nest the existing conditions.
    const existing = root.logic === 'OR' && kept.length > 1
        ? [{ id: generateId(), type: 'group', logic: 'OR', children: kept }]
        : kept;
    return { ...root, logic: 'AND', children: [...existing, ...added] };
}

// Helpers for recursive immutable updates
function insertNode(root, parentId, newNode) {
    if (root.id === parentId && root.type === 'group') {
        return { ...root, children: [...root.children, newNode] };
    }
    if (root.children) {
        return {
            ...root,
            children: root.children.map(child => insertNode(child, parentId, newNode))
        };
    }
    return root;
}

function deleteNode(root, nodeId) {
    if (root.children) {
        return {
            ...root,
            children: root.children
                .filter(child => child.id !== nodeId)
                .map(child => deleteNode(child, nodeId))
        };
    }
    return root;
}

function modifyNode(root, nodeId, updates) {
    if (root.id === nodeId) {
        return { ...root, ...updates };
    }
    if (root.children) {
        return {
            ...root,
            children: root.children.map(child => modifyNode(child, nodeId, updates))
        };
    }
    return root;
}
