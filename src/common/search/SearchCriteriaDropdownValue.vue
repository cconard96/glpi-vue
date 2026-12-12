<script setup lang="ts">
    /**
     * Value picker for criteria on foreign keys (Ex: location.id).
     * The options are fetched from the HL API, filtered on the server while typing.
     * The labels of the selected options are kept so they are still displayed after the options are filtered.
     */
    import Select from '@cjdevstudios/bumblevue/select';
    import MultiSelect from '@cjdevstudios/bumblevue/multiselect';
    import { computed, ref, watch } from 'vue';
    import { useDebounceFn } from '@vueuse/core';
    import { useI18n } from 'vue-i18n';
    import { useDropdown } from '@/common/useDropdown';
    import { useDataHelper } from '@/common/useDataHelper';
    import { USER_DISPLAY_FIELDS } from '@/common/search/fieldPresentation';

    interface Option {
        id: number;
        name: string;
    }

    const props = defineProps<{
        schema: string;
        multiple?: boolean;
        ariaLabel?: string;
    }>();

    const model = defineModel<number | number[] | null>();
    const { t: $t } = useI18n();

    const { formatUsername } = useDataHelper();

    /** Fields and label of the options. Users are displayed with formatUsername since the "name" of users is not reliable. */
    const fetch_options =
        props.schema === 'User' ? { fields: USER_DISPLAY_FIELDS, name_field: (user: any) => formatUsername(user) } : { fields: ['id', 'name'], name_field: 'name' as string | ((item: any) => string) };

    const OPTIONS_LIMIT = 50;
    const fetched_options = ref<Option[]>([]);
    const known_options = ref(new Map<number, Option>());
    const { getDropdownOptions, loading } = useDropdown(props.schema, fetched_options, ref(''), fetch_options);
    let loaded_term: string | null = null;

    const selected_ids = computed(() => (Array.isArray(model.value) ? model.value : model.value !== null && model.value !== undefined ? [model.value] : []));

    /** Fetched options plus the selected options which are not in the fetched ones */
    const options = computed(() => {
        const selected = selected_ids.value.filter((id) => !fetched_options.value.some((o) => o.id === id)).map((id) => known_options.value.get(id) ?? { id, name: String(id) });
        return [...selected, ...fetched_options.value];
    });

    async function load(term: string) {
        // The term is embedded in an RSQL value by useDropdown without escaping, so remove any special characters
        const sanitized = term.replace(/['"\\*%;,()]/g, '').trim();
        if (loaded_term === sanitized) {
            return;
        }
        loaded_term = sanitized;
        loading.value = true;
        try {
            let result: Option[];
            if (props.schema === 'User' && sanitized) {
                // Users have no "name" property to filter on (used by useDropdown), so filter on the fields used for the label instead
                const condition = ['username', 'firstname', 'realname'].map((field) => `${field}=ilike='*${sanitized}*'`).join(',');
                result = await useDropdown(props.schema, ref([]), ref(''), { ...fetch_options, condition: `(${condition})` }).getDropdownOptions(ref(''), 0, OPTIONS_LIMIT);
            } else {
                result = await getDropdownOptions(ref(sanitized ? `*${sanitized}*` : ''), 0, OPTIONS_LIMIT);
            }
            if (loaded_term === sanitized) {
                fetched_options.value = result;
                result.forEach((o) => known_options.value.set(o.id, o));
            }
        } catch (e) {
            console.error(`Failed to load the options for ${props.schema}`, e);
            loaded_term = null;
        } finally {
            loading.value = false;
        }
    }

    /** Fetch the labels of selected values which were not loaded yet (Ex: restored criteria) */
    const requested_ids = new Set<number>();
    watch(
        selected_ids,
        async (ids) => {
            const missing = ids.filter((id) => typeof id === 'number' && !known_options.value.has(id) && !requested_ids.has(id));
            if (missing.length === 0) {
                return;
            }
            missing.forEach((id) => requested_ids.add(id));
            const { getDropdownOptions: getSelectedOptions } = useDropdown(props.schema, ref([]), ref(''), {
                condition: `id=in=(${missing.join(',')})`,
                ...fetch_options,
            });
            try {
                const result = await getSelectedOptions(ref(''), 0, missing.length);
                result.forEach((o) => known_options.value.set(o.id, o));
            } catch (e) {
                console.error(`Failed to load the selected options for ${props.schema}`, e);
            }
        },
        { immediate: true },
    );

    const onFilter = useDebounceFn((event: { value: string }) => load(event.value ?? ''), 300);
</script>

<template>
    <MultiSelect
        v-if="multiple"
        v-model="model"
        :options="options"
        optionLabel="name"
        optionValue="id"
        filter
        :loading="loading"
        display="chip"
        :maxSelectedLabels="3"
        :placeholder="$t('search.criteria.select_values', 'Select values')"
        :ariaLabel="ariaLabel"
        class="min-w-60"
        @show="load('')"
        @filter="onFilter"
    />
    <Select
        v-else
        v-model="model"
        :options="options"
        optionLabel="name"
        optionValue="id"
        filter
        showClear
        :loading="loading"
        :placeholder="$t('search.criteria.select_value', 'Select a value')"
        :ariaLabel="ariaLabel"
        class="min-w-60"
        @show="load('')"
        @filter="onFilter"
    />
</template>
