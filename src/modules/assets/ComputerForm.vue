<script setup lang="ts">
    import type { FormSubmitEvent } from '@cjdevstudios/bumblevue-forms';
    import Button from "@cjdevstudios/bumblevue/button";
    import InputText from "@cjdevstudios/bumblevue/inputtext";
    import Textarea from "@cjdevstudios/bumblevue/textarea";
    import { useToast } from "@cjdevstudios/bumblevue/usetoast";
    import { inject } from "vue";
    import FieldSelect from "@/common/forms/FieldSelect.vue";
    import SelectableValueSelect from "@/common/forms/SelectableValueSelect.vue";
    import FormFields from "@/common/forms/FormFields.vue";
    import { useDataHelper } from "@/common/useDataHelper";
    import { type useAsset } from "@/modules/assets/useAsset.js";
    import AdvancedForm from "@/common/forms/AdvancedForm.vue";
    import ValidatedFormField from "@/common/forms/ValidatedFormField.vue";

    const mainItem: ReturnType<typeof useAsset<'Computer'>> = inject('mainItem');
    const { formatUsername, formatDateTime } = useDataHelper();
    const toast = useToast();
    const initialValues = mainItem.item.value;

    /**
     * Props for the properties supported by the SelectableValues query (`x-selectable` in the OpenAPI schema).
     */
    function selectableProps(property: keyof typeof initialValues, treeMode = false) {
        return { schemaName: 'Computer', property, itemId: mainItem.item.value.id, treeMode };
    }

    function onFormSubmit(event: FormSubmitEvent) {
        if (!event.valid) {
            return;
        }
        mainItem.createOrUpdateItem(event.values, toast);
    }
</script>

<template>
    <section class="h-full overflow-y-auto">
        <AdvancedForm schemaName="Computer" :initialValues="initialValues" class="flex flex-col gap-4 w-full sm-w-56 px-4" @submit="onFormSubmit">
            <FormFields>
                <ValidatedFormField name="name" label="Name" :as="InputText" :fieldProps="{type: 'text'}"></ValidatedFormField>
                <ValidatedFormField name="status" label="Status" :as="SelectableValueSelect" :fieldProps="selectableProps('status', true)"></ValidatedFormField>
                <ValidatedFormField name="location" label="Location" :as="SelectableValueSelect" :fieldProps="selectableProps('location', true)"></ValidatedFormField>
                <ValidatedFormField name="type" label="Type" :as="SelectableValueSelect" :fieldProps="selectableProps('type')"></ValidatedFormField>
                <ValidatedFormField name="user_tech" label="Technician in charge" :as="FieldSelect"
                                    :fieldProps="{type: 'User', fields: ['id', 'username', 'realname', 'firstname'], name_field: (opt) => formatUsername(opt)}">
                </ValidatedFormField>
                <ValidatedFormField name="manufacturer" label="Manufacturer" :as="SelectableValueSelect" :fieldProps="selectableProps('manufacturer')"></ValidatedFormField>
                <ValidatedFormField name="group_tech" label="Technician group in charge" :as="FieldSelect" :fieldProps="{type: 'Group', multiple: true}"></ValidatedFormField>
                <ValidatedFormField name="model" label="Model" :as="SelectableValueSelect" :fieldProps="selectableProps('model')"></ValidatedFormField>
                <ValidatedFormField name="contact_num" label="Alternate username number" :as="InputText" :fieldProps="{type: 'text'}"></ValidatedFormField>
                <ValidatedFormField name="serial" label="Serial number" :as="InputText" :fieldProps="{type: 'text'}"></ValidatedFormField>
                <ValidatedFormField name="contact" label="Alternate username" :as="InputText" :fieldProps="{type: 'text'}"></ValidatedFormField>
                <ValidatedFormField name="otherserial" label="Inventory number" :as="InputText" :fieldProps="{type: 'text'}"></ValidatedFormField>
                <ValidatedFormField name="user" label="User" :as="FieldSelect"
                                    :fieldProps="{type: 'User', fields: ['id', 'username', 'realname', 'firstname'], name_field: (opt) => formatUsername(opt)}">
                </ValidatedFormField>
                <ValidatedFormField name="network" label="Network" :as="SelectableValueSelect" :fieldProps="selectableProps('network')"></ValidatedFormField>
                <ValidatedFormField name="group" label="Group" :as="FieldSelect" :fieldProps="{type: 'Group', multiple: true}"></ValidatedFormField>
                <ValidatedFormField name="uuid" label="UUID" :as="InputText" :fieldProps="{type: 'text'}"></ValidatedFormField>
                <ValidatedFormField name="comment" label="Comments" :as="Textarea" :fieldProps="{rows: 3}"></ValidatedFormField>
                <ValidatedFormField name="autoupdatesystem" label="Update source" :as="SelectableValueSelect" :fieldProps="selectableProps('autoupdatesystem')"></ValidatedFormField>
            </FormFields>
            <div class="flex flex-row-reverse gap-x-2">
                <Button v-if="mainItem.item.value.id && mainItem.canUpdateItem()" type="submit" label="Save" icon="ti ti-device-floppy" class="me-2"></Button>
                <Button v-if="mainItem.item.value.id && mainItem.canDeleteItem()" type="submit" severity="warn" variant="outlined" label="Put in trashbin" icon="ti ti-trash"></Button>
                <Button v-if="!mainItem.item.value.id && mainItem.getDefinition().canCreate()" type="submit" label="Add" icon="ti ti-plus"></Button>
            </div>
        </AdvancedForm>
        <footer class="flex">
            <div class="flex flex-col">
                <span v-if="mainItem.item.value.date_creation" class="me-4 text-sm text-surface-500">Created on {{ formatDateTime(mainItem.item.value.date_creation) }}</span>
                <span v-if="mainItem.item.value.date_mod" class="text-sm text-surface-500">Last modified on {{ formatDateTime(mainItem.item.value.date_mod) }}</span>
            </div>
        </footer>
    </section>
</template>

<style scoped>

</style>