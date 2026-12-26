/**
 * Submission of the answers of a form to the API
 */
import { isAxiosError } from 'axios';
import { useApi } from '@/common/api/useApi';
import { toApiAnswers, type ApiAnswer } from './formVisibility';
import type { FormAnswers, RenderedForm } from '../types';

export interface CreatedItem {
    itemtype: string;
    id: number;
    name: string;
}

export interface FormSubmission {
    /** ID of the saved answers */
    id: number;
    /** Items created by the form that the user can view */
    created_items: CreatedItem[];
}

export interface AnswerError {
    question_id: number;
    question_name: string;
    message: string;
}

/** The answers were rejected by the server */
export class InvalidAnswersError extends Error {
    constructor(readonly errors: AnswerError[]) {
        super('One or more answers are invalid');
        this.name = 'InvalidAnswersError';
    }
}

/**
 * Get the answers to submit. The API ignores the answers of hidden questions by itself.
 * TODO The API rejects the whole submission if it contains an answer to a file question.
 */
export function getSubmittedAnswers(form: RenderedForm, answers: FormAnswers): ApiAnswer[] {
    const questions = form.sections
        .flatMap((section) => section.questions)
        .filter((question) => question.type_name !== 'QuestionTypeFile');
    // Unanswered questions must be left out, as GLPI cannot format null answers
    return toApiAnswers(questions, answers).filter(({ value }) => value !== null);
}

function parseAnswerErrors(error: unknown): AnswerError[] {
    if (!isAxiosError(error) || error.response?.status !== 400) {
        return [];
    }
    const detail = error.response.data?.detail;
    return Array.isArray(detail) ? detail.filter((entry) => entry?.question_id && entry?.message) : [];
}

/**
 * Submit the answers of a form
 * @throws InvalidAnswersError If some answers are rejected
 */
export async function submitFormAnswers(form: RenderedForm, answers: FormAnswers): Promise<FormSubmission> {
    const { doApiRequest } = useApi();
    try {
        const response = await doApiRequest(`Form/${form.id}/Answers`, {
            method: 'POST',
            data: { answers: getSubmittedAnswers(form, answers) },
        });
        return { id: response.data.id, created_items: response.data.created_items ?? [] };
    } catch (error) {
        const errors = parseAnswerErrors(error);
        throw errors.length ? new InvalidAnswersError(errors) : error;
    }
}
