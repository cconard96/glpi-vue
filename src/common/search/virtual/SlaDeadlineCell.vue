<script setup lang="ts">
    /**
     * Displays an SLA/OLA deadline, either marked when exceeded ("deadline" mode) or with the progress towards it ("progress" mode).
     */
    import { computed } from 'vue';
    import { useI18n } from 'vue-i18n';
    import { useDataHelper } from '@/common/useDataHelper';
    import { usePreferencesStore } from '@/common/usePreferencesStore';
    import { type DeadlineKind, getDeadlineDisplay, getDueDatePreferences } from '@/common/search/virtual/sla';

    // The search cell also gives the value and column, which are not needed
    defineOptions({ inheritAttrs: false });

    const props = defineProps<{
        row: Record<string, any>;
        kind: DeadlineKind;
        mode: 'deadline' | 'progress';
    }>();

    const { t: $t } = useI18n();
    const { formatDateTime } = useDataHelper();
    const preferences_store = usePreferencesStore();

    const display = computed(() => getDeadlineDisplay(props.row, props.kind, props.mode, getDueDatePreferences(preferences_store.preferences)));
</script>

<template>
    <template v-if="display">
        <div v-if="display.progress" class="flex min-w-36 flex-col gap-1">
            <span>{{ formatDateTime(display.deadline) }}</span>
            <div
                class="h-1.5 w-full overflow-hidden rounded bg-surface-200 dark:bg-surface-700"
                role="progressbar"
                :aria-valuenow="display.progress.percent"
                aria-valuemin="0"
                aria-valuemax="100"
                :aria-label="$t('search.sla.progress', 'Progress towards the deadline')"
                :title="`${display.progress.percent}%`"
            >
                <div class="h-full" :style="{ width: `${display.progress.percent}%`, backgroundColor: display.progress.color }"></div>
            </div>
        </div>
        <span v-else-if="display.exceeded" class="inline-flex items-center gap-2" data-testid="sla-deadline-exceeded">
            <span class="inline-block size-2.5 shrink-0 rounded-full" style="background-color: #cf9b9b" aria-hidden="true"></span>
            <span>{{ formatDateTime(display.deadline) }}</span>
            <span class="sr-only">{{ $t('search.sla.exceeded', 'Exceeded') }}</span>
        </span>
        <span v-else>{{ formatDateTime(display.deadline) }}</span>
    </template>
</template>
