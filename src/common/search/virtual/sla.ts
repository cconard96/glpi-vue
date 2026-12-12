/**
 * SLA/OLA deadline logic for ITIL items, ported from the display of the SLA/OLA search options in GLPI
 * (SQLProvider::giveItem() and CommonITILObject::generateSLAOLAComputation()).
 *
 * Limitation: GLPI computes the progress using the active time of the SLA/entity calendar (business hours).
 * The calendars are not available here, so the progress uses the elapsed (wall-clock) time.
 * The deadlines themselves are computed by GLPI and are exact.
 */
import { ITIL_STATUS } from '@/common/itilEnums';

export type DeadlineKind = 'sla_tto' | 'ola_tto' | 'sla_ttr' | 'ola_ttr';
export const DEADLINE_KINDS: DeadlineKind[] = ['sla_tto', 'ola_tto', 'sla_ttr', 'ola_ttr'];

interface DeadlineDefinition {
    /** Property of the deadline */
    deadline: string;
    /** Property of the applied SLA/OLA */
    agreement: string;
    /** Time to own or time to resolve */
    target: 'tto' | 'ttr';
}

/**
 * Property of the SLA time to own deadline (time_to_own in GLPI).
 * The HL API does not expose it yet ("take_into_account_date" is the date the item was taken into account, not the deadline).
 * The columns using it are unavailable until the property exists in the schema, so only this constant needs to change once it is added.
 */
export const SLA_TTO_DEADLINE_PROPERTY = 'time_to_own';

export const DEADLINES: Record<DeadlineKind, DeadlineDefinition> = {
    sla_tto: { deadline: SLA_TTO_DEADLINE_PROPERTY, agreement: 'sla_tto', target: 'tto' },
    ola_tto: { deadline: 'internal_take_into_account_date', agreement: 'ola_tto', target: 'tto' },
    sla_ttr: { deadline: 'resolution_date', agreement: 'sla_ttr', target: 'ttr' },
    ola_ttr: { deadline: 'internal_resolution_date', agreement: 'ola_ttr', target: 'ttr' },
};

/** The properties needed to compute the deadline state */
export function getDeadlineDependencies(kind: DeadlineKind): string[] {
    const definition = DEADLINES[kind];
    return [
        'status.id',
        'date',
        definition.deadline,
        ...(definition.target === 'tto' ? ['take_into_account_date', 'take_into_account_duration'] : ['date_solve']),
        // Only the SLA TTR takes the waiting duration into account in GLPI
        ...(kind === 'sla_ttr' ? ['sla_ttr.id', 'sla_waiting_duration'] : []),
    ];
}

type Row = Record<string, any>;

function toTime(value: unknown): number | null {
    if (value === null || value === undefined || value === '') {
        return null;
    }
    const time = new Date(value as string | number).getTime();
    return isNaN(time) ? null : time;
}

function getStatus(row: Row): number | null {
    const status = row.status;
    return typeof status === 'object' && status !== null ? (status.id ?? null) : (status ?? null);
}

/** The date the item was taken into account, with the same fallback as GLPI for items saved before this date existed */
function getTakeIntoAccountTime(row: Row): number | null {
    const date = toTime(row.take_into_account_date);
    if (date !== null) {
        return date;
    }
    const delay = Number(row.take_into_account_duration ?? 0);
    const opening = toTime(row.date);
    return delay > 0 && opening !== null ? opening + delay * 1000 : null;
}

export function getDeadline(row: Row, kind: DeadlineKind): string | null {
    const value = row[DEADLINES[kind].deadline];
    return toTime(value) === null ? null : value;
}

/**
 * Whether the deadline is exceeded.
 * The deadline is never exceeded while the item is pending (the SLA is paused).
 * For a TTO, it is exceeded if the item was taken into account after the deadline, or not taken into account and the deadline is passed.
 * For a TTR, it is exceeded if the item was solved after the deadline, or not solved and the deadline is passed.
 */
export function isDeadlineExceeded(row: Row, kind: DeadlineKind, now: number = Date.now()): boolean {
    const deadline = toTime(row[DEADLINES[kind].deadline]);
    if (deadline === null || getStatus(row) === ITIL_STATUS.WAITING) {
        return false;
    }
    const done = DEADLINES[kind].target === 'tto' ? getTakeIntoAccountTime(row) : toTime(row.date_solve);
    return done !== null ? done > deadline : deadline < now;
}

