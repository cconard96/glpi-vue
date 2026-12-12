<script setup lang="ts">
    import DataTable, { DataTablePageEvent } from '@cjdevstudios/bumblevue/datatable';
    import Column from '@cjdevstudios/bumblevue/column';
    import Message from '@cjdevstudios/bumblevue/message';
    import Card from '@cjdevstudios/bumblevue/card';
    import { useApi } from '@/common/api/useApi.ts';
    import { computed, onMounted, PropType, ref, watch, provide, onErrorCaptured, toRaw } from "vue";
    import { useRoute } from 'vue-router';
    import { components } from "../../../data/hlapiv2_schema";
    import { useI18n } from "vue-i18n";
    import { SearchOptions, useSearch } from "@/common/search/useSearch.ts";
    import SearchCriteriaBuilder from "@/common/search/SearchCriteriaBuilder.vue";
    import { type Criterion, createRule, fromRSQL, getFieldDefinitions, toRSQL } from "@/common/search/searchCriteria";
    import SearchHeader from "@/common/search/SearchHeader.vue";
    import SearchCell from "@/common/search/SearchCell.vue";
    import CompleteSearchError from "@/common/search/error/CompleteSearchError.vue";

    const { component_module, itemtype, defaultSearchOptions } = defineProps({
        component_module: {
            type: String,
            required: true
        },
        itemtype: {
            type: String as PropType<keyof components['schemas']>,
            required: true
        },
        defaultSearchOptions: {
            type: Object as PropType<SearchOptions>,
            default: () => ({})
        },
    });

    const { getComponentSchema, normalizeComponentName } = useApi();
    const { t: $t } = useI18n();
    const route = useRoute();

    /**
     * Copy search options so the search never shares (and mutates) the object given by the parent component.
     * Search options only contain JSON values.
     */
    function cloneSearchOptions(options: SearchOptions | undefined): SearchOptions {
        return JSON.parse(JSON.stringify(toRaw(options ?? {})));
    }

    // Must be called before the first await, otherwise the exposed functions are not available to the parent component.
    // The functions are hoisted and only use the state defined below when called (after the component is set up).
    defineExpose({ updateSearchOptions, resetCriteria });

    const schema_name = await normalizeComponentName(itemtype);
    const raw_schema = await getComponentSchema(schema_name);
    // Computed so the labels follow the current language
    const criteria_fields = computed(() => getFieldDefinitions(raw_schema, schema_name));
    const criteria = ref<Criterion[]>([createRule()]);
    /** The current filter when it cannot be represented by the criteria builder */
    const unparsed_filter = ref<string | null>(null);
    const show_criteria = ref(true);
    const searchOptions = ref<SearchOptions>(defaultSearchOptions ? cloneSearchOptions(defaultSearchOptions) : {
        rsqlFilter: '',
        start: 0,
        limit: 20,
        isDeleted: false,
    });
    const limitOptions = [5, 10, 20, 30, 40, 50, 60, 70, 80, 90, 100, 500, 1000];

    const search = await useSearch(itemtype, searchOptions, {
        restoreSearchOptions: true,
    });
    provide('search', search);
    const { loading, results, errors, paginationData, computedOptions, displayedColumns, persistSearchOptions } = search;

    // Get all columns, which are the properties of the schema.
    // For recursive/nested properties, use dot notation for now
    const columns = computed(() => {
        if (!computedOptions.value.displayedFields) {
            return [];
        }
        const c: Array<{field: string, header: string, type: string, format: string}> = [];
        for (const [key, value] of Object.entries(computedOptions.value.displayedFields)) {
            if (key === 'content' || key === 'is_deleted') {
                continue;
            }
            if (value.type === 'array' || value.type === 'object' || key.includes('.')) {
                continue;
            }
            c.push({
                field: key,
                header: key,
                type: value.type,
                format: value.format || value.type
            });
        }
        return c;
    });

    /** Update the criteria builder to match a filter which was not built with it (restored or default search options) */
    function syncCriteriaFromFilter(rsql: string) {
        const parsed = fromRSQL(rsql, criteria_fields.value);
        if (parsed === null) {
            criteria.value = [createRule()];
            unparsed_filter.value = rsql;
            return;
        }
        criteria.value = parsed.length > 0 ? parsed : [createRule()];
        unparsed_filter.value = null;
    }

    // The search options may have been restored by useSearch
    syncCriteriaFromFilter(searchOptions.value.rsqlFilter ?? '');
    watch(() => searchOptions.value.rsqlFilter ?? '', (rsql) => {
        // Don't rebuild the criteria if the filter came from the builder
        if (toRSQL(criteria.value, criteria_fields.value) !== rsql) {
            syncCriteriaFromFilter(rsql);
        }
    });

    function applyCriteria(rsql: string) {
        unparsed_filter.value = null;
        if (searchOptions.value.rsqlFilter === rsql) {
            // Same filter, refresh the results anyway
            searchOptions.value = { ...searchOptions.value, start: 0 };
        }
        searchOptions.value.rsqlFilter = rsql;
        persistSearchOptions();
    }

    /**
     * Reset to the default search options given by the parent component.
     * They are read when resetting since the parent may change them (Ex: the current queue in the assistance search).
     */
    function resetCriteria() {
        searchOptions.value = { ...cloneSearchOptions(defaultSearchOptions), start: 0 };
        // The filter may not have changed, so the criteria are not necessarily updated by the filter watcher
        syncCriteriaFromFilter(searchOptions.value.rsqlFilter ?? '');
        persistSearchOptions();
    }

    /**
     * Merge search options into the current ones (Ex: when the parent component changes the queue).
     * These are not persisted.
     */
    function updateSearchOptions(options: Partial<SearchOptions>) {
        searchOptions.value = { ...searchOptions.value, ...cloneSearchOptions(options) };
    }


    onMounted(() => {
        //TODO Use "Search {itemtype}" as title and translate it. Need to know the itemtype's label here.
        document.title = $t('search.title', 'Search');
    });

    const updatePage = (event: DataTablePageEvent) => {
        searchOptions.value.start = event.first;
        searchOptions.value.limit = event.rows;
    }
