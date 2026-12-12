import { describe, expect, test } from 'vitest';
import { getDeadlineDependencies, getDeadlineDisplay, getDueDatePreferences, isDeadlineExceeded, WAITING_PROGRESS_COLOR } from './sla';

const HOUR = 3600 * 1000;
const NOW = new Date('2026-06-15T12:00:00Z').getTime();
const iso = (time: number) => new Date(time).toISOString();
const DEFAULT_PREFERENCES = getDueDatePreferences({});

/** An open ticket opened 10 hours ago */
function ticket(overrides: Record<string, any> = {}) {
    return { status: { id: 2 }, date: iso(NOW - 10 * HOUR), take_into_account_duration: 0, ...overrides };
}

describe('isDeadlineExceeded', () => {
    test('time to resolve', () => {
        expect(isDeadlineExceeded(ticket({ resolution_date: iso(NOW - HOUR) }), 'sla_ttr', NOW)).toBe(true);
        expect(isDeadlineExceeded(ticket({ resolution_date: iso(NOW + HOUR) }), 'sla_ttr', NOW)).toBe(false);
        // Solved after/before the deadline
        expect(isDeadlineExceeded(ticket({ status: { id: 5 }, resolution_date: iso(NOW - 3 * HOUR), date_solve: iso(NOW - 2 * HOUR) }), 'sla_ttr', NOW)).toBe(true);
        expect(isDeadlineExceeded(ticket({ status: { id: 5 }, resolution_date: iso(NOW - HOUR), date_solve: iso(NOW - 2 * HOUR) }), 'sla_ttr', NOW)).toBe(false);
        expect(isDeadlineExceeded(ticket({ internal_resolution_date: iso(NOW - HOUR) }), 'ola_ttr', NOW)).toBe(true);
    });

    test('time to own', () => {
        expect(isDeadlineExceeded(ticket({ internal_take_into_account_date: iso(NOW - HOUR) }), 'ola_tto', NOW)).toBe(true);
        // Taken into account after/before the deadline
        expect(isDeadlineExceeded(ticket({ internal_take_into_account_date: iso(NOW - 3 * HOUR), take_into_account_date: iso(NOW - 2 * HOUR) }), 'ola_tto', NOW)).toBe(true);
        expect(isDeadlineExceeded(ticket({ internal_take_into_account_date: iso(NOW - HOUR), take_into_account_date: iso(NOW - 2 * HOUR) }), 'ola_tto', NOW)).toBe(false);
        // Fallback to the opening date + delay for items without a take into account date
        expect(isDeadlineExceeded(ticket({ internal_take_into_account_date: iso(NOW - 9 * HOUR), take_into_account_duration: 3600 }), 'ola_tto', NOW)).toBe(false);
        expect(isDeadlineExceeded(ticket({ internal_take_into_account_date: iso(NOW - 9.5 * HOUR), take_into_account_duration: 3600 }), 'ola_tto', NOW)).toBe(true);
    });

    test('never exceeded while pending or without a deadline', () => {
        expect(isDeadlineExceeded(ticket({ status: { id: 4 }, resolution_date: iso(NOW - HOUR) }), 'sla_ttr', NOW)).toBe(false);
        expect(isDeadlineExceeded(ticket(), 'sla_ttr', NOW)).toBe(false);
        expect(isDeadlineExceeded(ticket({ resolution_date: null }), 'sla_ttr', NOW)).toBe(false);
    });
});

