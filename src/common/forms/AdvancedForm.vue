<script setup lang="ts">
    import { Form, FormSubmitEvent } from "@cjdevstudios/bumblevue-forms";
    import { FormResolverOptions } from "@cjdevstudios/bumblevue-forms/form";
    import { useOpenAPIForm } from "@/common/useOpenAPIForm.ts";
    import { computed, useTemplateRef, watch } from "vue";
    import { useApi } from "@/common/api/useApi.ts";
    import { SchemaName } from "@/types";

    const props = defineProps<{
        schemaName: SchemaName;
        initialValues: Record<string, any>;
        resolver?: (e: FormResolverOptions) => Promise<Record<string, any>> | Record<string, any> | undefined;
    }>();
    const emit = defineEmits<{
        (e: 'submit', event: FormSubmitEvent): void;
        (e: 'stateChanged', state: Record<string, any>): void;
    }>();

    const { getComponentSchema } = useApi();
    const schema = await getComponentSchema(props.schemaName);
    const { resolveFields } = useOpenAPIForm(schema);
    const formRef = useTemplateRef<typeof Form>('formRef');

    const formattedInitialValues = computed(() => {
        const formatted_data = { ...props.initialValues };
        for (const [key, value] of Object.entries(formatted_data)) {
            if (typeof schema.properties === 'object' && schema.properties[key] && schema.properties[key].type === 'string' && (schema.properties[key].format === 'date' || schema.properties[key].format === 'date-time')) {
                // Convert date-time strings to Date objects for easier use with date pickers
                formatted_data[key] = value ? new Date(value as string) : null;
            }
        }
        return formatted_data;
    });

    watch(() => formRef.value?.states, (states) => {
        emit('stateChanged', states);
    }, { deep: true });
</script>

<template>
    <Form ref="formRef" v-bind="$props" :initialValues="formattedInitialValues" :resolver="resolver ?? resolveFields" @submit="$emit('submit', $event)">
        <slot></slot>
    </Form>
</template>

<style scoped>

</style>