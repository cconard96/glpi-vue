<script setup lang="ts">
    /**
     * A single criteria row: link, field, operator and value.
     */
    import Button from '@cjdevstudios/bumblevue/button';
    import Select from '@cjdevstudios/bumblevue/select';
    import MultiSelect from '@cjdevstudios/bumblevue/multiselect';
    import InputText from '@cjdevstudios/bumblevue/inputtext';
    import DatePicker from '@cjdevstudios/bumblevue/datepicker';
    import { computed, inject } from 'vue';
    import { useI18n } from 'vue-i18n';
    import SearchCriteriaDropdownValue from '@/common/search/SearchCriteriaDropdownValue.vue';
    import { type CriterionRule, isMultipleOperator, isUnaryOperator, LINKS, type OperatorKey, OPERATORS_BY_KIND } from '@/common/search/searchCriteria';
    import { getCriteriaLabels, SEARCH_CRITERIA_CONTEXT } from '@/common/search/searchCriteriaContext';

    defineProps<{
        /** The first criterion of a group has no link displayed */
        first: boolean;
    }>();
    const emit = defineEmits<{
        (e: 'remove'): void;
    }>();
    const rule = defineModel<CriterionRule>({ required: true });

    const { t: $t } = useI18n();
    const context = inject(SEARCH_CRITERIA_CONTEXT)!;
    const { links, getOperatorLabel } = getCriteriaLabels($t);

    const link_options = LINKS.map((link) => ({ label: links[link], value: link }));

    const field_options = computed(() => {
        const groups = new Map<string | null, { label: string; items: Array<{ label: string; value: string }> }>();
        groups.set(null, { label: context.mainGroupLabel.value, items: [] });
        for (const field of context.fields.value) {
            if (!groups.has(field.group)) {
                groups.set(field.group, { label: field.group_label ?? field.group ?? '', items: [] });
            }
            // Nested field labels include the parent label so they are not ambiguous once selected (Ex: Name and Location › Name)
            groups.get(field.group)!.items.push({ label: field.label, value: field.key });
        }
        return [...groups.values()].filter((group) => group.items.length > 0);
    });

    const field = computed(() => (rule.value.field !== null ? context.fieldMap.value.get(rule.value.field) : undefined));

    const operator_options = computed(() => {
        if (!field.value) {
            return [];
        }
        const kind = field.value.kind;
        return OPERATORS_BY_KIND[kind].map((op) => ({ label: getOperatorLabel(op, kind), value: op }));
    });

    const boolean_options = [
        { label: $t('search.criteria.yes', 'Yes'), value: true },
        { label: $t('search.criteria.no', 'No'), value: false },
    ];

    const show_value = computed(() => field.value !== undefined && rule.value.operator !== null && !isUnaryOperator(rule.value.operator));
    const multiple = computed(() => isMultipleOperator(rule.value.operator));

    function update(changes: Partial<CriterionRule>) {
        rule.value = { ...rule.value, ...changes };
    }

    function onFieldChange(key: string | null) {
        const new_field = key !== null ? context.fieldMap.value.get(key) : undefined;
        const operator = new_field ? OPERATORS_BY_KIND[new_field.kind][0] : null;
        update({ field: key, operator, value: null });
    }

    function onOperatorChange(operator: OperatorKey) {
        let value = rule.value.value;
        // Convert the value between single and multiple values
        if (isMultipleOperator(operator) && !Array.isArray(value)) {
            value = value === null || value === undefined ? [] : [value];
        } else if (!isMultipleOperator(operator) && Array.isArray(value)) {
            value = value[0] ?? null;
        }
        update({ operator, value });
    }

    function onValueChange(value: unknown) {
        update({ value });
    }
</script>

