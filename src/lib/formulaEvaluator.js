import { parseFlexibleDateParts } from './utils';

const TOKEN_TYPES = {
    NUMBER: 'NUMBER',
    STRING: 'STRING',
    IDENTIFIER: 'IDENTIFIER',
    COLUMN: 'COLUMN',
    OPERATOR: 'OPERATOR',
    PUNCTUATION: 'PUNCTUATION',
};

export function tokenize(input) {
    const tokens = [];
    let i = 0;
    const len = input.length;

    while (i < len) {
        const char = input[i];

        if (/\s/.test(char)) {
            i++;
            continue;
        }

        if (char === '[') {
            const end = input.indexOf(']', i);
            if (end === -1) {
                throw new Error(`Unclosed column reference starting at position ${i + 1}`);
            }
            tokens.push({
                type: TOKEN_TYPES.COLUMN,
                value: input.slice(i + 1, end),
            });
            i = end + 1;
            continue;
        }

        if (char === '"' || char === "'") {
            const quote = char;
            let str = '';
            i++;
            while (i < len && input[i] !== quote) {
                if (input[i] === '\\' && i + 1 < len) {
                    str += input[i + 1];
                    i += 2;
                } else {
                    str += input[i];
                    i++;
                }
            }
            if (i >= len) {
                throw new Error(`Unclosed string literal starting with ${quote}`);
            }
            tokens.push({
                type: TOKEN_TYPES.STRING,
                value: str,
            });
            i++;
            continue;
        }

        if (/[0-9]/.test(char) || (char === '.' && /[0-9]/.test(input[i + 1] || ''))) {
            let numStr = '';
            while (i < len && /[0-9.]/.test(input[i])) {
                numStr += input[i];
                i++;
            }
            tokens.push({
                type: TOKEN_TYPES.NUMBER,
                value: Number(numStr),
            });
            continue;
        }

        const twoCharOp = input.slice(i, i + 2);
        if (['==', '!=', '<>', '<=', '>='].includes(twoCharOp)) {
            tokens.push({
                type: TOKEN_TYPES.OPERATOR,
                value: twoCharOp === '<>' ? '!=' : twoCharOp,
            });
            i += 2;
            continue;
        }

        if (['+', '-', '*', '/', '%', '^', '=', '>', '<'].includes(char)) {
            tokens.push({
                type: TOKEN_TYPES.OPERATOR,
                value: char === '=' ? '==' : char,
            });
            i++;
            continue;
        }

        if (['(', ')', ','].includes(char)) {
            tokens.push({
                type: TOKEN_TYPES.PUNCTUATION,
                value: char,
            });
            i++;
            continue;
        }

        if (/[a-zA-Z_]/.test(char)) {
            let ident = '';
            while (i < len && /[a-zA-Z0-9_]/.test(input[i])) {
                ident += input[i];
                i++;
            }
            tokens.push({
                type: TOKEN_TYPES.IDENTIFIER,
                value: ident.toUpperCase(),
            });
            continue;
        }

        throw new Error(`Unexpected character '${char}' at position ${i + 1}`);
    }

    return tokens;
}

