<script setup lang="ts">
    /**
     * Search criteria builder similar to the GLPI web UI search criteria, generating an RSQL filter for the HL API.
     */
    import Button from '@cjdevstudios/bumblevue/button';
    import { computed, provide } from 'vue';
    import { useI18n } from 'vue-i18n';
    import SearchCriteriaGroup from '@/common/search/SearchCriteriaGroup.vue';
    import { type Criterion, type CriterionGroup, createGroup, createRule, type FieldDefinition, toRSQL } from '@/common/search/searchCriteria';
    import { SEARCH_CRITERIA_CONTEXT } from '@/common/search/searchCriteriaContext';

    const props = defineProps<{
        fields: FieldDefinition[];
        /** Label for the group of top-level fields in the field list (Ex: the itemtype name) */
        mainGroupLabel?: string;
    }>();
    const emit = defineEmits<{
        /** The criteria should be applied. The RSQL filter for the criteria is given. */
        (e: 'search', rsql: string): void;
        (e: 'reset'): void;
    }>();
    const criteria = defineModel<Criterion[]>({ required: true });

    const { t: $t } = useI18n();

    const field_map = computed(() => new Map(props.fields.map((f) => [f.key, f])));

    function search() {
        emit('search', toRSQL(criteria.value, field_map.value));
    }

    provide(SEARCH_CRITERIA_CONTEXT, {
        fields: computed(() => props.fields),
        fieldMap: field_map,
        mainGroupLabel: computed(() => props.mainGroupLabel ?? $t('search.criteria.fields', 'Fields')),
        search,
    });

    /** The root list of criteria is handled as a group without a link */
    const root = computed<CriterionGroup>({
        get: () => ({ kind: 'group', id: 'root', link: 'AND', children: criteria.value }),
        set: (group) => {
            criteria.value = group.children;
        },
    });

    function reset() {
        criteria.value = [createRule()];
        emit('reset');
    }
</script>

<template>
    <div class="flex flex-col gap-2 rounded border border-surface-200 dark:border-surface-700 p-2" data-testid="search-criteria-builder">
        <SearchCriteriaGroup v-model="root" />
        <div class="flex flex-wrap items-center gap-1 border-t border-surface-200 dark:border-surface-700 pt-2">
            <Button icon="ti ti-square-plus" :label="$t('search.criteria.add_rule', 'Rule')" severity="secondary" variant="text" size="small" @click="criteria = [...criteria, createRule()]" />
            <Button icon="ti ti-code-plus" :label="$t('search.criteria.add_group', 'Group')" severity="secondary" variant="text" size="small" @click="criteria = [...criteria, createGroup()]" />
            <Button icon="ti ti-search" :label="$t('search.criteria.search', 'Search')" size="small" @click="search" />
            <Button
                icon="ti ti-square-x"
                severity="secondary"
                variant="outlined"
                size="small"
                :title="$t('search.criteria.reset', 'Reset')"
                :aria-label="$t('search.criteria.reset', 'Reset')"
                @click="reset"
            />
        </div>
    </div>
</template>
