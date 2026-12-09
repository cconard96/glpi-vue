import { expect, test, vi } from 'vitest';
import { page, userEvent } from 'vitest/browser';
import { defineComponent, h, provide, ref } from 'vue';
import { render } from '@tests/utils.ts';
import SearchHeader from './SearchHeader.vue';

async function renderHeader(defaultDisplayedFields?: string[]) {
    const displayedFields = ref(['id', 'name']);
    const search = {
        getAvailableColumns: () => ({
            id: { header: 'ID' },
            name: { header: 'Title' },
            urgency: { header: 'Urgency' },
            date_mod: { header: 'Last update' },
        }),
        computedOptions: ref({
            get displayedFields() {
                return displayedFields.value;
            },
        }),
        updateDisplayedColumns: vi.fn<(columns: string[]) => string[]>((columns: string[]) => (displayedFields.value = columns)),
        persistSearchOptions: vi.fn<() => void>(),
        getFallbackDisplayedFields: () => ['id', 'name'],
    };
    const wrapper = defineComponent({
        setup() {
            provide('search', search);
            return () => h(SearchHeader, { searchOptions: { isDeleted: false }, defaultDisplayedFields, showCriteria: true });
        },
    });
    return { screen: await render(wrapper, { global: { stubs: { transition: false } } }), search, displayedFields };
}

async function openColumns() {
    await page.getByRole('button', { name: 'Configure columns' }).click();
    await expect.element(page.getByTestId('search-columns-popover')).toBeVisible();
}

async function closeColumns() {
    await userEvent.keyboard('{Escape}');
    await expect.element(page.getByTestId('search-columns-popover')).not.toBeInTheDocument();
}

test('Columns are only applied when the popover is closed', async () => {
    const { search, displayedFields } = await renderHeader();
    await openColumns();
    await page.getByRole('option', { name: 'Urgency' }).click();
    await page.getByRole('option', { name: 'Title' }).click();
    expect(search.updateDisplayedColumns).not.toHaveBeenCalled();

    await closeColumns();
    expect(search.updateDisplayedColumns).toHaveBeenCalledTimes(1);
    expect(displayedFields.value).toEqual(['id', 'urgency']);
    expect(search.persistSearchOptions).toHaveBeenCalledTimes(1);
});

test('Closing without changes does not update the search', async () => {
    const { search } = await renderHeader();
    await openColumns();
    // Toggle a column twice
    await page.getByRole('option', { name: 'Urgency' }).click();
    await page.getByRole('option', { name: 'Urgency' }).click();
    await closeColumns();
    expect(search.updateDisplayedColumns).not.toHaveBeenCalled();
});

test('Columns can be filtered', async () => {
    await renderHeader();
    await openColumns();
    await page.getByPlaceholder('Search columns').fill('upd');
    await expect.element(page.getByRole('option', { name: 'Last update' })).toBeVisible();
    await expect.element(page.getByRole('option', { name: 'Urgency' })).not.toBeInTheDocument();
});

test('Reset uses the default columns', async () => {
    const { search, displayedFields } = await renderHeader(['id', 'urgency', 'date_mod']);
    await openColumns();
    await page.getByRole('button', { name: 'Reset to default' }).click();
    expect(search.updateDisplayedColumns).not.toHaveBeenCalled();
    await closeColumns();
    expect(displayedFields.value).toEqual(['id', 'urgency', 'date_mod']);
});

test('Reset uses the fallback columns without default columns', async () => {
    const { displayedFields } = await renderHeader();
    displayedFields.value = ['urgency'];
    await openColumns();
    await page.getByRole('button', { name: 'Reset to default' }).click();
    await closeColumns();
    expect(displayedFields.value).toEqual(['id', 'name']);
});