export function parseFormula(formula) {
    const tokens = tokenize(formula);
    let current = 0;

    function peek() {
        return tokens[current];
    }

    function consume(expectedType, expectedValue) {
        const token = tokens[current];
        if (!token) {
            throw new Error('Unexpected end of formula');
        }
        if (expectedType && token.type !== expectedType) {
            throw new Error(`Expected token type ${expectedType} but got ${token.type}`);
        }
        if (expectedValue !== undefined && token.value !== expectedValue) {
            throw new Error(`Expected '${expectedValue}' but got '${token.value}'`);
        }
        current++;
        return token;
    }

    function parseExpression() {
        return parseComparison();
    }

    function parseComparison() {
        let left = parseAdditive();

        while (
            peek() &&
            peek().type === TOKEN_TYPES.OPERATOR &&
            ['==', '!=', '>', '<', '>=', '<='].includes(peek().value)
        ) {
            const op = consume().value;
            const right = parseAdditive();
            left = { type: 'BinaryExpression', operator: op, left, right };
        }

        return left;
    }

    function parseAdditive() {
        let left = parseMultiplicative();

        while (
            peek() &&
            peek().type === TOKEN_TYPES.OPERATOR &&
            ['+', '-'].includes(peek().value)
        ) {
            const op = consume().value;
            const right = parseMultiplicative();
            left = { type: 'BinaryExpression', operator: op, left, right };
        }

        return left;
    }

    function parseMultiplicative() {
        let left = parsePower();

        while (
            peek() &&
            peek().type === TOKEN_TYPES.OPERATOR &&
            ['*', '/', '%'].includes(peek().value)
        ) {
            const op = consume().value;
            const right = parsePower();
            left = { type: 'BinaryExpression', operator: op, left, right };
        }

        return left;
    }

    function parsePower() {
        let left = parseUnary();

        while (
            peek() &&
            peek().type === TOKEN_TYPES.OPERATOR &&
            peek().value === '^'
        ) {
            const op = consume().value;
            const right = parseUnary();
            left = { type: 'BinaryExpression', operator: op, left, right };
        }

        return left;
    }

    function parseUnary() {
        if (
            peek() &&
            peek().type === TOKEN_TYPES.OPERATOR &&
            ['+', '-'].includes(peek().value)
        ) {
            const op = consume().value;
            const argument = parsePrimary();
            return { type: 'UnaryExpression', operator: op, argument };
        }
        return parsePrimary();
    }

    function parsePrimary() {
        const token = peek();
        if (!token) {
            throw new Error('Unexpected end of formula');
        }

        if (token.type === TOKEN_TYPES.NUMBER) {
            consume();
            return { type: 'Literal', value: token.value };
        }

        if (token.type === TOKEN_TYPES.STRING) {
            consume();
            return { type: 'Literal', value: token.value };
        }

        if (token.type === TOKEN_TYPES.COLUMN) {
            consume();
            return { type: 'ColumnReference', name: token.value };
        }

        if (token.type === TOKEN_TYPES.IDENTIFIER) {
            const name = token.value;
            consume();

            if (name === 'TRUE') return { type: 'Literal', value: true };
            if (name === 'FALSE') return { type: 'Literal', value: false };
            if (name === 'NULL') return { type: 'Literal', value: null };

            if (peek() && peek().type === TOKEN_TYPES.PUNCTUATION && peek().value === '(') {
                consume(TOKEN_TYPES.PUNCTUATION, '(');
                const args = [];
                if (peek() && !(peek().type === TOKEN_TYPES.PUNCTUATION && peek().value === ')')) {
                    args.push(parseExpression());
                    while (peek() && peek().type === TOKEN_TYPES.PUNCTUATION && peek().value === ',') {
                        consume(TOKEN_TYPES.PUNCTUATION, ',');
                        args.push(parseExpression());
                    }
                }
                consume(TOKEN_TYPES.PUNCTUATION, ')');
                return { type: 'CallExpression', callee: name, arguments: args };
            }

            return { type: 'ColumnReference', name: token.value };
        }

        if (token.type === TOKEN_TYPES.PUNCTUATION && token.value === '(') {
            consume(TOKEN_TYPES.PUNCTUATION, '(');
            const expr = parseExpression();
            consume(TOKEN_TYPES.PUNCTUATION, ')');
            return expr;
        }

        throw new Error(`Unexpected token '${token.value}'`);
    }

    const ast = parseExpression();
    if (current < tokens.length) {
        throw new Error(`Extra unexpected token '${tokens[current].value}'`);
    }
    return ast;
}