<template>
    <div class="flex flex-wrap items-center gap-2" data-testid="search-criteria-rule">
        <Button
            icon="ti ti-square-rounded-minus"
            severity="secondary"
            variant="text"
            size="small"
            :title="$t('search.criteria.remove_rule', 'Remove rule')"
            :aria-label="$t('search.criteria.remove_rule', 'Remove rule')"
            @click="emit('remove')"
        />
        <Select
            v-if="!first"
            :modelValue="rule.link"
            :options="link_options"
            optionLabel="label"
            optionValue="value"
            size="small"
            class="w-28"
            :ariaLabel="$t('search.criteria.link.label', 'Link')"
            @update:modelValue="update({ link: $event })"
        />
        <div v-else class="w-28"></div>
        <Select
            :modelValue="rule.field"
            :options="field_options"
            optionLabel="label"
            optionValue="value"
            optionGroupLabel="label"
            optionGroupChildren="items"
            filter
            size="small"
            class="w-64"
            :placeholder="$t('search.criteria.select_field', 'Select a field')"
            :ariaLabel="$t('search.criteria.field', 'Field')"
            @update:modelValue="onFieldChange"
        >
            <template #optiongroup="slotProps">
                <span class="font-semibold">{{ slotProps.option.label }}</span>
            </template>
        </Select>
        <Select
            v-if="field"
            :modelValue="rule.operator"
            :options="operator_options"
            optionLabel="label"
            optionValue="value"
            size="small"
            class="w-52"
            :ariaLabel="$t('search.criteria.operator.label', 'Operator')"
            @update:modelValue="onOperatorChange"
        />
        <template v-if="show_value && field">
            <Select
                v-if="field.kind === 'boolean'"
                :modelValue="rule.value"
                :options="boolean_options"
                optionLabel="label"
                optionValue="value"
                size="small"
                class="w-32"
                :ariaLabel="$t('search.criteria.value', 'Value')"
                @update:modelValue="onValueChange"
            />
            <MultiSelect
                v-else-if="field.kind === 'enum' && multiple"
                :modelValue="rule.value"
                :options="field.enum_options"
                optionLabel="label"
                optionValue="value"
                display="chip"
                chipIcon="ti ti-circle-x self-baseline"
                size="small"
                class="min-w-60"
                :placeholder="$t('search.criteria.select_values', 'Select values')"
                :ariaLabel="$t('search.criteria.value', 'Value')"
                @update:modelValue="onValueChange"
            />
            <Select
                v-else-if="field.kind === 'enum'"
                :modelValue="rule.value"
                :options="field.enum_options"
                optionLabel="label"
                optionValue="value"
                size="small"
                class="min-w-60"
                :placeholder="$t('search.criteria.select_value', 'Select a value')"
                :ariaLabel="$t('search.criteria.value', 'Value')"
                @update:modelValue="onValueChange"
            />
            <SearchCriteriaDropdownValue
                v-else-if="field.kind === 'dropdown'"
                :key="`${field.key}-${multiple}`"
                :schema="field.dropdown_schema!"
                :multiple="multiple"
                :modelValue="rule.value as any"
                :ariaLabel="$t('search.criteria.value', 'Value')"
                @update:modelValue="onValueChange"
            />
            <DatePicker
                v-else-if="field.kind === 'date' || field.kind === 'datetime'"
                :modelValue="rule.value as Date | null"
                :showTime="field.kind === 'datetime'"
                hourFormat="24"
                showIcon
                showClear
                size="small"
                :ariaLabel="$t('search.criteria.value', 'Value')"
                @update:modelValue="onValueChange"
            />
            <InputText
                v-else
                :modelValue="(rule.value as string | null) ?? ''"
                :type="field.kind === 'number' ? 'number' : 'text'"
                size="small"
                class="w-64"
                :placeholder="$t('search.criteria.value', 'Value')"
                :aria-label="$t('search.criteria.value', 'Value')"
                @update:modelValue="onValueChange"
                @keydown.enter.prevent="context.search()"
            />
        </template>
    </div>
</template>
