/**
 * Client-side evaluation of the validation conditions of a question.
 *
 * The visibility conditions are evaluated by the API (see `useFormVisibility`). Validation conditions only involve the answer of
 * their own question, so they are checked here for immediate feedback. The server stays the authority when answers are submitted,
 * so rules that cannot be evaluated here are ignored.
 */
import { getSelectableOptions, getValueTransformer, htmlToText, isEmptyAnswer, toText } from './answerValues';
import { isValueOperator, LogicOperator, mustBeValidated, ValidationStrategy, ValueOperator } from './operators';
import type { AnswerLabelResolver, ConditionData, RenderedQuestion } from '../types';

/**
 * Parse the raw conditions JSON stored by GLPI (see `FormData::parseRawConditionsData`).
 * Conditions are kept even if they are incomplete; invalid ones are skipped when they are evaluated.
 */
export function parseConditions(raw: unknown): ConditionData[] {
    let data: unknown = raw;
    if (typeof raw === 'string') {
        try {
            data = raw.trim() === '' ? [] : JSON.parse(raw);
        } catch {
            return [];
        }
    }
    if (!Array.isArray(data)) {
        return [];
    }
    return data.filter((condition) => typeof condition === 'object' && condition !== null).map((condition: any) => {
        let item_type = condition.item_type ?? '';
        let item_uuid = condition.item_uuid ?? '';
        const item_key: string = condition.item ?? '';
        if (item_key !== '') {
            const parts = item_key.split('-');
            item_type = parts.shift() ?? '';
            item_uuid = parts.join('-');
        }

        let value = condition.value ?? null;
        // Array/object values (choices, actors, items) may be stored JSON encoded
        if (typeof value === 'string' && /^\s*[[{]/.test(value)) {
            try {
                value = JSON.parse(value);
            } catch {
                // not JSON, keep the raw string
            }
        }

        return {
            item_uuid,
            item_type,
            value_operator: isValueOperator(condition.value_operator) ? condition.value_operator : null,
            value,
            logic_operator: condition.logic_operator === LogicOperator.OR ? LogicOperator.OR : LogicOperator.AND,
        };
    });
}

/**
 * Parse a regex stored by GLPI in the `/pattern/flags` format. Returns null for invalid patterns.
 */
export function parseStoredRegex(pattern: string): RegExp | null {
    const match = pattern.match(/^\/(.*)\/([a-z]*)$/s);
    if (!match) {
        return null;
    }
    try {
        return new RegExp(match[1], match[2]);
    } catch {
        return null;
    }
}

const REGEX_OPERATORS: readonly ValueOperator[] = [ValueOperator.MATCH_REGEX, ValueOperator.NOT_MATCH_REGEX];
const LENGTH_OPERATORS: readonly ValueOperator[] = [
    ValueOperator.LENGTH_GREATER_THAN, ValueOperator.LENGTH_GREATER_THAN_OR_EQUALS,
    ValueOperator.LENGTH_LESS_THAN, ValueOperator.LENGTH_LESS_THAN_OR_EQUALS,
];
const ORDER_OPERATORS: readonly ValueOperator[] = [
    ValueOperator.GREATER_THAN, ValueOperator.GREATER_THAN_OR_EQUALS,
    ValueOperator.LESS_THAN, ValueOperator.LESS_THAN_OR_EQUALS,
];

/**
 * Get the operators usable to validate a question (see `ValueOperator::canBeUsedForValidation` and the `getConditionHandlers` of
 * the question types)
 */
function getValidationOperators(question: RenderedQuestion): readonly ValueOperator[] {
    switch (question.type_name) {
        case 'QuestionTypeShortText':
        case 'QuestionTypeEmail':
        case 'QuestionTypeLongText':
            return [...REGEX_OPERATORS, ...LENGTH_OPERATORS];
        case 'QuestionTypeNumber':
        case 'QuestionTypeUrgency':
        case 'QuestionTypeDateTime':
        case 'QuestionTypeRadio':
            return [...REGEX_OPERATORS, ...ORDER_OPERATORS];
        case 'QuestionTypeDropdown':
            return question.extra_data.is_multiple_dropdown ? REGEX_OPERATORS : [...REGEX_OPERATORS, ...ORDER_OPERATORS];
        default:
            return REGEX_OPERATORS;
    }
}

/**
 * Apply an ordering or length operator to the result of a comparison (negative, zero or positive)
 */
function matchesOrder(comparison: number, operator: ValueOperator): boolean {
    switch (operator) {
        case ValueOperator.GREATER_THAN:
        case ValueOperator.LENGTH_GREATER_THAN:
            return comparison > 0;
        case ValueOperator.GREATER_THAN_OR_EQUALS:
        case ValueOperator.LENGTH_GREATER_THAN_OR_EQUALS:
            return comparison >= 0;
        case ValueOperator.LESS_THAN:
        case ValueOperator.LENGTH_LESS_THAN:
            return comparison < 0;
        case ValueOperator.LESS_THAN_OR_EQUALS:
        case ValueOperator.LENGTH_LESS_THAN_OR_EQUALS:
            return comparison <= 0;
        default:
            return false;
    }
}

function compareAnswer(question: RenderedQuestion, answer: unknown, expected: unknown): number {
    switch (question.type_name) {
        case 'QuestionTypeNumber':
        case 'QuestionTypeUrgency':
            // NaN never matches any operator
            return isEmptyAnswer(answer) ? NaN : Number(answer) - Number(expected);
        case 'QuestionTypeRadio':
        case 'QuestionTypeDropdown': {
            // Options are compared by label
            const options = getSelectableOptions(question);
            const label = (value: unknown) => {
                const uuid = toText(Array.isArray(value) ? value.at(-1) : value);
                return options[uuid] ?? uuid;
            };
            return label(answer).localeCompare(label(expected), undefined, { numeric: true, sensitivity: 'base' });
        }
        default: {
            // Date and time formats (`Y-m-d`, `H:i` or `Y-m-d\TH:i`) sort chronologically as strings
            const a = toText(answer);
            const b = toText(expected);
            return a < b ? -1 : (a > b ? 1 : 0);
        }
    }
}

/**
 * @returns Whether the condition is met, or null if it cannot be evaluated client-side
 */
function evaluateCondition(
    question: RenderedQuestion, answer: unknown, condition: ConditionData, resolveLabel?: AnswerLabelResolver,
): boolean | null {
    const operator = condition.value_operator!;
    if (REGEX_OPERATORS.includes(operator)) {
        const regex = parseStoredRegex(toText(condition.value));
        if (!regex) {
            // GLPI uses PCRE patterns, which are not all supported in JS
            return null;
        }
        const transformer = getValueTransformer(question, resolveLabel);
        const value = transformer ? transformer(answer) : answer;
        const values = Array.isArray(value) ? value : [value];
        const matches = values.map((v) => toText(v).search(regex) !== -1);
        // Every value must match / no value may match
        return operator === ValueOperator.MATCH_REGEX ? matches.length > 0 && matches.every(Boolean) : !matches.some(Boolean);
    }
    if (LENGTH_OPERATORS.includes(operator)) {
        const text = question.type_name === 'QuestionTypeLongText' ? htmlToText(toText(answer)) : toText(answer);
        // Count code points like `mb_strlen`, not UTF-16 units
        return matchesOrder([...text].length - Number(condition.value), operator);
    }
    return matchesOrder(compareAnswer(question, answer, condition.value), operator);
}

/**
 * Get the validation conditions that are not met by the answer of a question. An empty array means the answer is considered valid.
 * Port of `Engine::computeItemValidation`.
 */
export function getFailedValidationConditions(
    question: RenderedQuestion, answer: unknown, resolveLabel?: AnswerLabelResolver,
): ConditionData[] {
    const strategy = question.validation_strategy;
    if (!strategy || strategy === ValidationStrategy.NO_VALIDATION) {
        return [];
    }
    const conditions = question.validation_conditions.filter((condition) => condition.item_uuid && condition.value_operator);
    if (conditions.some((condition) => condition.item_uuid !== question.uuid)) {
        // Not possible from the GLPI form editor
        return [];
    }

    const operators = getValidationOperators(question);
    const results: Array<{ condition: ConditionData, is_met: boolean }> = [];
    for (const condition of conditions.filter((condition) => operators.includes(condition.value_operator!))) {
        const is_met = evaluateCondition(question, answer, condition, resolveLabel);
        if (is_met === null) {
            return [];
        }
        results.push({ condition, is_met });
    }

    // AND has precedence over OR. The logic operator of a condition links it to the previous one.
    const groups: boolean[][] = [];
    results.forEach(({ condition, is_met }, index) => {
        if (index === 0 || condition.logic_operator === LogicOperator.OR) {
            groups.push([]);
        }
        groups.at(-1)!.push(is_met);
    });
    if (mustBeValidated(strategy, groups.some((group) => group.every(Boolean)))) {
        return [];
    }
    return results.filter(({ is_met }) => !mustBeValidated(strategy, is_met)).map(({ condition }) => condition);
}