const BUILTIN_FUNCTIONS = {
    IF: (cond, trueVal, falseVal) => (cond ? trueVal : falseVal),
    AND: (...args) => args.every(Boolean),
    OR: (...args) => args.some(Boolean),
    NOT: (arg) => !arg,

    CONCAT: (...args) => args.map(a => (a === null || a === undefined ? '' : String(a))).join(''),
    UPPER: (str) => (str === null || str === undefined ? '' : String(str).toUpperCase()),
    LOWER: (str) => (str === null || str === undefined ? '' : String(str).toLowerCase()),
    TRIM: (str) => (str === null || str === undefined ? '' : String(str).trim()),
    LEN: (str) => (str === null || str === undefined ? 0 : String(str).length),
    LENGTH: (str) => (str === null || str === undefined ? 0 : String(str).length),
    SUBSTRING: (str, start, len) => {
        if (str === null || str === undefined) return '';
        const s = String(str);
        const st = Math.max(0, Number(start) - 1);
        if (len !== undefined) {
            return s.substr(st, Number(len));
        }
        return s.slice(st);
    },
    SUBSTR: (str, start, len) => BUILTIN_FUNCTIONS.SUBSTRING(str, start, len),
    REPLACE: (str, search, replacement) => {
        if (str === null || str === undefined) return '';
        return String(str).split(String(search)).join(String(replacement ?? ''));
    },

    ROUND: (num, decimals = 0) => {
        const n = Number(num);
        if (isNaN(n)) return null;
        const factor = Math.pow(10, Math.max(0, Number(decimals)));
        return Math.round(n * factor) / factor;
    },
    FLOOR: (num) => (isNaN(Number(num)) ? null : Math.floor(Number(num))),
    CEIL: (num) => (isNaN(Number(num)) ? null : Math.ceil(Number(num))),
    ABS: (num) => (isNaN(Number(num)) ? null : Math.abs(Number(num))),
    SQRT: (num) => (isNaN(Number(num)) ? null : Math.sqrt(Number(num))),
    POWER: (base, exp) => (isNaN(Number(base)) || isNaN(Number(exp)) ? null : Math.pow(Number(base), Number(exp))),
    MIN: (...args) => {
        const nums = args.map(Number).filter(n => !isNaN(n));
        return nums.length > 0 ? Math.min(...nums) : null;
    },
    MAX: (...args) => {
        const nums = args.map(Number).filter(n => !isNaN(n));
        return nums.length > 0 ? Math.max(...nums) : null;
    },

    YEAR: (dateVal) => {
        const parts = parseFlexibleDateParts(dateVal);
        return parts ? parts.year : null;
    },
    MONTH: (dateVal) => {
        const parts = parseFlexibleDateParts(dateVal);
        return parts ? parts.month : null;
    },
    DAY: (dateVal) => {
        const parts = parseFlexibleDateParts(dateVal);
        return parts ? parts.day : null;
    },
    DATEDIFF: (date1, date2, unit = 'days') => {
        const p1 = parseFlexibleDateParts(date1);
        const p2 = parseFlexibleDateParts(date2);
        if (!p1 || !p2) return null;
        const d1 = Date.UTC(p1.year, p1.month - 1, p1.day);
        const d2 = Date.UTC(p2.year, p2.month - 1, p2.day);
        const diffMs = d1 - d2;
        const unitLower = String(unit).toLowerCase();
        if (unitLower === 'years' || unitLower === 'year') {
            return p1.year - p2.year;
        }
        if (unitLower === 'months' || unitLower === 'month') {
            return (p1.year - p2.year) * 12 + (p1.month - p2.month);
        }
        return Math.round(diffMs / (1000 * 60 * 60 * 24));
    },
    TODAY: () => {
        const d = new Date();
        return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    },
    NOW: () => new Date().toISOString(),

    COALESCE: (...args) => {
        for (const a of args) {
            if (a !== null && a !== undefined && a !== '') return a;
        }
        return null;
    },
    ISBLANK: (val) => val === null || val === undefined || (typeof val === 'string' && val.trim() === ''),
    ISNULL: (val) => val === null || val === undefined,
};