</script>

<template>
    <div class="flex flex-col overflow-hidden">
        <Message v-if="show_criteria && unparsed_filter" severity="warn" size="small" class="mb-2" data-testid="search-unparsed-filter">
            {{ $t('search.criteria.unparsed_filter', 'The current filter cannot be edited with the search criteria:') }}
            <code class="break-all">{{ unparsed_filter }}</code>
        </Message>
        <SearchCriteriaBuilder v-show="show_criteria" v-model="criteria" class="mb-2" :fields="criteria_fields" :mainGroupLabel="itemtype" @search="applyCriteria" @reset="resetCriteria"/>
        <DataTable
            class="flex-1"
            lazy
            :loading="loading"
            :value="results ?? []" scrollable scrollHeight="flex"
            paginator :first="computedOptions?.start" :rows="computedOptions.limit" :totalRecords="paginationData?.totalCount ?? 0"
            :rowsPerPageOptions="limitOptions"
            @page="updatePage"
            layout="list"
        >
            <template #header>
                <SearchHeader :searchOptions="searchOptions" :defaultDisplayedFields="defaultSearchOptions?.displayedFields" v-model:showCriteria="show_criteria">
                    <template #additional-search-controls>
                        <slot name="additional-search-controls"></slot>
                    </template>
                </SearchHeader>
            </template>
            <template #empty>
                <Message v-if="errors.length === 0" severity="info">{{ $t('search.no_results_found', 'No results found') }}</Message>
                <CompleteSearchError v-else :errors="errors"/>
            </template>
            <Column v-for="col of displayedColumns" :key="col.field" :field="col.field" :header="col.header">
                <template #body="slotProps">
                    <SearchCell :column="col" :row="slotProps.data"
                                :link="col.field === 'id' || col.field === 'name' ? `/${component_module}/${itemtype}/${slotProps.data.id}` : null"/>
                </template>
            </Column>
        </DataTable>
    </div>
</template>

<style scoped>

</style>