describe('getDeadlineDisplay', () => {
    test('deadline mode', () => {
        expect(getDeadlineDisplay(ticket({ resolution_date: iso(NOW - HOUR) }), 'sla_ttr', 'deadline', DEFAULT_PREFERENCES, NOW)).toEqual({
            deadline: iso(NOW - HOUR),
            exceeded: true,
            progress: null,
        });
        expect(getDeadlineDisplay(ticket(), 'sla_ttr', 'deadline', DEFAULT_PREFERENCES, NOW)).toBeNull();
        // Still displayed while pending, but not exceeded
        expect(getDeadlineDisplay(ticket({ status: { id: 4 }, resolution_date: iso(NOW - HOUR) }), 'sla_ttr', 'deadline', DEFAULT_PREFERENCES, NOW)?.exceeded).toBe(false);
    });

    test('progress colors with percentage thresholds', () => {
        // 10h elapsed out of 20h = 50%
        expect(getDeadlineDisplay(ticket({ resolution_date: iso(NOW + 10 * HOUR) }), 'sla_ttr', 'progress', DEFAULT_PREFERENCES, NOW)?.progress).toEqual({ percent: 50, color: '#06ff00' });
        // 10h out of 12h = 83% (17% left < 20%)
        expect(getDeadlineDisplay(ticket({ resolution_date: iso(NOW + 2 * HOUR) }), 'sla_ttr', 'progress', DEFAULT_PREFERENCES, NOW)?.progress).toEqual({ percent: 83, color: '#ffb800' });
        // 10h out of 10.25h = 98% (2% left < 5%)
        expect(getDeadlineDisplay(ticket({ resolution_date: iso(NOW + 0.25 * HOUR) }), 'sla_ttr', 'progress', DEFAULT_PREFERENCES, NOW)?.progress).toEqual({ percent: 98, color: '#ff0000' });
        // Passed deadline
        expect(getDeadlineDisplay(ticket({ resolution_date: iso(NOW - HOUR) }), 'sla_ttr', 'progress', DEFAULT_PREFERENCES, NOW)?.progress).toEqual({ percent: 100, color: '#ff0000' });
    });

    test('progress colors with time thresholds and user colors', () => {
        const preferences = getDueDatePreferences({
            duedate_color_ok: '#000001',
            duedate_color_warning: '#000002',
            duedate_color_critical: '#000003',
            duedate_threshold_warning: 2,
            duedate_threshold_warning_unit: 'days',
            duedate_threshold_critical: 3,
            duedate_threshold_critical_unit: 'hours',
        });
        expect(getDeadlineDisplay(ticket({ resolution_date: iso(NOW + 72 * HOUR) }), 'sla_ttr', 'progress', preferences, NOW)?.progress?.color).toBe('#000001');
        expect(getDeadlineDisplay(ticket({ resolution_date: iso(NOW + 24 * HOUR) }), 'sla_ttr', 'progress', preferences, NOW)?.progress?.color).toBe('#000002');
        expect(getDeadlineDisplay(ticket({ resolution_date: iso(NOW + 2 * HOUR) }), 'sla_ttr', 'progress', preferences, NOW)?.progress?.color).toBe('#000003');
    });

    test('the SLA TTR waiting duration is excluded from the progress', () => {
        // (10h - 5h waiting) / (20h - 5h waiting) = 33%
        const row = ticket({ resolution_date: iso(NOW + 10 * HOUR), sla_ttr: { id: 1 }, sla_waiting_duration: 5 * 3600 });
        expect(getDeadlineDisplay(row, 'sla_ttr', 'progress', DEFAULT_PREFERENCES, NOW)?.progress?.percent).toBe(33);
        // Only when an SLA is applied
        expect(getDeadlineDisplay({ ...row, sla_ttr: null }, 'sla_ttr', 'progress', DEFAULT_PREFERENCES, NOW)?.progress?.percent).toBe(50);
    });

    test('status rules', () => {
        // Pending: no TTR, greyed out TTO
        expect(getDeadlineDisplay(ticket({ status: { id: 4 }, resolution_date: iso(NOW + HOUR) }), 'sla_ttr', 'progress', DEFAULT_PREFERENCES, NOW)).toBeNull();
        expect(getDeadlineDisplay(ticket({ status: { id: 4 }, internal_take_into_account_date: iso(NOW + 10 * HOUR) }), 'ola_tto', 'progress', DEFAULT_PREFERENCES, NOW)?.progress).toEqual({
            percent: 50,
            color: WAITING_PROGRESS_COLOR,
        });
        // Solved/closed: deadline only
        expect(getDeadlineDisplay(ticket({ status: { id: 6 }, resolution_date: iso(NOW + HOUR) }), 'sla_ttr', 'progress', DEFAULT_PREFERENCES, NOW)).toEqual({
            deadline: iso(NOW + HOUR),
            exceeded: false,
            progress: null,
        });
        // Taken into account: TTO deadline only
        expect(getDeadlineDisplay(ticket({ take_into_account_duration: 60, internal_take_into_account_date: iso(NOW + HOUR) }), 'ola_tto', 'progress', DEFAULT_PREFERENCES, NOW)?.progress).toBeNull();
    });
});

test('getDeadlineDependencies', () => {
    expect(getDeadlineDependencies('sla_ttr')).toEqual(['status.id', 'date', 'resolution_date', 'date_solve', 'sla_ttr.id', 'sla_waiting_duration']);
    expect(getDeadlineDependencies('ola_tto')).toEqual(['status.id', 'date', 'internal_take_into_account_date', 'take_into_account_date', 'take_into_account_duration']);
});
