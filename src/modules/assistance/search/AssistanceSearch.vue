<script setup lang="ts">
    import Button from "@cjdevstudios/bumblevue/button";
    import Popover from "@cjdevstudios/bumblevue/popover";
    import Listbox from "@cjdevstudios/bumblevue/listbox";
    import SearchComponent from "@/common/search/SearchComponent.vue";
    import { AssistanceItemStatus, AssistanceType } from "@/modules/assistance/timeline/useAssistanceItem.ts";
    import { useSessionStore } from "@/common/useSessionStore.ts";
    import { useI18n } from "vue-i18n";
    import { computed, ref, useTemplateRef } from "vue";
    import { SearchOptions } from "@/common/search/useSearch.ts";

    const props = defineProps<{
        itemtype: AssistanceType;
    }>();

    const { getActiveProfile } = useSessionStore();
    const { t: $t } = useI18n();

    const default_filters = {
        'Ticket': "status.id=out=(5,6)",
        'Change': "status.id=out=(5,6,8,13,14)",
        'Problem': "status.id=out=(5,6,9)",
    };
    const defaultDisplayedFields = {
        'Ticket': ['id', 'name', 'status', 'priority', 'user_recipient', 'date_mod', 'date_creation'],
        'Change': ['id', 'name', 'status', 'priority', 'user_recipient', 'date_mod', 'date_creation'],
        'Problem': ['id', 'name', 'status', 'priority', 'user_recipient', 'date_mod', 'date_creation'],
    };

    /** The search options without the queue options */
    const baseSearchOptions: SearchOptions = {
        rsqlFilter: default_filters[props.itemtype],
        displayedFields: defaultDisplayedFields[props.itemtype],
        sort: 'date_creation:desc',
        isDeleted: false
    };

    const searchComponentRef = useTemplateRef<{ updateSearchOptions: (options: Partial<SearchOptions>) => void }>('searchComponentRef');
    const queuePopoverRef = useTemplateRef<typeof Popover>('queuePopoverRef');
    const queues: {
        [key in AssistanceType]?: {
            [key: string]: {
                label: string;
                filter: string;
                sort?: string;
            }
        }
    } = {
        'Ticket': {
            // No queues related to assigned team members yet because of an API limitation
            'default': {
                // All tickets sorted by most recently updated first
                label: $t('assistance.queues.ticket.default', 'Default'),
                filter: default_filters['Ticket'],
                sort: 'date_mod:desc',
            },
        },
        'Change': {
            'default': {
                label: $t('assistance.queues.change.default', 'Default'),
                filter: default_filters['Change'],
                sort: 'date_creation:desc',
            },
        },
        'Problem': {
            'default': {
                label: $t('assistance.queues.problem.default', 'Default'),
                filter: default_filters['Problem'],
                sort: 'date_creation:desc',
            },
        },
    };

    if (getActiveProfile.interface === 'central') {
        queues['Ticket']['triage'] = {
            // Unassigned tickets sorted by oldest first
            label: $t('assistance.queues.ticket.triage', 'Triage'),
            filter: `status.id==${AssistanceItemStatus.NEW}`,
            sort: 'date_creation:asc',
        };
        queues['Ticket']['recent_solved'] = {
            // Tickets solved in the last 7 days sorted by most recent first
            label: $t('assistance.queues.ticket.recent_solved', 'Recently Solved'),
            filter: `status.id=in=(${AssistanceItemStatus.SOLVED}, ${AssistanceItemStatus.CLOSED});date_solve=gt=${new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString()}`,
            sort: 'date_solve:desc',
        };
    }

    /** The current queue. It is not persisted, so the default queue is always active when the search is opened. */
    const currentQueue = ref('default');

    const queueSearchOptions = computed<Partial<SearchOptions>>(() => {
        const queueData = queues[props.itemtype]?.[currentQueue.value];
        if (!queueData) {
            return {};
        }
        return {
            rsqlFilter: queueData.filter,
            ...(queueData.sort ? { sort: queueData.sort } : {}),
        };
    });

    /** The default search options (also used when resetting the criteria): the base options with the current queue options merged in */
    const searchOptions = computed<SearchOptions>(() => ({
        ...baseSearchOptions,
        ...queueSearchOptions.value,
    }));

    const changeQueue = (queue: string | null) => {
        // The Listbox emits null when the selected queue is clicked again
        if (queue && queues[props.itemtype]?.[queue]) {
            currentQueue.value = queue;
            searchComponentRef.value?.updateSearchOptions({ ...queueSearchOptions.value, start: 0 });
        }
        queuePopoverRef.value?.hide();
    };
</script>

<template>
    <SearchComponent ref="searchComponentRef" :itemtype="itemtype" component_module="assistance" :defaultSearchOptions="searchOptions">
        <template #additional-search-controls>
            <Button
                v-if="queues[itemtype] && Object.keys(queues[itemtype]).length > 1"
                icon="ti ti-list-details" severity="secondary" @click="queuePopoverRef?.toggle($event)"
                :title="$t('assistance.show_queues', 'Queues')" :aria-label="$t('assistance.show_queues', 'Queues')"
                :label="queues[itemtype][currentQueue].label"
            />
            <Popover ref="queuePopoverRef">
                <Listbox
                    :options="Object.entries(queues[itemtype] ?? {}).map(([key, value]) => ({ key, label: value.label }))"
                    optionLabel="label" optionValue="key"
                    :modelValue="currentQueue"
                    @update:model-value="changeQueue"
                />
            </Popover>
        </template>
    </SearchComponent>
</template>

<style scoped></style>
