<script setup lang="ts">
    /**
     * TODO The input is disabled because the API does not support submitting files yet
     */
    import Message from "@cjdevstudios/bumblevue/message";
    import ValidatedFormField from "@/common/forms/ValidatedFormField.vue";
    import FileAnswerInput from "@/modules/assistance/forms/questions/inputs/FileAnswerInput.vue";
    import { questionFieldName } from "@/modules/assistance/forms/viewer/formRendererContext";
    import type { RenderedQuestion } from "@/modules/assistance/forms/types";

    defineProps<{
        question: RenderedQuestion
    }>();
</script>

<template>
    <ValidatedFormField :name="questionFieldName(question)" :label="question.name" :required="question.is_mandatory" :as="FileAnswerInput"
                        :fieldProps="{ disabled: true }"></ValidatedFormField>
    <Message severity="warn" size="small">
        {{ question.is_mandatory
            ? $t('form.questions.file.unsupported_mandatory', 'Files cannot be submitted here yet. This form requires a file, so it cannot be submitted from this page.')
            : $t('form.questions.file.unsupported', 'Files cannot be submitted here yet. You can still submit the form without a file.') }}
    </Message>
</template>

<style scoped></style>
