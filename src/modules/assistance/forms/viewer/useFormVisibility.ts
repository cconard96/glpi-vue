import { computed, onScopeDispose, ref, watch, type Ref } from 'vue';
import { fetchFormVisibility, getConditionSourceQuestions, isInitialVisibilityUnreliable, toApiAnswers } from './formVisibility';
import type { FormAnswers, FormVisibility, RenderedForm } from '../types';

/** Same delay as the official renderer */
const DEBOUNCE_DELAY = 400;

/**
 * Keep the visibility of the form elements in sync with the answers. The conditions are evaluated by the API.
 * The last known state is kept if a request fails, and the evaluation is retried on the next change or call to `settle`.
 */
export function useFormVisibility(form: RenderedForm, answers: Readonly<Ref<FormAnswers>>, onError: (error: unknown) => void) {
    // Everything is considered visible if the API did not return the initial state
    const visibility = ref<FormVisibility>(form.initial_visibility ?? { form: true, sections: {}, questions: {}, comments: {} });

    const sources = getConditionSourceQuestions(form);
    const api_answers = computed(() => toApiAnswers(sources, answers.value));
    /** Identifies the answers that affect the visibility */
    const answers_key = computed(() => JSON.stringify(api_answers.value));
    let evaluated_key = form.initial_visibility && !isInitialVisibilityUnreliable(sources, answers.value) ? answers_key.value : null;

    let timer: ReturnType<typeof setTimeout> | undefined;
    let active_evaluation: Promise<void> | null = null;
    let is_disposed = false;

    async function evaluate() {
        // The answers may change again during a request
        while (!is_disposed && evaluated_key !== answers_key.value) {
            const key = answers_key.value;
            const result = await fetchFormVisibility(form.id, api_answers.value);
            visibility.value = result;
            evaluated_key = key;
        }
    }

    /**
     * Wait until the visibility matches the current answers.
     * Rejects if it cannot be evaluated. The error is already reported with `onError`.
     */
    function settle(): Promise<void> {
        clearTimeout(timer);
        active_evaluation ??= evaluate().catch((error) => {
            if (!is_disposed) {
                onError(error);
            }
            throw error;
        }).finally(() => {
            active_evaluation = null;
        });
        return active_evaluation;
    }

    function refresh() {
        settle().catch(() => {});
    }

    watch(answers_key, () => {
        clearTimeout(timer);
        timer = setTimeout(refresh, DEBOUNCE_DELAY);
    });
    if (evaluated_key === null) {
        refresh();
    }

    onScopeDispose(() => {
        is_disposed = true;
        clearTimeout(timer);
    });

    return { visibility, settle };
}
