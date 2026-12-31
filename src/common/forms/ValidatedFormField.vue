<script setup lang="ts" generic="P extends Record<string, any>">
    import { FormField } from "@cjdevstudios/bumblevue-forms";
    import Checkbox from '@cjdevstudios/bumblevue/checkbox';
    import Message from '@cjdevstudios/bumblevue/message';
    import { type Component, computed, inject } from "vue";
    import FieldSelect from "@/common/forms/FieldSelect.vue";
    import SelectableValueSelect from "@/common/forms/SelectableValueSelect.vue";

    const props = defineProps<{
        name: string;
        label?: string;
        helpText?: string;
        /** Display a mandatory marker next to the label */
        required?: boolean;
        as?: Component<{'$props': P}>;
        fieldProps?: P;
    }>();
    defineEmits<{
        (e: 'change', value: any): void;
    }>();

    /** Components which display their own label */
    const isSelectField = computed(() => ([FieldSelect, SelectableValueSelect] as unknown[]).includes(props.as));

</script>

<template>
    <FormField :name="name" v-slot="$slot">
        <component v-if="isSelectField" :is="as" v-bind="{...fieldProps, label: required && label ? `${label} *` : label}" @change="$emit('change', $event.value)"></component>
        <!-- TODO support FloatLabel for non-FieldSelect components similar to how FieldSelect handles it. Maybe move the logic out of FieldSelect if all forms use the AdvancedForm component and this instead of Form/FormField? -->
        <label v-else-if="as && label" :class="props.as === Checkbox ? 'items-start!' : ''">
            <span>
                {{ label }}
                <span v-if="required" class="text-red-500" aria-hidden="true">*</span>
                <span v-if="helpText" v-tooltip="helpText">
                    <i class="ti ti-info-circle"></i>
                </span>
            </span>
             <component :is="as" v-bind="fieldProps">
                 <template v-for="(_, slotName) in $slots" #[slotName]="slotProps">
                     <slot :name="slotName" v-bind="slotProps ?? {}" />
                 </template>
             </component>
        </label>
        <component v-else-if="as" :is="as" v-bind="fieldProps">
            <template v-for="(_, slotName) in $slots" #[slotName]="slotProps">
                <slot :name="slotName" v-bind="slotProps ?? {}" />
            </template>
        </component>
        <slot v-else></slot>
        <Message v-if="$slot.invalid" severity="error" size="small" variant="simple" v-text="$slot.error?.message"></Message>
    </FormField>
</template>

<style scoped>

</style>