/**
 * Conversion of raw answers to comparable values, based on `transformConditionValueForComparisons` of the GLPI question types.
 */
import type { AnswerLabelResolver, RenderedQuestion } from '../types';

/**
 * A function converting a raw answer into the value used for regex comparisons and mandatory checks.
 * Equivalent of `ConditionValueTransformerInterface::transformConditionValueForComparisons`.
 */
export type ValueTransformer = (value: unknown) => unknown;

export function toText(value: unknown): string {
    return value === null || value === undefined ? '' : String(value);
}

export function isEmptyAnswer(value: unknown): boolean {
    return value === null || value === undefined || value === '' || (Array.isArray(value) && value.length === 0);
}

/**
 * Get the text content of an HTML string
 */
export function htmlToText(html: string): string {
    return new DOMParser().parseFromString(html, 'text/html').body.textContent ?? '';
}

function toStringList(value: unknown): string[] {
    if (Array.isArray(value)) {
        return value.map(toText).filter((v) => v !== '');
    }
    return typeof value === 'string' && value !== '' ? value.split(',') : [];
}

interface ItemValue {
    itemtype?: unknown;
    items_id?: unknown;
}

function isItemValue(value: unknown): value is ItemValue {
    return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** Extracts the itemtype of a device answer (`Computer_12`) */
const DEVICE_ITEMTYPE = /^([A-Za-z]+)_\d+$/;

function getDeviceItemtype(device: unknown): string | null {
    return toText(device).match(DEVICE_ITEMTYPE)?.[1] ?? null;
}

/**
 * Get the short type name from the fully qualified question type class
 */
export function getQuestionTypeName(type: string | null | undefined): string {
    return type ? type.split('\\').at(-1) ?? '' : '';
}

/**
 * Get the options (uuid => label) of a selectable question
 */
export function getSelectableOptions(question: RenderedQuestion): Record<string, string> {
    const options = question.extra_data?.options;
    return options && typeof options === 'object' ? options : {};
}

/**
 * Get the function converting an answer to the value used by the regex operators and the mandatory check
 * (labels instead of IDs, text instead of HTML...). Returns undefined for types without a transformer.
 */
export function getValueTransformer(question: RenderedQuestion, resolveLabel?: AnswerLabelResolver): ValueTransformer | undefined {
    // Fall back to the raw value while the label is not loaded so emptiness checks stay correct
    const label = (value: unknown) => resolveLabel?.(question, toText(value)) ?? toText(value);
    const toList = (value: unknown): unknown[] => Array.isArray(value) ? value : (isEmptyAnswer(value) ? [] : [value]);

    switch (question.type_name) {
        case 'QuestionTypeLongText':
            return (value) => htmlToText(toText(value)).trim();
        case 'QuestionTypeUrgency':
        case 'QuestionTypeRequestType':
            // 0 is the empty value
            return (value) => (isEmptyAnswer(value) || Number(value) === 0) ? '' : toText(value);
        case 'QuestionTypeRadio':
        case 'QuestionTypeCheckbox':
        case 'QuestionTypeDropdown': {
            const options = getSelectableOptions(question);
            return (value) => toStringList(value).map((uuid) => options[uuid]).filter((option) => !!option);
        }
        case 'QuestionTypeRequester':
        case 'QuestionTypeObserver':
        case 'QuestionTypeAssignee':
            return (value) => toStringList(value).map(label);
        case 'QuestionTypeItem':
        case 'QuestionTypeItemDropdown':
            return (value) => {
                const items_id = isItemValue(value) ? value.items_id : value;
                return isEmptyAnswer(items_id) || Number(items_id) <= 0 ? '' : label(items_id);
            };
        case 'QuestionTypeUserDevice':
            return (value) => toList(value).filter((device) => getDeviceItemtype(device) !== null).map(label);
        default:
            return undefined;
    }
}
