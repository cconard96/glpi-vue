<script setup lang="ts">
    import Form from "@cjdevstudios/bumblevue-forms/form";
    import Button from "@cjdevstudios/bumblevue/button";
    import Card from "@cjdevstudios/bumblevue/card";
    import { useToast } from "@cjdevstudios/bumblevue/usetoast";
    import { computed, nextTick, provide, ref, useTemplateRef } from "vue";
    import { useI18n } from "vue-i18n";
    import FormSection from "@/modules/assistance/forms/viewer/FormSection.vue";
    import FormSubmissionResult from "@/modules/assistance/forms/viewer/FormSubmissionResult.vue";
    import { getAnswersFromValues, getInitialValues, loadForm } from "@/modules/assistance/forms/viewer/useFormRenderer";
    import {
        InvalidAnswersError, submitFormAnswers, type AnswerError, type FormSubmission,
    } from "@/modules/assistance/forms/viewer/formSubmission";
    import {
        createLabelRegistry, FormRendererContextKey, questionFieldName,
    } from "@/modules/assistance/forms/viewer/formRendererContext";
    import { validateAnswers, type Translate } from "@/modules/assistance/forms/viewer/formValidation";
    import { useFormVisibility } from "@/modules/assistance/forms/viewer/useFormVisibility";
    import type { FormAnswers, FormVisibility, RenderedSection } from "@/modules/assistance/forms/types";

    const props = defineProps<{
        form_id: number
    }>();

    const { t } = useI18n();
    const $t = t as unknown as Translate;
    const toast = useToast();

    const form = await loadForm(props.form_id);

    const initialValues = form ? getInitialValues(form) : {};

    const formRef = useTemplateRef<any>('rendererForm');
    const labels = createLabelRegistry();

    /** Current answers keyed by question ID */
    const answers = computed<FormAnswers>(() => {
        if (!form) {
            return {};
        }
        const values: Record<string, unknown> = { ...initialValues };
        for (const [name, state] of Object.entries<any>(formRef.value?.states ?? {})) {
            values[name] = state?.value;
        }
        return getAnswersFromValues(form, values);
    });

    function onVisibilityError() {
        toast.add({
            severity: 'error',
            summary: $t('form.visibility.error', 'An error occurred while updating the form'),
            life: 5000,
        });
    }

    const { visibility, settle: settleVisibility } = form
        ? useFormVisibility(form, answers, onVisibilityError)
        : { visibility: ref<FormVisibility>({ form: true, sections: {}, questions: {}, comments: {} }), settle: async () => {} };

    provide(FormRendererContextKey, {
        answers,
        visibility,
        registerLabels: labels.register,
    });

    /** Errors returned by the server with the rejected answers. They apply until the answer is changed or submitted again. */
    let serverErrors: Array<AnswerError & { answer: string }> = [];

    /** Add the errors of the server to the errors of the fields that are still visible and unchanged */
    function addServerErrors(errors: Record<string, Array<{ message: string }>>, current_answers: FormAnswers) {
        for (const { question_id, message, answer } of serverErrors) {
            const field = questionFieldName({ id: question_id });
            if (visibility.value.questions[question_id] !== false && !errors[field] && JSON.stringify(current_answers[question_id]) === answer) {
                errors[field] = [{ message }];
            }
        }
        return errors;
    }

    const resolver = ({ values }: { values: Record<string, unknown> }) => {
        if (!form) {
            return { values, errors: {} };
        }
        const current_answers = getAnswersFromValues(form, values);
        const errors = validateAnswers(form, current_answers, visibility.value, $t, { resolveLabel: labels.resolve });
        return { values, errors: addServerErrors(errors, current_answers) };
    };

    const isStepByStep = computed(() => form?.render_layout === 'step_by_step' && form.sections.length > 1);
    const currentSectionIndex = ref(0);
    const visibleSectionIndexes = computed(() => (form?.sections ?? [])
        .map((section, index) => ({ section, index }))
        .filter(({ section }) => visibility.value.sections[section.id] !== false)
        .map(({ index }) => index));
    const nextSectionIndex = computed(() => visibleSectionIndexes.value.find((index) => index > currentSectionIndex.value));
    const previousSectionIndex = computed(() => [...visibleSectionIndexes.value].reverse().find((index) => index < currentSectionIndex.value));

    const canSubmit = computed(() => visibility.value.form && (!isStepByStep.value || nextSectionIndex.value === undefined));
    const isSubmitting = ref(false);
    const submission = ref<FormSubmission | null>(null);
    const isChangingSection = ref(false);

    function isSectionDisplayed(index: number) {
        if (isStepByStep.value) {
            return index === currentSectionIndex.value;
        }
        return visibleSectionIndexes.value.includes(index);
    }

    function getSectionFields(section: RenderedSection) {
        return section.questions.map(questionFieldName);
    }

    async function scrollToFirstError() {
        await nextTick();
        const error = document.querySelector('.form-viewer .form-question .p-message');
        error?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }

    /**
     * Wait for the visibility of the current answers, as it determines which questions are validated and the next section
     * @returns False if the visibility could not be updated
     */
    async function ensureVisibility(): Promise<boolean> {
        try {
            await settleVisibility();
            return true;
        } catch {
            return false;
        }
    }

    async function goToNextSection() {
        if (isChangingSection.value) {
            return;
        }
        isChangingSection.value = true;
        try {
            if (await ensureVisibility()) {
                await validateAndShowNextSection();
            }
        } finally {
            isChangingSection.value = false;
        }
    }

    async function validateAndShowNextSection() {
        if (!form || nextSectionIndex.value === undefined) {
            return;
        }
        const fields = getSectionFields(form.sections[currentSectionIndex.value]);
        const result = await formRef.value?.validate(fields);
        const hasErrors = fields.some((field) => (result?.errors?.[field] ?? []).length > 0);
        if (hasErrors) {
            await scrollToFirstError();
            return;
        }
        currentSectionIndex.value = nextSectionIndex.value;
        window.scrollTo({ top: 0, behavior: 'smooth' });
    }

    function goToPreviousSection() {
        if (previousSectionIndex.value !== undefined) {
            currentSectionIndex.value = previousSectionIndex.value;
        }
    }

    async function onSubmit() {
        if (!form || isSubmitting.value) {
            return;
        }
        isSubmitting.value = true;
        try {
            // The form may not be submittable anymore once the visibility is up to date
            if (await ensureVisibility() && canSubmit.value) {
                await validateAndSubmit();
            }
        } finally {
            isSubmitting.value = false;
        }
    }

    /**
     * Validate the whole form and show the first error
     */
    async function validateForm(): Promise<boolean> {
        if (!form) {
            return false;
        }
        const { errors } = await formRef.value.validate();
        const hasErrors = (fields: string[]) => fields.some((field) => (errors?.[field] ?? []).length > 0);
        if (hasErrors(form.sections.flatMap(getSectionFields))) {
            if (isStepByStep.value) {
                // Go back to the first section containing an error
                const index = visibleSectionIndexes.value.find((index) => hasErrors(getSectionFields(form.sections[index])));
                if (index !== undefined) {
                    currentSectionIndex.value = index;
                }
            }
            await scrollToFirstError();
            return false;
        }
        return true;
    }

    async function validateAndSubmit() {
        // The validation done by the form before the submit event may have used an outdated visibility
        serverErrors = [];
        if (!form || !await validateForm()) {
            return;
        }

        try {
            submission.value = await submitFormAnswers(form, answers.value);
            window.scrollTo({ top: 0 });
        } catch (error) {
            await showSubmissionError(error);
        }
    }

    async function showSubmissionError(error: unknown) {
        const errors = error instanceof InvalidAnswersError ? error.errors : [];
        serverErrors = errors.map((entry) => ({ ...entry, answer: JSON.stringify(answers.value[entry.question_id]) }));
        if (errors.length && !await validateForm()) {
            return;
        }
        // No field can display the error
        toast.add({
            severity: 'error',
            summary: $t('form.submit.error', 'An error occurred while submitting the form'),
            detail: errors.map(({ question_name, message }) => `${question_name}: ${message}`).join('\n') || undefined,
            life: 5000,
        });
    }
