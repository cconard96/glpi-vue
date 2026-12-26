<script setup lang="ts">
    import Button from "@cjdevstudios/bumblevue/button";
    import SelectButton from "@cjdevstudios/bumblevue/selectbutton";
    import Popover from "@cjdevstudios/bumblevue/popover";
    import Listbox from "@cjdevstudios/bumblevue/listbox";
    import { computed, inject, ref, useTemplateRef } from "vue";
    import { useSearch } from "@/common/search/useSearch.ts";

    const props = defineProps<{
        searchOptions: any,
        /** The columns displayed by default (from the default search options). The search fallback columns are used if not set. */
        defaultDisplayedFields?: string[],
    }>();
    const showCriteria = defineModel<boolean>('showCriteria');

    const columnSelectionPopover = useTemplateRef<InstanceType<typeof Popover>>('columnSelectionPopover');
    const search = inject<Awaited<ReturnType<typeof useSearch>>>('search');
    const availableColumns = search?.getAvailableColumns();

    const availableColumnsOptions = computed<Array<{
        key: string,
        label: string,
    }>>(() => {
        if (!availableColumns) {
            return [];
        }
        // availableColumns is a plain object with keys referring to the field name
        return Object.entries(availableColumns).map(([key, value]) => ({
            key: key,
            label: value.header,
        }));
    });

    /**
     * The columns selected in the popover.
     * They are only applied when the popover is closed to avoid a search request for each change.
     */
    const pendingColumns = ref<string[]>([]);

    const currentColumns = (): string[] => [...(search?.computedOptions.value.displayedFields ?? [])];

    const onColumnsPopoverShow = (): void => {
        pendingColumns.value = currentColumns();
    }

    const onColumnsPopoverHide = (): void => {
        if (JSON.stringify(pendingColumns.value) === JSON.stringify(currentColumns())) {
            return;
        }
        search?.updateDisplayedColumns([...pendingColumns.value]);
        search?.persistSearchOptions();
    }

    const resetColumns = (): void => {
        pendingColumns.value = [...(props.defaultDisplayedFields ?? search?.getFallbackDisplayedFields() ?? [])];
        // immediately close the popover to apply the reset columns
        columnSelectionPopover.value?.hide();
    }
</script>

<template>
    <div class="flex justify-between">
        <div class="flex gap-2">
            <Button :icon="showCriteria ? 'ti ti-filter-off' : 'ti ti-filter'" severity="secondary" variant="text" size="small"
                    :title="showCriteria ? $t('search.criteria.hide', 'Hide search criteria') : $t('search.criteria.show', 'Show search criteria')"
                    :aria-label="showCriteria ? $t('search.criteria.hide', 'Hide search criteria') : $t('search.criteria.show', 'Show search criteria')"
                    :aria-expanded="showCriteria" @click="showCriteria = !showCriteria"/>
            <SelectButton
                @update:model-value="searchOptions.isDeleted = $event ?? false; search?.persistSearchOptions()"
                :modelValue="searchOptions.isDeleted ?? false"
                size="small"
                :options="[
                    {label: $t('search.item_status.active', 'Active'), value: false},
                    {label: $t('search.item_status.deleted', 'Deleted'), value: true}
                ]" optionLabel="label" optionValue="value"/>
            <slot name="additional-search-controls"></slot>
        </div>
        <div class="flex gap-2">
            <Button icon="ti ti-table-row" size="small" severity="secondary" variant="text"
                    :title="$t('search.configure_columns', 'Configure columns')" :aria-label="$t('search.configure_columns', 'Configure columns')"
                    @click="columnSelectionPopover?.toggle($event)">
            </Button>
            <Popover ref="columnSelectionPopover" @show="onColumnsPopoverShow" @hide="onColumnsPopoverHide">
                <div class="flex flex-col gap-2" data-testid="search-columns-popover">
                    <Listbox
                        v-model="pendingColumns"
                        :options="availableColumnsOptions"
                        optionLabel="label" optionValue="key"
                        multiple checkmark
                        filter :filterPlaceholder="$t('search.columns.filter', 'Search columns')"
                        :ariaLabel="$t('search.configure_columns', 'Configure columns')"
                    >
                        <template #option="{ option }">
                            <span v-text="option.label"></span>
                        </template>
                    </Listbox>
                    <div class="flex justify-end">
                        <Button icon="ti ti-restore" :label="$t('search.columns.reset', 'Reset to default')" size="small" severity="secondary" variant="text" @click="resetColumns"/>
                    </div>
                </div>
            </Popover>
        </div>
    </div>
</template>

<style scoped></style>
