<script setup lang="ts">
    /**
     * A group of criteria. Groups may be nested.
     * The root group of the builder is not "nested" and has no link, remove button or border.
     */
    import Button from '@cjdevstudios/bumblevue/button';
    import Select from '@cjdevstudios/bumblevue/select';
    import { useI18n } from 'vue-i18n';
    import SearchCriteriaRule from '@/common/search/SearchCriteriaRule.vue';
    import { type Criterion, type CriterionGroup, createGroup, createRule, LINKS } from '@/common/search/searchCriteria';
    import { getCriteriaLabels } from '@/common/search/searchCriteriaContext';

    defineOptions({ name: 'SearchCriteriaGroup' });

    const props = withDefaults(
        defineProps<{
            nested?: boolean;
            first?: boolean;
        }>(),
        { nested: false, first: false },
    );
    const emit = defineEmits<{
        (e: 'remove'): void;
    }>();
    const group = defineModel<CriterionGroup>({ required: true });

    const { t: $t } = useI18n();
    const { links } = getCriteriaLabels($t);
    const link_options = LINKS.map((link) => ({ label: links[link], value: link }));

    function setChildren(children: Criterion[]) {
        group.value = { ...group.value, children };
    }

    function updateChild(index: number, child: Criterion) {
        const children = [...group.value.children];
        children[index] = child;
        setChildren(children);
    }

    function removeChild(index: number) {
        const children = group.value.children.filter((_, i) => i !== index);
        if (children.length === 0 && props.nested) {
            // Remove empty nested groups
            emit('remove');
            return;
        }
        setChildren(children);
    }

    function addRule() {
        setChildren([...group.value.children, createRule()]);
    }

    function addGroup() {
        setChildren([...group.value.children, createGroup()]);
    }
</script>

<template>
    <div :class="nested ? 'flex items-start gap-2' : 'flex flex-col gap-2'" :data-testid="nested ? 'search-criteria-group' : undefined">
        <template v-if="nested">
            <Button
                icon="ti ti-square-rounded-minus"
                severity="secondary"
                variant="text"
                size="small"
                :title="$t('search.criteria.remove_group', 'Remove group')"
                :aria-label="$t('search.criteria.remove_group', 'Remove group')"
                @click="emit('remove')"
            />
            <Select
                v-if="!first"
                :modelValue="group.link"
                :options="link_options"
                optionLabel="label"
                optionValue="value"
                size="small"
                class="w-28 shrink-0"
                :ariaLabel="$t('search.criteria.link.label', 'Link')"
                @update:modelValue="group = { ...group, link: $event }"
            />
            <div v-else class="w-28 shrink-0"></div>
        </template>
        <div :class="nested ? 'flex flex-1 flex-col gap-2 rounded border border-surface-200 dark:border-surface-700 p-2' : 'contents'">
            <template v-for="(child, index) in group.children" :key="child.id">
                <SearchCriteriaRule v-if="child.kind === 'rule'" :modelValue="child" :first="index === 0" @update:modelValue="updateChild(index, $event)" @remove="removeChild(index)" />
                <SearchCriteriaGroup v-else nested :modelValue="child" :first="index === 0" @update:modelValue="updateChild(index, $event)" @remove="removeChild(index)" />
            </template>
            <div v-if="nested" class="flex gap-1">
                <Button icon="ti ti-square-plus" :label="$t('search.criteria.add_rule', 'Rule')" severity="secondary" variant="text" size="small" @click="addRule" />
                <Button icon="ti ti-code-plus" :label="$t('search.criteria.add_group', 'Group')" severity="secondary" variant="text" size="small" @click="addGroup" />
            </div>
        </div>
    </div>
</template>
