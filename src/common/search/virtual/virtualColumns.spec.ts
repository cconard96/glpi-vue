import { beforeEach, describe, expect, test } from 'vitest';
import { page } from 'vitest/browser';
import { createPinia, setActivePinia } from 'pinia';
import components from '@tests/fixtures/components.json';
import { render } from '@tests/utils.ts';
import { getAvailableVirtualColumns, isVirtualColumn, resolveVirtualColumn } from './virtualColumns';
import SearchCell from '@/common/search/SearchCell.vue';

const schemas = (components as any).schemas;

describe('virtual columns', () => {
    test('availability depends on the schema properties', () => {
        const ticket_columns = getAvailableVirtualColumns('Ticket', schemas.Ticket).map((c) => c.field);
        expect(ticket_columns).toEqual(expect.arrayContaining(['@ola_tto_deadline', '@ola_tto_progress', '@ola_tto_exceeded', '@sla_ttr_progress', '@ola_ttr_exceeded']));
        // The SLA TTO deadline is not in the HL API schema yet
        expect(ticket_columns.some((field) => field.startsWith('@sla_tto'))).toBe(false);
        // Changes have a TTR deadline but no OLA
        const change_columns = getAvailableVirtualColumns('Change', schemas.Change).map((c) => c.field);
        expect(change_columns).toContain('@sla_ttr_deadline');
        expect(change_columns.some((field) => field.startsWith('@ola'))).toBe(false);
        expect(getAvailableVirtualColumns('Computer', schemas.Computer)).toEqual([]);
    });

    test('columns request the properties they need which exist in the schema', () => {
        const column = resolveVirtualColumn('Ticket', schemas.Ticket, '@sla_ttr_progress')!;
        expect(column).toMatchObject({ header: 'SLA Time to Resolve Deadline + Progress', rendererProps: { kind: 'sla_ttr', mode: 'progress' } });
        expect(column.selection).toEqual(['status.id', 'date', 'resolution_date', 'date_solve', 'sla_ttr.id', 'sla_waiting_duration']);
        // Changes have no SLA properties
        expect(resolveVirtualColumn('Change', schemas.Change, '@sla_ttr_progress')!.selection).toEqual(['status.id', 'date', 'resolution_date', 'date_solve']);
    });

    test('unknown or unavailable columns', () => {
        expect(resolveVirtualColumn('Ticket', schemas.Ticket, '@unknown')).toBeNull();
        expect(resolveVirtualColumn('Ticket', schemas.Ticket, '@sla_tto_deadline')).toBeNull();
        expect(isVirtualColumn('@ola_tto_deadline')).toBe(true);
        expect(isVirtualColumn('resolution_date')).toBe(false);
    });

    test('exceeded columns compute their value', () => {
        const column = resolveVirtualColumn('Ticket', schemas.Ticket, '@ola_ttr_exceeded')!;
        expect(column.renderer).toBe('boolean');
        expect(column.value!({ status: { id: 2 }, internal_resolution_date: '2000-01-01T00:00:00Z' })).toBe(true);
        expect(column.value!({ status: { id: 2 }, internal_resolution_date: null })).toBeNull();
    });
});

describe('rendering', () => {
    beforeEach(() => {
        setActivePinia(createPinia());
    });

    const HOUR = 3600 * 1000;
    const iso = (time: number) => new Date(time).toISOString();

    test('progress', async () => {
        const column = resolveVirtualColumn('Ticket', schemas.Ticket, '@ola_ttr_progress')!;
        const screen = await render(SearchCell, { props: { column, row: { status: { id: 2 }, date: iso(Date.now() - 10 * HOUR), internal_resolution_date: iso(Date.now() + 10 * HOUR) } } });
        const bar = page.getByRole('progressbar');
        await expect.element(bar).toHaveAttribute('aria-valuenow', '50');
        const fill = bar.element().firstElementChild as HTMLElement;
        expect(fill.style.width).toBe('50%');
        expect(fill.style.backgroundColor).toBe('rgb(6, 255, 0)');
        screen.unmount();
    });

    test('exceeded deadline', async () => {
        const column = resolveVirtualColumn('Ticket', schemas.Ticket, '@ola_ttr_deadline')!;
        await render(SearchCell, { props: { column, row: { status: { id: 2 }, date: iso(Date.now() - 10 * HOUR), internal_resolution_date: iso(Date.now() - HOUR) } } });
        await expect.element(page.getByTestId('sla-deadline-exceeded')).toHaveTextContent('Exceeded');
    });

    test('nothing for pending TTR progress', async () => {
        const column = resolveVirtualColumn('Ticket', schemas.Ticket, '@sla_ttr_progress')!;
        const screen = await render(SearchCell, { props: { column, row: { status: { id: 4 }, date: iso(Date.now() - HOUR), resolution_date: iso(Date.now() + HOUR) } } });
        expect(screen.container.textContent?.trim()).toBe('');
    });

    test('exceeded column', async () => {
        const column = resolveVirtualColumn('Ticket', schemas.Ticket, '@ola_ttr_exceeded')!;
        await render(SearchCell, { props: { column, row: { status: { id: 2 }, internal_resolution_date: iso(Date.now() - HOUR) } } });
        await expect.element(page.getByText('Yes')).toBeInTheDocument();
    });
});