function evaluateNode(node, row) {
    if (!node) return null;

    switch (node.type) {
        case 'Literal':
            return node.value;

        case 'ColumnReference': {
            const col = node.name;
            if (row && Object.prototype.hasOwnProperty.call(row, col)) {
                return row[col];
            }
            const caseInsensitiveKey = Object.keys(row || {}).find(
                k => k.toLowerCase() === col.toLowerCase()
            );
            return caseInsensitiveKey ? row[caseInsensitiveKey] : null;
        }

        case 'UnaryExpression': {
            const arg = evaluateNode(node.argument, row);
            if (node.operator === '-') return -Number(arg);
            if (node.operator === '+') return +Number(arg);
            return arg;
        }

        case 'BinaryExpression': {
            const left = evaluateNode(node.left, row);
            const right = evaluateNode(node.right, row);

            switch (node.operator) {
                case '+': {
                    if (typeof left === 'string' || typeof right === 'string') {
                        return `${left ?? ''}${right ?? ''}`;
                    }
                    const lNum = Number(left);
                    const rNum = Number(right);
                    return isNaN(lNum) || isNaN(rNum) ? null : lNum + rNum;
                }
                case '-': {
                    const lNum = Number(left);
                    const rNum = Number(right);
                    return isNaN(lNum) || isNaN(rNum) ? null : lNum - rNum;
                }
                case '*': {
                    const lNum = Number(left);
                    const rNum = Number(right);
                    return isNaN(lNum) || isNaN(rNum) ? null : lNum * rNum;
                }
                case '/': {
                    const lNum = Number(left);
                    const rNum = Number(right);
                    if (isNaN(lNum) || isNaN(rNum) || rNum === 0) return null;
                    return lNum / rNum;
                }
                case '%': {
                    const lNum = Number(left);
                    const rNum = Number(right);
                    if (isNaN(lNum) || isNaN(rNum) || rNum === 0) return null;
                    return lNum % rNum;
                }
                case '^': {
                    const lNum = Number(left);
                    const rNum = Number(right);
                    return isNaN(lNum) || isNaN(rNum) ? null : Math.pow(lNum, rNum);
                }
                case '==':
                    return left === right || String(left).toLowerCase() === String(right).toLowerCase();
                case '!=':
                    return left !== right && String(left).toLowerCase() !== String(right).toLowerCase();
                case '>':
                    return Number(left) > Number(right);
                case '<':
                    return Number(left) < Number(right);
                case '>=':
                    return Number(left) >= Number(right);
                case '<=':
                    return Number(left) <= Number(right);
                default:
                    return null;
            }
        }

        case 'CallExpression': {
            const fn = BUILTIN_FUNCTIONS[node.callee];
            if (!fn) {
                throw new Error(`Unknown function '${node.callee}'`);
            }
            const evaluatedArgs = node.arguments.map(arg => evaluateNode(arg, row));
            return fn(...evaluatedArgs);
        }

        default:
            return null;
    }
}

export function evaluateFormula(formula, row) {
    if (!formula || typeof formula !== 'string' || formula.trim() === '') {
        return null;
    }
    const ast = parseFormula(formula);
    return evaluateNode(ast, row);
}

export function extractReferencedColumns(node) {
    const columns = new Set();
    function walk(n) {
        if (!n) return;
        if (n.type === 'ColumnReference') {
            columns.add(n.name);
        }
        if (n.left) walk(n.left);
        if (n.right) walk(n.right);
        if (n.argument) walk(n.argument);
        if (n.arguments) n.arguments.forEach(walk);
    }
    walk(node);
    return Array.from(columns);
}

export function validateFormula(formula, availableColumns = []) {
    if (!formula || typeof formula !== 'string' || formula.trim() === '') {
        return { valid: false, error: 'Formula expression cannot be empty.' };
    }
    try {
        const ast = parseFormula(formula);
        const referenced = extractReferencedColumns(ast);
        if (availableColumns.length > 0) {
            const colMap = new Set(availableColumns.map(c => c.toLowerCase()));
            const missing = referenced.filter(c => !colMap.has(c.toLowerCase()) && !BUILTIN_FUNCTIONS[c.toUpperCase()]);
            if (missing.length > 0) {
                return {
                    valid: false,
                    error: `Unknown column(s): ${missing.join(', ')}`,
                    referencedColumns: referenced,
                };
            }
        }
        return { valid: true, ast, referencedColumns: referenced };
    } catch (e) {
        return { valid: false, error: e.message };
    }
}

export function evaluateFormulaOnDataset(formula, data, newColumnName) {
    if (!data || data.length === 0) return [];
    const ast = parseFormula(formula);
    return data.map(row => {
        let val;
        try {
            val = evaluateNode(ast, row);
        } catch {
            val = null;
        }
        return {
            ...row,
            [newColumnName]: val,
        };
    });
}
