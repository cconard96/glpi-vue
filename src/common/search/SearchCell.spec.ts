import { expect, test } from 'vitest';
import { page } from 'vitest/browser';
import { createMemoryHistory, createRouter } from 'vue-router';
import { render } from '@tests/utils.ts';
import SearchCell from './SearchCell.vue';
import type { SearchColumn } from './useSearch';
import { getUrgencyImpactPriorityOptions } from '@/common/itilEnums';

function column(overrides: Partial<SearchColumn>): SearchColumn {
    return { field: 'field', header: 'Field', type: 'string', format: 'string', renderer: 'text', enumOptions: null, selection: ['field'], ...overrides };
}

function renderCell(col: SearchColumn, row: Record<string, any>, link: string | null = null) {
    const router = createRouter({ history: createMemoryHistory(), routes: [{ path: '/:pathMatch(.*)*', component: { template: '<div/>' } }] });
    return render(SearchCell, { props: { column: col, row, link }, global: { plugins: [router] } });
}

test('Renders urgency as a colored tag', async () => {
    const screen = await renderCell(column({ field: 'urgency', renderer: 'tag', enumOptions: getUrgencyImpactPriorityOptions() }), { urgency: 4 });
    const tag = screen.container.querySelector('.p-tag') as HTMLElement;
    expect(tag).not.toBeNull();
    await expect.element(page.elementLocator(tag)).toHaveTextContent('High');
    expect(tag.style.backgroundColor).toBe('rgb(255, 191, 191)');
});

test('Renders enum objects with the name from the API and the style of the option', async () => {
    const screen = await renderCell(column({ field: 'status', renderer: 'tag', enumOptions: [{ value: 4, label: 'Pending', severity: 'warn' }] }), { status: { id: 4, name: 'En attente' } });
    const tag = screen.container.querySelector('.p-tag') as HTMLElement;
    await expect.element(page.elementLocator(tag)).toHaveTextContent('En attente');
    expect(tag.className).toContain('p-tag-warn');
});

test('Renders dropdown objects by name', async () => {
    await renderCell(column({ field: 'location', renderer: 'dropdown' }), { location: { id: 3, name: 'Building A' } });
    await expect.element(page.getByText('Building A')).toBeInTheDocument();
});

test('Renders nested values and links', async () => {
    await renderCell(column({ field: 'name' }), { id: 7, name: 'My ticket' }, '/assistance/Ticket/7');
    await expect.element(page.getByRole('link', { name: 'My ticket' })).toHaveAttribute('href', '/assistance/Ticket/7');
});

test('Renders dates and booleans', async () => {
    const screen = await renderCell(column({ field: 'is_recursive', renderer: 'boolean' }), { is_recursive: true });
    await expect.element(page.getByText('Yes')).toBeInTheDocument();
    screen.unmount();
    await renderCell(column({ field: 'date', renderer: 'date' }), { date: '2026-01-02' });
    expect(document.body.textContent).not.toContain('2026-01-02T');
});

test('Renders nothing for empty values', async () => {
    const screen = await renderCell(column({ field: 'urgency', renderer: 'tag', enumOptions: getUrgencyImpactPriorityOptions() }), { urgency: null });
    expect(screen.container.textContent?.trim()).toBe('');
});

test('Renders users with formatUsername', async () => {
    const col = column({ field: 'user_recipient', renderer: 'user' });
    const screen = await renderCell(col, { user_recipient: { id: 2, username: 'jdoe', firstname: 'John', realname: 'Doe' } });
    await expect.element(page.getByText('John Doe')).toBeInTheDocument();
    screen.unmount();
    await renderCell(col, { user_recipient: { id: 2, username: 'jdoe', firstname: null, realname: null } });
    await expect.element(page.getByText('jdoe')).toBeInTheDocument();
});

test('Renders ITIL statuses with their colored icon and the name from the API', async () => {
    const col = column({ field: 'status', renderer: 'assistanceStatus', enumOptions: [{ value: 4, label: 'Pending', icon: 'ti ti-circle-filled', color: '#ffa500' }] });
    const screen = await renderCell(col, { status: { id: 4, name: 'En attente' } });
    const icon = screen.container.querySelector('i.ti-circle-filled') as HTMLElement;
    expect(icon).not.toBeNull();
    expect(icon.style.color).toBe('rgb(255, 165, 0)');
    expect(icon.getAttribute('aria-hidden')).toBe('true');
    await expect.element(page.getByText('En attente')).toBeInTheDocument();
    expect(screen.container.querySelector('.p-tag')).toBeNull();
});
