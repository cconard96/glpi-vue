/**
 * SLA/OLA virtual columns of ITIL items, similar to the SLA/OLA search options in GLPI:
 * the deadline (marked when exceeded), the deadline with the progress towards it, and whether the deadline is exceeded.
 * The names of the applied SLAs/OLAs are regular columns (sla_tto, sla_ttr, ola_tto and ola_ttr properties).
 */
import type { LabelSpec } from '@/common/search/fieldPresentation';
import type { VirtualColumnDefinition } from '@/common/search/virtual/virtualColumns';
import { DEADLINE_KINDS, DEADLINES, type DeadlineKind, getDeadlineDependencies, isDeadlineExceeded } from '@/common/search/virtual/sla';
import SlaDeadlineCell from '@/common/search/virtual/SlaDeadlineCell.vue';

const LABELS: Record<DeadlineKind, { deadline: LabelSpec; progress: LabelSpec; exceeded: LabelSpec }> = {
    sla_tto: {
        deadline: (t) => t('assistance.fields.sla_tto_deadline', 'SLA Time to Own Deadline'),
        progress: (t) => t('assistance.fields.sla_tto_progress', 'SLA Time to Own Deadline + Progress'),
        exceeded: (t) => t('assistance.fields.sla_tto_exceeded', 'SLA Time to Own Exceeded'),
    },
    ola_tto: {
        deadline: (t) => t('assistance.fields.ola_tto_deadline', 'OLA Time to Own Deadline'),
        progress: (t) => t('assistance.fields.ola_tto_progress', 'OLA Time to Own Deadline + Progress'),
        exceeded: (t) => t('assistance.fields.ola_tto_exceeded', 'OLA Time to Own Exceeded'),
    },
    sla_ttr: {
        deadline: (t) => t('assistance.fields.sla_ttr_deadline', 'SLA Time to Resolve Deadline'),
        progress: (t) => t('assistance.fields.sla_ttr_progress', 'SLA Time to Resolve Deadline + Progress'),
        exceeded: (t) => t('assistance.fields.sla_ttr_exceeded', 'SLA Time to Resolve Exceeded'),
    },
    ola_ttr: {
        deadline: (t) => t('assistance.fields.ola_ttr_deadline', 'OLA Time to Resolve Deadline'),
        progress: (t) => t('assistance.fields.ola_ttr_progress', 'OLA Time to Resolve Deadline + Progress'),
        exceeded: (t) => t('assistance.fields.ola_ttr_exceeded', 'OLA Time to Resolve Exceeded'),
    },
};

export function getSlaVirtualColumns(): VirtualColumnDefinition[] {
    return DEADLINE_KINDS.flatMap((kind): VirtualColumnDefinition[] => {
        const requires = [DEADLINES[kind].deadline];
        const selection = getDeadlineDependencies(kind);
        return [
            {
                key: `@${kind}_deadline`,
                label: LABELS[kind].deadline,
                requires,
                selection,
                renderer: SlaDeadlineCell,
                rendererProps: { kind, mode: 'deadline' },
                type: 'string',
                format: 'date-time',
            },
            {
                key: `@${kind}_progress`,
                label: LABELS[kind].progress,
                requires,
                selection,
                renderer: SlaDeadlineCell,
                rendererProps: { kind, mode: 'progress' },
                type: 'string',
                format: 'date-time',
            },
            {
                key: `@${kind}_exceeded`,
                label: LABELS[kind].exceeded,
                requires,
                selection,
                renderer: 'boolean',
                // Nothing is displayed when there is no deadline
                value: (row) => (row[DEADLINES[kind].deadline] ? isDeadlineExceeded(row, kind) : null),
                type: 'boolean',
            },
        ];
    });
}
