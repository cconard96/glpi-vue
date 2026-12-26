import { describe, expect, test } from 'vitest';
import { getFailedValidationConditions, parseConditions, parseStoredRegex } from './validation';
import type { ConditionData, RenderedQuestion } from '../types';

function question(type_name: string, conditions: Array<Partial<ConditionData>>, overrides: Partial<RenderedQuestion> = {}): RenderedQuestion {
    return {
        id: 1,
        uuid: 'q1',
        name: 'Question',
        type: `Glpi\\Form\\QuestionType\\${type_name}`,
        type_name,
        is_mandatory: false,
        vertical_rank: 0,
        horizontal_rank: null,
        description: '',
        default_value: null,
        extra_data: {},
        visibility_strategy: 'always_visible',
        visibility_conditions: [],
        validation_strategy: 'valid_if',
        validation_conditions: conditions.map((condition) => ({
            item_uuid: 'q1', item_type: 'question', value_operator: null, value: null, logic_operator: 'and', ...condition,
        })),
        section_uuid: 's1',
        ...overrides,
    };
}

describe('parseConditions', () => {
    test('parses the item key and JSON encoded values', () => {
        const conditions = parseConditions(JSON.stringify([
            { item: 'question-abc-def', value_operator: 'equals', value: '["users_id-2"]', logic_operator: 'or' },
            { item: 'section-xyz', value_operator: 'visible', value: '42' },
            { item: '', value_operator: null, value: null },
        ]));
        expect(conditions[0]).toEqual({ item_uuid: 'abc-def', item_type: 'question', value_operator: 'equals', value: ['users_id-2'], logic_operator: 'or' });
        expect(conditions[1]).toMatchObject({ item_uuid: 'xyz', item_type: 'section', value: '42', logic_operator: 'and' });
        expect(conditions[2]).toMatchObject({ item_uuid: '', value_operator: null });
    });

    test('invalid JSON gives no conditions', () => {
        expect(parseConditions('{not json')).toEqual([]);
        expect(parseConditions(null)).toEqual([]);
        expect(parseConditions('')).toEqual([]);
    });
});

describe('Stored regex', () => {
    test('parses the /pattern/flags format', () => {
        expect(parseStoredRegex('/^abc$/i')?.test('ABC')).toBe(true);
        expect(parseStoredRegex('/^a\\/b$/')?.test('a/b')).toBe(true);
        expect(parseStoredRegex('abc')).toBeNull();
        expect(parseStoredRegex('/(/')).toBeNull();
    });
});

describe('Validation conditions', () => {
    const options = { u1: '10', u2: '9' };

    test.each([
        ['QuestionTypeShortText', {}, 'Hello', 'length_greater_than', '4', true],
        ['QuestionTypeShortText', {}, 'Hello', 'length_less_than', '5', false],
        ['QuestionTypeShortText', {}, '😀😀', 'length_less_than_or_equals', '2', true],
        ['QuestionTypeLongText', {}, '<p>Hello</p>', 'length_less_than_or_equals', '5', true],
        ['QuestionTypeShortText', {}, 'abc123', 'match_regex', '/^[a-z]+\\d+$/', true],
        ['QuestionTypeShortText', {}, 'abc', 'not_match_regex', '/^a/', false],
        ['QuestionTypeNumber', {}, 10, 'greater_than', '9', true],
        ['QuestionTypeNumber', {}, 'abc', 'greater_than', '1', false],
        ['QuestionTypeUrgency', {}, 4, 'greater_than_or_equals', '4', true],
        ['QuestionTypeDateTime', {}, '2026-11-18T10:00', 'greater_than', '2026-11-18T09:59', true],
        ['QuestionTypeRadio', { options }, 'u1', 'greater_than', 'u2', true],
        ['QuestionTypeCheckbox', { options }, ['u1', 'u2'], 'match_regex', '/^\\d$/', false],
        ['QuestionTypeRequester', {}, ['users_id-5'], 'match_regex', '/^Label users_id-5$/', true],
    ] as const)('%s %j: %j %s %j => %s', (type, extra_data, answer, value_operator, value, is_valid) => {
        const q = question(type, [{ value_operator, value }], { extra_data });
        expect(getFailedValidationConditions(q, answer, (_q, v) => `Label ${v}`)).toHaveLength(is_valid ? 0 : 1);
    });

    test('returns the failing conditions of both strategies', () => {
        const conditions = [{ value_operator: 'greater_than', value: '5' }, { value_operator: 'less_than', value: '10' }] as const;
        const valid_if = question('QuestionTypeNumber', [...conditions]);
        expect(getFailedValidationConditions(valid_if, 7)).toEqual([]);
        expect(getFailedValidationConditions(valid_if, 3).map((c) => c.value_operator)).toEqual(['greater_than']);

        const invalid_if = question('QuestionTypeNumber', [...conditions], { validation_strategy: 'invalid_if' });
        expect(getFailedValidationConditions(invalid_if, 7)).toHaveLength(2);
        expect(getFailedValidationConditions(invalid_if, 3)).toEqual([]);
    });

    test('AND has precedence over OR', () => {
        const q = question('QuestionTypeNumber', [
            { value_operator: 'less_than', value: '0' },
            { value_operator: 'greater_than', value: '5', logic_operator: 'or' },
            { value_operator: 'less_than', value: '10', logic_operator: 'and' },
        ]);
        expect(getFailedValidationConditions(q, -1)).toEqual([]);
        expect(getFailedValidationConditions(q, 7)).toEqual([]);
        expect(getFailedValidationConditions(q, 12)).toHaveLength(2);
    });

    test('rules that cannot be evaluated are left to the server', () => {
        // PCRE delimiters and patterns not supported in JS
        for (const value of ['#^a#', '/(?>a)b/', '/a/x']) {
            expect(getFailedValidationConditions(question('QuestionTypeShortText', [{ value_operator: 'match_regex', value }]), 'zzz')).toEqual([]);
        }
        const other_question = question('QuestionTypeShortText', [{ item_uuid: 'other', value_operator: 'length_greater_than', value: '5' }]);
        expect(getFailedValidationConditions(other_question, 'a')).toEqual([]);
    });
});
