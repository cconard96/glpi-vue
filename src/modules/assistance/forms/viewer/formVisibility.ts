/**
 * Exchange of the visibility state of a form with the API, which evaluates the visibility conditions.
 */
import { useApi } from '@/common/api/useApi';
import { ConditionItemType, VisibilityStrategy } from '../conditions/operators';
import type { ConditionData, FormAnswers, FormVisibility, RenderedForm, RenderedQuestion } from '../types';

/** GraphQL selection of the `FormVisibility` type */
export const FORM_VISIBILITY_FIELDS = `
    form_visibility
    sections_visibility { id is_visible }
    questions_visibility { id is_visible }
    comments_visibility { id is_visible }
`;

type ApiItemVisibility = { id: number, is_visible: boolean };

/** `FormVisibility` schema of the API */
export interface ApiFormVisibility {
    form_visibility: boolean;
    sections_visibility: ApiItemVisibility[];
    questions_visibility: ApiItemVisibility[];
    comments_visibility: ApiItemVisibility[];
}

/** An answer in the format expected by the API. Structured values are JSON encoded. */
export interface ApiAnswer {
    id: number;
    value: string | null;
}

export function parseFormVisibility(data: ApiFormVisibility | null | undefined): FormVisibility | null {
    if (!data) {
        return null;
    }
    const toMap = (items: ApiItemVisibility[] | null | undefined) => Object.fromEntries((items ?? []).map(({ id, is_visible }) => [id, is_visible]));
    return {
        form: data.form_visibility,
        sections: toMap(data.sections_visibility),
        questions: toMap(data.questions_visibility),
        comments: toMap(data.comments_visibility),
    };
}

export async function fetchFormVisibility(form_id: number, answers: ApiAnswer[]): Promise<FormVisibility> {
    const { doApiRequest } = useApi();
    const response = await doApiRequest(`Form/${form_id}/Visibility`, { method: 'POST', data: { answers } });
    const visibility = parseFormVisibility(response.data);
    if (!visibility) {
        throw new Error('Invalid form visibility response');
    }
    return visibility;
}

function encodeAnswer(value: unknown): string | null {
    // Nothing selected is an absence of answer, like in the official renderer
    if (value === null || value === undefined || (Array.isArray(value) && value.length === 0)) {
        return null;
    }
    return typeof value === 'object' ? JSON.stringify(value) : String(value);
}

/**
 * Get the questions whose answer may change the visibility of the form elements
 */
export function getConditionSourceQuestions(form: RenderedForm): RenderedQuestion[] {
    const questions = form.sections.flatMap((section) => section.questions);
    if (Object.keys(form.initial_visibility?.comments ?? {}).length > 0) {
        // The conditions of the comments are not available, and comments can affect the visibility of their section
        return questions;
    }

    const source_uuids = new Set<string>();
    const addSources = (strategy: VisibilityStrategy, conditions: ConditionData[]) => {
        if (strategy === VisibilityStrategy.ALWAYS_VISIBLE) {
            return;
        }
        for (const condition of conditions) {
            if (condition.item_type === ConditionItemType.QUESTION) {
                source_uuids.add(condition.item_uuid);
            }
        }
    };
    addSources(form.submit_button_visibility_strategy, form.submit_button_conditions);
    for (const section of form.sections) {
        addSources(section.visibility_strategy, section.conditions);
        section.questions.forEach((question) => addSources(question.visibility_strategy, question.visibility_conditions));
    }
    return questions.filter((question) => source_uuids.has(question.uuid));
}

export function toApiAnswers(questions: RenderedQuestion[], answers: FormAnswers): ApiAnswer[] {
    return questions.map((question) => ({ id: question.id, value: encodeAnswer(answers[question.id]) }));
}

/**
 * Whether the initial visibility may not match the default answers displayed to the user.
 * The API evaluates the raw default values, which are not in the format of an answer for some question types.
 */
export function isInitialVisibilityUnreliable(sources: RenderedQuestion[], answers: FormAnswers): boolean {
    return sources.some((question) => {
        switch (question.type_name) {
            case 'QuestionTypeRequester':
            case 'QuestionTypeObserver':
            case 'QuestionTypeAssignee':
                return encodeAnswer(answers[question.id]) !== null;
            case 'QuestionTypeItem':
            case 'QuestionTypeItemDropdown':
                return true;
            case 'QuestionTypeDateTime':
                return !!Number(question.extra_data.is_default_value_current_time ?? 0);
            default:
                return false;
        }
    });
}
