<script setup lang="ts">
    /**
     * Select for a property of an item which only shows the values the API allows for that property (SelectableValues query).
     * The property must have the `x-selectable` extension in the OpenAPI schema. Otherwise, use {@link FieldSelect} directly.
     *
     * All other props, listeners and slots (label, multiple, showClear, ...) are passed to {@link FieldSelect}.
     */
    import { computed } from 'vue';
    import FieldSelect from '@/common/forms/FieldSelect.vue';
    import { useSelectableValues } from '@/common/useSelectableValues';

    const props = defineProps<{
        /** Schema of the item being created/updated */
        schemaName: string;
        /** Property of the schema to select a value for */
        property: string;
        /** ID of the item being updated. Must be empty when creating an item. */
        itemId?: number | null;
        /** Entity of the item being created. Defaults to the active entity. */
        entity?: number | null;
        /** Display the values as a tree */
        treeMode?: boolean;
    }>();

    const { getSelectableValueOptions } = useSelectableValues();

    // A new loader is created when the context changes, which makes FieldSelect reload the options the next time it is opened
    const loader = computed(() => {
        const { schemaName, property, itemId, entity, treeMode } = props;
        return () => getSelectableValueOptions({ schemaName, property, itemId, entity }, treeMode);
    });
</script>

<template>
    <FieldSelect :loader="loader" :treeMode="treeMode" :filterFields="['name', 'code', 'alias', 'product_number']">
        <template v-for="(_, slotName) in $slots" #[slotName]="slotProps">
            <slot :name="slotName" v-bind="slotProps ?? {}"></slot>
        </template>
    </FieldSelect>
</template>