export type DueDateThresholdUnit = '%' | 'hours' | 'days';

export interface DueDatePreferences {
    colorOk: string;
    colorWarning: string;
    colorCritical: string;
    warning: { value: number; unit: DueDateThresholdUnit };
    critical: { value: number; unit: DueDateThresholdUnit };
}

/** Color used for the progress of time to own deadlines while the item is pending (same as GLPI) */
export const WAITING_PROGRESS_COLOR = '#AAAAAA';

/**
 * Get the due date preferences of the user (UserPreferences schema), with the GLPI defaults
 */
export function getDueDatePreferences(preferences: Record<string, any> | null | undefined): DueDatePreferences {
    const p = preferences ?? {};
    return {
        colorOk: p.duedate_color_ok || '#06ff00',
        colorWarning: p.duedate_color_warning || '#ffb800',
        colorCritical: p.duedate_color_critical || '#ff0000',
        warning: { value: Number(p.duedate_threshold_warning ?? 20), unit: p.duedate_threshold_warning_unit || '%' },
        critical: { value: Number(p.duedate_threshold_critical ?? 5), unit: p.duedate_threshold_critical_unit || '%' },
    };
}

export interface DeadlineProgress {
    /** 0-100 */
    percent: number;
    color: string;
}

export interface DeadlineDisplay {
    deadline: string;
    exceeded: boolean;
    /** Null when no progress is displayed (Ex: solved items) */
    progress: DeadlineProgress | null;
}

/** Whether the remaining time/percentage is under a threshold */
function isUnderThreshold(threshold: { value: number; unit: DueDateThresholdUnit }, percent: number, remaining_seconds: number): boolean {
    switch (threshold.unit) {
        case 'hours':
            return remaining_seconds < threshold.value * 3600;
        case 'days':
            return remaining_seconds < threshold.value * 86400;
        default:
            return 100 - percent < threshold.value;
    }
}

/**
 * Get what to display for a deadline column.
 * @param mode "deadline" displays the deadline (marked if exceeded), "progress" displays the deadline with the progress towards it
 * @returns null if nothing should be displayed
 */
export function getDeadlineDisplay(row: Row, kind: DeadlineKind, mode: 'deadline' | 'progress', preferences: DueDatePreferences, now: number = Date.now()): DeadlineDisplay | null {
    const deadline = getDeadline(row, kind);
    if (deadline === null) {
        return null;
    }
    if (mode === 'deadline') {
        return { deadline, exceeded: isDeadlineExceeded(row, kind, now), progress: null };
    }

    const definition = DEADLINES[kind];
    const status = getStatus(row);
    let color: string | null = null;
    if (status === ITIL_STATUS.WAITING) {
        // No deadline while pending for TTRs. TTOs are displayed greyed out.
        if (definition.target === 'ttr') {
            return null;
        }
        color = WAITING_PROGRESS_COLOR;
    }
    const date_only: DeadlineDisplay = { deadline, exceeded: false, progress: null };
    if (status === ITIL_STATUS.SOLVED || status === ITIL_STATUS.CLOSED) {
        return date_only;
    }
    // No progress once the item has been taken into account
    if (definition.target === 'tto' && Number(row.take_into_account_duration ?? 0) > 0) {
        return date_only;
    }
    const opening = toTime(row.date);
    if (opening === null) {
        return date_only;
    }

    const current = (now - opening) / 1000;
    const total = (toTime(deadline)! - opening) / 1000;
    const waiting = kind === 'sla_ttr' && row.sla_ttr?.id ? Number(row.sla_waiting_duration ?? 0) : 0;
    let percent = total - waiting !== 0 ? Math.round((100 * (current - waiting)) / (total - waiting)) : 100;
    percent = Math.max(0, Math.min(100, percent));

    if (color === null) {
        const remaining = total - current;
        color = preferences.colorOk;
        if (isUnderThreshold(preferences.critical, percent, remaining)) {
            color = preferences.colorCritical;
        } else if (isUnderThreshold(preferences.warning, percent, remaining)) {
            color = preferences.colorWarning;
        }
    }
    return { deadline, exceeded: false, progress: { percent, color } };
}
