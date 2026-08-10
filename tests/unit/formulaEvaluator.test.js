import { describe, it, expect } from 'vitest';
import {
    tokenize,
    parseFormula,
    evaluateFormula,
    validateFormula,
    evaluateFormulaOnDataset,
} from '../../src/lib/formulaEvaluator.js';

describe('Formula Evaluator Engine', () => {
    describe('Tokenize & Parse', () => {
        it('tokenizes simple arithmetic', () => {
            const tokens = tokenize('[Price] * [Quantity] + 10');
            expect(tokens.length).toBe(5);
            expect(tokens[0]).toEqual({ type: 'COLUMN', value: 'Price' });
            expect(tokens[1]).toEqual({ type: 'OPERATOR', value: '*' });
            expect(tokens[2]).toEqual({ type: 'COLUMN', value: 'Quantity' });
            expect(tokens[3]).toEqual({ type: 'OPERATOR', value: '+' });
            expect(tokens[4]).toEqual({ type: 'NUMBER', value: 10 });
        });

        it('tokenizes function calls and string literals', () => {
            const tokens = tokenize('CONCAT([First_Name], " ", [Last_Name])');
            expect(tokens[0]).toEqual({ type: 'IDENTIFIER', value: 'CONCAT' });
            expect(tokens[1]).toEqual({ type: 'PUNCTUATION', value: '(' });
            expect(tokens[2]).toEqual({ type: 'COLUMN', value: 'First_Name' });
            expect(tokens[3]).toEqual({ type: 'PUNCTUATION', value: ',' });
            expect(tokens[4]).toEqual({ type: 'STRING', value: ' ' });
        });

        it('throws on unclosed column brackets or strings', () => {
            expect(() => tokenize('[Unclosed')).toThrow(/Unclosed column/);
            expect(() => tokenize('"Unclosed string')).toThrow(/Unclosed string/);
        });
    });

    describe('Arithmetic & Math Evaluation', () => {
        const row = { Price: 25.5, Quantity: 4, Discount: 0.1 };

        it('evaluates basic arithmetic', () => {
            expect(evaluateFormula('[Price] * [Quantity]', row)).toBe(102);
            expect(evaluateFormula('[Price] + [Quantity]', row)).toBe(29.5);
            expect(evaluateFormula('[Price] - 5.5', row)).toBe(20);
            expect(evaluateFormula('[Quantity] / 2', row)).toBe(2);
        });

        it('respects operator precedence and parentheses', () => {
            expect(evaluateFormula('2 + 3 * 4', {})).toBe(14);
            expect(evaluateFormula('(2 + 3) * 4', {})).toBe(20);
            expect(evaluateFormula('2 ^ 3', {})).toBe(8);
        });

        it('evaluates math functions: ROUND, FLOOR, CEIL, ABS, MIN, MAX', () => {
            expect(evaluateFormula('ROUND(12.3456, 2)', {})).toBe(12.35);
            expect(evaluateFormula('FLOOR(12.9)', {})).toBe(12);
            expect(evaluateFormula('CEIL(12.1)', {})).toBe(13);
            expect(evaluateFormula('ABS(-42)', {})).toBe(42);
            expect(evaluateFormula('MIN(10, 5, 20)', {})).toBe(5);
            expect(evaluateFormula('MAX(10, 5, 20)', {})).toBe(20);
        });

        it('safely returns null on division by zero', () => {
            expect(evaluateFormula('[Price] / 0', row)).toBeNull();
        });
    });

    describe('String Functions', () => {
        const row = { FirstName: 'Ada', LastName: 'Lovelace', Email: '  ada@example.com  ' };

        it('evaluates CONCAT', () => {
            expect(evaluateFormula('CONCAT([FirstName], " ", [LastName])', row)).toBe('Ada Lovelace');
        });

        it('evaluates UPPER, LOWER, TRIM, LEN', () => {
            expect(evaluateFormula('UPPER([FirstName])', row)).toBe('ADA');
            expect(evaluateFormula('LOWER([LastName])', row)).toBe('lovelace');
            expect(evaluateFormula('TRIM([Email])', row)).toBe('ada@example.com');
            expect(evaluateFormula('LEN([FirstName])', row)).toBe(3);
        });

        it('evaluates SUBSTRING and REPLACE', () => {
            expect(evaluateFormula('SUBSTRING([LastName], 1, 4)', row)).toBe('Love');
            expect(evaluateFormula('REPLACE([LastName], "Love", "Hate")', row)).toBe('Hatelace');
        });
    });

    describe('Conditionals & Logic', () => {
        const row = { Age: 20, Score: 85, Status: 'active' };

        it('evaluates IF condition', () => {
            expect(evaluateFormula('IF([Age] >= 18, "Adult", "Minor")', row)).toBe('Adult');
            expect(evaluateFormula('IF([Age] < 18, "Minor", "Adult")', row)).toBe('Adult');
        });

        it('evaluates nested IF expressions', () => {
            const expr = 'IF([Score] >= 90, "A", IF([Score] >= 80, "B", "C"))';
            expect(evaluateFormula(expr, row)).toBe('B');
            expect(evaluateFormula(expr, { Score: 95 })).toBe('A');
            expect(evaluateFormula(expr, { Score: 70 })).toBe('C');
        });

        it('evaluates logical AND, OR, NOT', () => {
            expect(evaluateFormula('IF(AND([Age] >= 18, [Score] > 80), "Qualified", "No")', row)).toBe('Qualified');
            expect(evaluateFormula('IF(OR([Age] < 18, [Score] < 50), "Fail", "Pass")', row)).toBe('Pass');
            expect(evaluateFormula('IF(NOT([Status] == "inactive"), "Active", "Inactive")', row)).toBe('Active');
        });
    });

    describe('Date Functions', () => {
        const row = { StartDate: '2025-01-10', EndDate: '2025-01-25', Birthday: '1995-06-15' };

        it('extracts YEAR, MONTH, DAY', () => {
            expect(evaluateFormula('YEAR([StartDate])', row)).toBe(2025);
            expect(evaluateFormula('MONTH([StartDate])', row)).toBe(1);
            expect(evaluateFormula('DAY([StartDate])', row)).toBe(10);
        });

        it('evaluates DATEDIFF in days and months', () => {
            expect(evaluateFormula('DATEDIFF([EndDate], [StartDate], "days")', row)).toBe(15);
            expect(evaluateFormula('DATEDIFF("2025-06-01", "2025-01-01", "months")', row)).toBe(5);
        });
    });

    describe('Null handling & Coalesce', () => {
        it('evaluates COALESCE and ISBLANK', () => {
            expect(evaluateFormula('COALESCE([NickName], [FirstName], "Unknown")', { FirstName: 'Bob' })).toBe('Bob');
            expect(evaluateFormula('COALESCE([NickName], "Guest")', { NickName: null })).toBe('Guest');
            expect(evaluateFormula('ISBLANK([EmptyCol])', { EmptyCol: '' })).toBe(true);
            expect(evaluateFormula('ISBLANK([FilledCol])', { FilledCol: 'val' })).toBe(false);
        });
    });

    describe('Formula Validation & Dataset Application', () => {
        it('validates syntax and referenced columns', () => {
            const valid = validateFormula('[Price] * [Qty]', ['Price', 'Qty']);
            expect(valid.valid).toBe(true);
            expect(valid.referencedColumns).toEqual(['Price', 'Qty']);

            const invalidCol = validateFormula('[Price] * [Unknown]', ['Price', 'Qty']);
            expect(invalidCol.valid).toBe(false);
            expect(invalidCol.error).toContain('Unknown column');

            const syntaxError = validateFormula('[Price] * (', ['Price']);
            expect(syntaxError.valid).toBe(false);
        });

        it('evaluates formula across an entire dataset', () => {
            const data = [
                { Item: 'Apple', Price: 1.5, Qty: 10 },
                { Item: 'Banana', Price: 0.75, Qty: 20 },
            ];
            const result = evaluateFormulaOnDataset('[Price] * [Qty]', data, 'Total');
            expect(result[0].Total).toBe(15);
            expect(result[1].Total).toBe(15);
        });
    });
});
