<script setup lang="ts">
    /**
     * Renders the value of a search result column based on its presentation (see fieldPresentation.ts).
     */
    import Tag from '@cjdevstudios/bumblevue/tag';
    import { computed } from 'vue';
    import { useI18n } from 'vue-i18n';
    import { useDataHelper } from '@/common/useDataHelper';
    import type { SearchColumn } from '@/common/search/useSearch';
    import type { PresentationEnumOption } from '@/common/search/fieldPresentation';

    const props = defineProps<{
        column: SearchColumn;
        /** The raw result (not flattened) */
        row: Record<string, any>;
        /** Route to the item, to render the value as a link */
        link?: string | null;
    }>();

    const { t: $t } = useI18n();
    const { formatDate, formatDateTime, formatUsername, getObjectProp } = useDataHelper();

    const value = computed(() => (props.column.value ? props.column.value(props.row) : getObjectProp(props.row, props.column.field)));
    const is_empty = computed(() => value.value === null || value.value === undefined || value.value === '');

    /** The enum option for enum and tag renderers. Enum objects (Ex: ITIL status) are matched by their id. */
    const enum_option = computed<PresentationEnumOption | null>(() => {
        const raw = typeof value.value === 'object' && value.value !== null ? value.value.id : value.value;
        const option = props.column.enumOptions?.find((o) => String(o.value) === String(raw));
        if (option) {
            // Prefer the name returned by the API for enum objects since it is already translated by the server
            return typeof value.value === 'object' && value.value?.name ? { ...option, label: value.value.name } : option;
        }
        if (typeof value.value === 'object' && value.value !== null) {
            return { value: raw, label: value.value.name ?? String(raw) };
        }
        return raw === null || raw === undefined ? null : { value: raw, label: String(raw) };
    });

    /** The display text of objects (Ex: dropdowns) */
    const object_label = computed(() => {
        const v = value.value;
        if (typeof v !== 'object' || v === null) {
            return v;
        }
        if (props.column.renderer === 'user') {
            return formatUsername(v);
        }
        return v.completename ?? v.name ?? v.id;
    });

    const tag_style = computed(() => (enum_option.value?.color ? { backgroundColor: enum_option.value.color, color: 'var(--p-surface-900)' } : undefined));
</script>

<template>
    <!-- Component renderers handle empty values themselves since they may use other fields of the row (Ex: virtual columns) -->
    <component v-if="typeof column.renderer !== 'string'" :is="column.renderer" v-bind="column.rendererProps" :value="value" :row="row" :column="column" />
    <span v-else-if="is_empty"></span>
    <RouterLink v-else-if="link" :to="link">{{ object_label }}</RouterLink>
    <Tag v-else-if="column.renderer === 'tag' && enum_option" :value="enum_option.label" :severity="enum_option.severity ?? (enum_option.color ? undefined : 'secondary')" :style="tag_style" />
    <span v-else-if="column.renderer === 'assistanceStatus' && enum_option" class="inline-flex items-center gap-2">
        <i v-if="enum_option.icon" :class="enum_option.icon" :style="{ color: enum_option.color }" aria-hidden="true"></i>
        <span>{{ enum_option.label }}</span>
    </span>
    <span v-else-if="column.renderer === 'enum'">{{ enum_option?.label }}</span>
    <span v-else-if="column.renderer === 'boolean'">{{ value ? $t('search.criteria.yes', 'Yes') : $t('search.criteria.no', 'No') }}</span>
    <span v-else-if="column.renderer === 'date'">{{ formatDate(value, { dateStyle: 'short' }) }}</span>
    <span v-else-if="column.renderer === 'datetime'">{{ formatDateTime(value, { dateStyle: 'short', timeStyle: 'short' }) }}</span>
    <div v-else-if="column.renderer === 'html'" v-dompurify-html="value"></div>
    <span v-else-if="column.renderer === 'dropdown' || column.renderer === 'user' || column.renderer === 'object'">{{ object_label }}</span>
    <span v-else>{{ value }}</span>
</template>
