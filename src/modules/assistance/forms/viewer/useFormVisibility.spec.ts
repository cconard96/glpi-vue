import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { effectScope, nextTick, ref } from 'vue';
import { useFormVisibility } from './useFormVisibility';
import { toRenderedForm } from './useFormRenderer';
import type { FormAnswers } from '../types';

const { doApiRequest } = vi.hoisted(() => ({ doApiRequest: vi.fn() }));
vi.mock('@/common/api/useApi', () => ({ useApi: () => ({ doApiRequest }) }));

function apiVisibility(form_visibility: boolean) {
    return { form_visibility, sections_visibility: [], questions_visibility: [], comments_visibility: [] };
}

const question = {
    id: 1, uuid: 'q1', type: 'Glpi\\Form\\QuestionType\\QuestionTypeShortText', visibility_strategy: 'always_visible',
};
const api_form = {
    id: 7,
    submit_button_visibility_strategy: 'visible_if',
    submit_button_conditions: JSON.stringify([{ item: 'question-q1', value_operator: 'equals', value: 'x' }]),
    visibility: apiVisibility(false),
    sections: [{ id: 1, uuid: 's1', questions: [question] }],
};

describe('useFormVisibility', () => {
    /** Pending requests, in order */
    let requests: Array<{ value: string, resolve: (visible: boolean) => void, reject: (error: Error) => void }>;
    let scope: ReturnType<typeof effectScope>;
    const onError = vi.fn();

    beforeEach(() => {
        vi.useFakeTimers();
        requests = [];
        onError.mockReset();
        doApiRequest.mockReset().mockImplementation((_url: string, config: any) => new Promise((resolve, reject) => {
            requests.push({
                value: config.data.answers[0].value,
                resolve: (visible) => resolve({ data: apiVisibility(visible) }),
                reject,
            });
        }));
        scope = effectScope();
    });

    afterEach(() => {
        scope.stop();
        vi.useRealTimers();
    });

    function setup(form: Record<string, any> = api_form) {
        const answers = ref<FormAnswers>({ 1: '' });
        return { answers, ...scope.run(() => useFormVisibility(toRenderedForm(form), answers, onError))! };
    }

    test('successive changes are debounced', async () => {
        const { answers, visibility } = setup();
        expect(visibility.value.form).toBe(false);
        for (const value of ['a', 'ab', 'x']) {
            answers.value = { 1: value };
            await nextTick();
            await vi.advanceTimersByTimeAsync(200);
        }
        expect(requests).toHaveLength(0);
        await vi.advanceTimersByTimeAsync(400);
        expect(doApiRequest).toHaveBeenCalledExactlyOnceWith('Form/7/Visibility', { method: 'POST', data: { answers: [{ id: 1, value: 'x' }] } });
        requests[0].resolve(true);
        await vi.advanceTimersByTimeAsync(0);
        expect(visibility.value.form).toBe(true);
    });

    test('settle evaluates immediately, and again if the answers changed during the request', async () => {
        const { answers, visibility, settle } = setup();
        answers.value = { 1: 'x' };
        const settled = vi.fn();
        settle().then(settled);
        expect(requests.map(({ value }) => value)).toEqual(['x']);

        answers.value = { 1: 'y' };
        requests[0].resolve(true);
        await vi.advanceTimersByTimeAsync(0);
        expect(settled).not.toHaveBeenCalled();
        expect(requests.map(({ value }) => value)).toEqual(['x', 'y']);

        requests[1].resolve(false);
        await vi.advanceTimersByTimeAsync(1000);
        expect(settled).toHaveBeenCalledOnce();
        expect(visibility.value.form).toBe(false);
        expect(requests).toHaveLength(2);
    });

    test('settle does nothing when the visibility is up to date', async () => {
        const { settle } = setup();
        await settle();
        expect(doApiRequest).not.toHaveBeenCalled();
    });

    test('failures are reported once and can be retried', async () => {
        const { answers, settle } = setup();
        answers.value = { 1: 'x' };
        const first = expect(settle()).rejects.toThrow('fail');
        const second = expect(settle()).rejects.toThrow('fail');
        requests[0].reject(new Error('fail'));
        await Promise.all([first, second]);
        expect(onError).toHaveBeenCalledOnce();

        const retry = settle();
        requests[1].resolve(true);
        await retry;
        expect(requests).toHaveLength(2);
    });

    test('the visibility is requested immediately if the form was loaded without it', () => {
        const { visibility } = setup({ ...api_form, visibility: null });
        expect(visibility.value.form).toBe(true);
        expect(requests).toHaveLength(1);
    });

    test('nothing is requested once unmounted', async () => {
        const { answers } = setup();
        answers.value = { 1: 'x' };
        await nextTick();
        scope.stop();
        await vi.advanceTimersByTimeAsync(1000);
        expect(requests).toHaveLength(0);
    });
});