</script>

<template>
    <section class="form-viewer flex justify-center overflow-y-auto">
        <FormSubmissionResult v-if="submission" :submission="submission"></FormSubmissionResult>
        <!-- Only hidden after the submission, as unmounting the form would reset the answers and evaluate the visibility again -->
        <div v-if="form" v-show="!submission" class="mt-4 w-full max-w-4xl flex flex-col gap-4">
            <header>
                <h1 class="text-heading-1">{{ form.name }}</h1>
                <div v-if="form.form_description" class="form-description" v-dompurify-html="form.form_description"></div>
            </header>
            <Form ref="rendererForm" :initialValues="initialValues" :resolver="resolver" :validateOnValueUpdate="true" @submit="onSubmit" class="flex flex-col gap-6">
                <div v-if="isStepByStep" class="text-sm opacity-75">
                    {{ $t('form.step_progress', { current: visibleSectionIndexes.indexOf(currentSectionIndex) + 1, total: visibleSectionIndexes.length }, 'Step {current} of {total}') }}
                </div>
                <!-- All sections are rendered so that hidden fields keep their value -->
                <FormSection v-for="(section, index) in form.sections" :key="section.id" v-show="isSectionDisplayed(index)"
                             :section="section" :showTitle="form.sections.length > 1"></FormSection>
                <div class="flex justify-end gap-2">
                    <Button v-if="isStepByStep && previousSectionIndex !== undefined" type="button" severity="secondary" icon="ti ti-arrow-left"
                            :label="$t('common.back', 'Back')" @click="goToPreviousSection"></Button>
                    <Button v-if="isStepByStep && nextSectionIndex !== undefined" type="button" icon="ti ti-arrow-right" iconPos="right" :loading="isChangingSection"
                            :label="$t('common.continue', 'Continue')" @click="goToNextSection"></Button>
                    <Button v-if="canSubmit" type="submit" icon="ti ti-send" :loading="isSubmitting"
                            :label="$t('common.submit', 'Submit')"></Button>
                </div>
            </Form>
        </div>
        <Card v-else class="place-self-start items-center w-full h-full">
            <template #header>
                <img src="/illustrations/not-found.svg" class="mx-auto max-w-80" alt=""/>
            </template>
            <template #title>
                {{ $t('form.not_found', 'The requested form was not found or you do not have access to it.') }}
            </template>
            <template #content>
                <Button type="button" severity="secondary" icon="ti ti-arrow-left" :label="$t('common.back', 'Back')" @click="$router.back()"></Button>
            </template>
        </Card>
    </section>
</template>

<style scoped></style>
