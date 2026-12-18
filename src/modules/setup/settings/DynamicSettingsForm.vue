<script setup lang="ts">
    import { computed } from "vue";
    import { defaultScopeSchemas, getSettingSchema, useSettings } from "./useSettings.ts";
    import FormFields from "@/common/forms/FormFields.vue";
    import AdvancedForm from "@/common/forms/AdvancedForm.vue";
    import ValidatedFormField from "@/common/forms/ValidatedFormField.vue";

    const props = defineProps<{
        context: string,
        category: string,
        scope: keyof typeof defaultScopeSchemas,
        /** ID of the Entity/Profile/User the settings belong to. Not used for global settings. Defaults to the current user for user settings. */
        itemId?: number,
    }>();

    const { getSettingDefinitions, getSettingValues } = useSettings();
    const settingDefinitions = computed(() => getSettingDefinitions(props.context, props.scope, props.category));
    const settings = await getSettingValues(props.context, props.scope, props.category, props.itemId);
    // Forms are validated against a single schema. Settings shown together are expected to share one.
    const schemaName = computed(() => {
        const first = settingDefinitions.value[0];
        return first ? getSettingSchema(first) : defaultScopeSchemas[props.scope];
    });
</script>

<template>
    <section>
        <AdvancedForm :schema-name="schemaName" :initial-values="settings">
            <FormFields :columns="1">
                <ValidatedFormField v-for="setting in settingDefinitions" :key="setting.name"
                                    :name="setting.name" :label="setting.label" :as="setting.field.component"
                                    :fieldProps="setting.field.props" :helpText="setting.field?.helpText">
                </ValidatedFormField>
            </FormFields>
        </AdvancedForm>
    </section>
</template>

<style scoped>

</style>