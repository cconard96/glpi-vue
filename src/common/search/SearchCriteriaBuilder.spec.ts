import { expect, test, vi } from 'vitest';
import { page, userEvent } from 'vitest/browser';
import { defineComponent, h, ref } from 'vue';
import { render } from '@tests/utils.ts';
import SearchCriteriaBuilder from './SearchCriteriaBuilder.vue';
import { type Criterion, createRule, type FieldDefinition, fromRSQL } from './searchCriteria';

const FIELDS: FieldDefinition[] = [
    { key: 'name', label: 'name', group: null, kind: 'string' },
    {
        key: 'urgency',
        label: 'urgency',
        group: null,
        kind: 'enum',
        enum_options: [
            { value: 1, label: 'Very low' },
            { value: 2, label: 'Low' },
        ],
    },
    { key: 'location.name', label: 'Location › Name', group: 'location', group_label: 'Location', kind: 'string' },
];

function renderBuilder(initial: Criterion[] = [createRule()]) {
    const onSearch = vi.fn<(rsql: string) => void>();
    const criteria = ref<Criterion[]>(initial);
    const wrapper = defineComponent({
        setup() {
            return () =>
                h(SearchCriteriaBuilder, {
                    fields: FIELDS,
                    mainGroupLabel: 'Ticket',
                    modelValue: criteria.value,
                    'onUpdate:modelValue': (value: Criterion[]) => (criteria.value = value),
                    onSearch,
                });
        },
    });
    return { ...render(wrapper), onSearch, criteria };
}

async function selectOption(combobox: ReturnType<typeof page.getByRole>, option: string) {
    await combobox.click();
    await page.getByRole('option', { name: option, exact: true }).click();
}

test('Builds a filter from rules and groups', async () => {
    const { onSearch, criteria } = renderBuilder();

    const fields = page.getByRole('combobox', { name: 'Field' });
    await selectOption(fields.first(), 'name');
    // Operators depend on the field type, the first one is selected by default
    await expect.element(page.getByRole('combobox', { name: 'Operator' }).first()).toHaveTextContent('contains');
    await page.getByRole('textbox', { name: 'Value' }).fill('foo');

    await page.getByRole('button', { name: 'Group' }).last().click();
    await expect.element(page.getByTestId('search-criteria-group')).toBeInTheDocument();
    expect(criteria.value).toHaveLength(2);

    // Rule in the group
    await selectOption(fields.nth(1), 'urgency');
    await expect.element(page.getByRole('combobox', { name: 'Operator' }).nth(1)).toHaveTextContent('is');
    await selectOption(page.getByRole('combobox', { name: 'Operator' }).nth(1), 'is one of');
    // The MultiSelect combobox is a visually hidden input, so click the visible root
    await page.elementLocator(document.querySelector('.p-multiselect')!).click();
    await page.getByRole('option', { name: 'Very low', exact: true }).click();
    await page.getByRole('option', { name: 'Low', exact: true }).click();
    await userEvent.keyboard('{Escape}');

    // Make the group an OR NOT
    await selectOption(page.getByRole('combobox', { name: 'Link' }).first(), 'OR NOT');

    await page.getByRole('button', { name: 'Search' }).click();
    expect(onSearch).toHaveBeenLastCalledWith("name=ilike='*foo*',urgency=out=(1,2)");
});

test('Pressing enter in a value searches', async () => {
    const { onSearch } = renderBuilder();
    await selectOption(page.getByRole('combobox', { name: 'Field' }), 'name');
    const input = page.getByRole('textbox', { name: 'Value' });
    await input.fill('bar');
    await input.element().dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    expect(onSearch).toHaveBeenLastCalledWith("name=ilike='*bar*'");
});

test('Reset clears the criteria', async () => {
    const { criteria } = renderBuilder();
    await page.getByRole('button', { name: 'Rule' }).last().click();
    expect(criteria.value).toHaveLength(2);
    await page.getByRole('button', { name: 'Reset' }).click();
    expect(criteria.value).toHaveLength(1);
});

test('Displays initial criteria (Ex: restored from a filter)', async () => {
    const { onSearch } = renderBuilder(fromRSQL("name=ilike='*foo*';urgency=out=(2)", FIELDS)!);
    await expect.element(page.getByRole('combobox', { name: 'Field' }).first()).toHaveTextContent('name');
    await expect.element(page.getByRole('combobox', { name: 'Operator' }).first()).toHaveTextContent('contains');
    await expect.element(page.getByRole('textbox', { name: 'Value' })).toHaveValue('foo');
    await expect.element(page.getByRole('combobox', { name: 'Field' }).nth(1)).toHaveTextContent('urgency');
    await expect.element(page.getByRole('combobox', { name: 'Operator' }).nth(1)).toHaveTextContent('is not one of');
    await expect.element(page.elementLocator(document.querySelector('.p-multiselect')!)).toHaveTextContent('Low');
    await page.getByRole('button', { name: 'Search' }).click();
    expect(onSearch).toHaveBeenLastCalledWith("name=ilike='*foo*';urgency=out=(2)");
});
