/**
 * Shared presentation of ITIL enumerations (urgency, impact, priority and status), used by the search results, forms and timeline.
 */
import { i18n } from '@/common/util/i18n';

export type Translate = (key: string, fallback: string) => string;

const defaultTranslate: Translate = (key, fallback) => i18n.global.t(key, fallback);

/** Colors of the urgency/impact/priority values (same as GLPI) */
export const URGENCY_IMPACT_PRIORITY_COLORS: Record<number, string> = {
    6: '#ff5555',
    5: '#ffadad',
    4: '#ffbfbf',
    3: '#ffcece',
    2: '#ffe0e0',
    1: '#fff2f2',
};

export function getUrgencyImpactPriorityLabel(value: number, t: Translate = defaultTranslate): string {
    const labels: Record<number, string> = {
        1: t('common.priority.very_low', 'Very Low'),
        2: t('common.priority.low', 'Low'),
        3: t('common.priority.medium', 'Medium'),
        4: t('common.priority.high', 'High'),
        5: t('common.priority.very_high', 'Very High'),
        6: t('common.priority.major', 'Major'),
    };
    return labels[value] ?? t('common.unknown', 'Unknown');
}

/**
 * Get the urgency/impact (1-5) or priority (1-6 with major) options, from the highest to the lowest
 */
export function getUrgencyImpactPriorityOptions(include_major = false, t: Translate = defaultTranslate): Array<{ value: number; label: string; color: string }> {
    return (include_major ? [6, 5, 4, 3, 2, 1] : [5, 4, 3, 2, 1]).map((value) => ({
        value,
        label: getUrgencyImpactPriorityLabel(value, t),
        color: URGENCY_IMPACT_PRIORITY_COLORS[value],
    }));
}

export type TagSeverity = 'secondary' | 'success' | 'info' | 'warn' | 'danger' | 'contrast';

/**
 * Icons and icon colors of the ITIL statuses (Ticket, Change and Problem share the same values).
 * The labels come from the schema or the API since they differ between itemtypes.
 */
export const ITIL_STATUS_ICONS: Record<number, { icon: string; color: string }> = {
    1: { icon: 'ti ti-circle-filled', color: '#49bf4d' }, // New
    2: { icon: 'ti ti-circle', color: '#49bf4d' }, // Processing (assigned)
    3: { icon: 'ti ti-calendar', color: '#1b2f62' }, // Processing (planned)
    4: { icon: 'ti ti-circle-filled', color: '#ffa500' }, // Pending
    5: { icon: 'ti ti-circle', color: '#000000' }, // Solved
    6: { icon: 'ti ti-circle-filled', color: '#000000' }, // Closed
    7: { icon: 'ti ti-circle-check-filled', color: '#00ff00' }, // Accepted
    8: { icon: 'ti ti-eye', color: '#000000' }, // Under observation
    9: { icon: 'ti ti-circle', color: '#add8e6' }, // Evaluation (Change)
    10: { icon: 'ti ti-help', color: '#8cabdb' }, // Approval
    11: { icon: 'ti ti-help', color: '#ffa500' }, // Testing (Change)
    12: { icon: 'ti ti-circle', color: '#ffa500' }, // Qualification (Change)
    13: { icon: 'ti ti-circle-x', color: '#a72f00' }, // Refused (Change)
    14: { icon: 'ti ti-ban', color: '#000000' }, // Canceled (Change)
};

/** ITIL status values used by the business logic (CommonITILObject constants in GLPI) */
export const ITIL_STATUS = {
    INCOMING: 1,
    ASSIGNED: 2,
    PLANNED: 3,
    WAITING: 4,
    SOLVED: 5,
    CLOSED: 6,
} as const;
