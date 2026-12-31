import { beforeEach, expect, test, vi } from 'vitest';
import { page, userEvent } from 'vitest/browser';
import { defineComponent, h, ref } from 'vue';
import { Form } from '@cjdevstudios/bumblevue-forms';
import SelectableValueSelect from './SelectableValueSelect.vue';
import ValidatedFormField from './ValidatedFormField.vue';
import { buildSelectableValuesTree, type SelectableValue } from '@/common/useSelectableValues';
import { render } from '@tests/utils.ts';

const { doGraphQLRequest } = vi.hoisted(() => ({ doGraphQLRequest: vi.fn<(query: string) => Promise<any>>() }));

vi.mock('@/common/api/useApi', () => ({
    useApi: () => ({
        doGraphQLRequest,
        graphQLStringEscape: (value: string) => value,
    }),
}));

function value(id: number, label: string, extra: Partial<SelectableValue> = {}): SelectableValue {
    return { id, label, code: null, alias: null, product_number: null, entity: null, ...extra };
}

function mockPages(...pages: SelectableValue[][]) {
    pages.forEach((values, i) => {
        doGraphQLRequest.mockResolvedValueOnce({
            data: { SelectableValues: { values, next_cursor: i < pages.length - 1 ? `cursor${i + 1}` : null } },
        });
    });
}

function renderSelect(fieldProps: Record<string, any>, initialValue: any = null) {
    const itemId = ref<number | null>(fieldProps.itemId ?? null);
    const onChange = vi.fn<(value: any) => void>();
    render(defineComponent({
        setup: () => () => h(Form, { initialValues: { field: initialValue } }, {
            default: ($form: any) => [
                h(ValidatedFormField as any, {
                    name: 'field',
                    label: 'My field',
                    as: SelectableValueSelect,
                    fieldProps: { schemaName: 'Computer', property: 'status', ...fieldProps, itemId: itemId.value },
                    onChange,
                }),
                h('pre', { 'data-testid': 'form-value' }, JSON.stringify($form.field?.value ?? null)),
            ],
        }),
    }));
    return { itemId, onChange };
}

async function field() {
    await expect.element(page.getByRole('combobox', { name: 'My field' })).toBeInTheDocument();
    return page.elementLocator(document.querySelector('.p-select, .p-multiselect, .p-treeselect')!);
}

const formValue = () => page.getByTestId('form-value');

beforeEach(() => {
    doGraphQLRequest.mockReset();
});

test('Loads every page when opened and selects a value', async () => {
    mockPages([value(1, 'In use')], [value(2, 'In stock')]);
    const { onChange } = renderSelect({ itemId: 5 }, { id: 9, name: 'Hidden status' });

    // the current value is shown even if it is not selectable, without loading anything
    const combobox = await field();
    await expect.element(combobox).toHaveTextContent('Hidden status');
    expect(doGraphQLRequest).not.toHaveBeenCalled();

    await combobox.click();
    await expect.element(page.getByRole('option', { name: 'In use' })).toBeVisible();
    await expect.element(combobox).toHaveTextContent('Hidden status');
    await page.getByRole('option', { name: 'In stock' }).click();

    await expect.element(formValue()).toHaveTextContent('2');
    await expect.element(combobox).toHaveTextContent('In stock');
    expect(onChange).toHaveBeenLastCalledWith(2);

    expect(doGraphQLRequest).toHaveBeenCalledTimes(2);
    const [first, second] = doGraphQLRequest.mock.calls.map(([query]) => query);
    expect(first).toContain('SelectableValues(schema_name: "Computer", property: "status", limit: 100, id: 5)');
    expect(second).toContain('limit: 100, id: 5, cursor: "cursor1")');
});

test('Selects multiple values', async () => {
    mockPages([value(1, 'Option A'), value(2, 'Option B')]);
    renderSelect({ multiple: true }, [{ id: 1, name: 'Option A' }]);

    const combobox = await field();
    await expect.element(combobox).toHaveTextContent('Option A');
    await combobox.click();
    await page.getByRole('option', { name: 'Option B' }).click();

    await expect.element(formValue()).toHaveTextContent('[1,2]');
    await expect.poll(() => [...document.querySelectorAll('.p-chip-label')].map((chip) => chip.textContent)).toEqual(['Option A', 'Option B']);
});

test.each([
    ['single', false, null, '2'],
    ['multiple', true, [{ id: 3, name: 'Germany' }], '[3,2]'],
])('Selects nested values from a tree (%s)', async (_, multiple, initialValue, expected) => {
    mockPages([value(1, 'France'), value(2, 'France > Paris'), value(3, 'Germany')]);
    renderSelect({ property: 'location', treeMode: true, multiple }, initialValue);

    const combobox = await field();
    await combobox.click();
    const france = page.getByRole('treeitem', { name: 'France' });
    await expect.element(france).toBeVisible();
    await france.element().querySelector<HTMLButtonElement>('.p-tree-node-toggle-button')!.click();
    const paris = page.getByRole('treeitem', { name: 'Paris' });
    await expect.element(paris).toBeVisible();
    await paris.element().querySelector<HTMLElement>('.p-tree-node-content')!.click();

    await expect.element(formValue()).toHaveTextContent(expected);
    await expect.element(combobox).toHaveTextContent('Paris');
});

test.each([
    ['list', false, 'option'],
    ['tree', true, 'treeitem'],
] as const)('Filters on reference fields (%s)', async (_, treeMode, role) => {
    mockPages([value(1, 'France', { code: 'REF-01' }), value(2, 'Germany')]);
    renderSelect({ property: 'location', treeMode });

    await (await field()).click();
    await expect.element(page.getByRole(role, { name: 'Germany' })).toBeVisible();
    await page.elementLocator(document.querySelector('.p-select-filter, .p-tree-filter-input')!).fill('ref-01');

    await expect.element(page.getByRole(role, { name: 'Germany' })).not.toBeInTheDocument();
    await expect.element(page.getByRole(role, { name: 'France' })).toBeVisible();
});

test('Reloads when the item changes', async () => {
    mockPages([value(1, 'Before')]);
    const { itemId } = renderSelect({ treeMode: true });
    const combobox = await field();
    await combobox.click();
    await page.getByRole('treeitem', { name: 'Before' }).element().querySelector<HTMLElement>('.p-tree-node-content')!.click();
    await expect.element(page.getByRole('treeitem', { name: 'Before' })).not.toBeInTheDocument();

    mockPages([value(1, 'Before'), value(2, 'After')]);
    itemId.value = 7;
    await combobox.click();
    await expect.element(page.getByRole('treeitem', { name: 'After' })).toBeVisible();
    expect(doGraphQLRequest.mock.lastCall![0]).toContain('id: 7');
});

test('Can be loaded again after an error', async () => {
    const consoleError = vi.spyOn(console, 'error').mockImplementation(() => {});
    doGraphQLRequest.mockRejectedValueOnce(new Error('Forbidden'));
    renderSelect({ treeMode: true });
    const combobox = await field();
    await combobox.click();
    await vi.waitFor(() => expect(consoleError).toHaveBeenCalled());
    await userEvent.keyboard('{Escape}');
    await vi.waitFor(() => expect(document.querySelector('.p-treeselect-overlay')).toBeNull());

    mockPages([value(1, 'In use')]);
    await combobox.click();
    await expect.element(page.getByRole('treeitem', { name: 'In use' })).toBeVisible();
    consoleError.mockRestore();
});

test('Keeps missing ancestors in the name and separates entities when building the tree', () => {
    const simplify = (options: any[]): any[] => options.map(({ id, name, children }) => [id, name, simplify(children)]);
    const tree = buildSelectableValuesTree([
        value(1, 'Hidden > Visible'),
        value(2, 'A', { entity: { id: 1 } }),
        value(3, 'A', { entity: { id: 2 } }),
        value(4, 'A > B', { entity: { id: 2 } }),
        value(5, 'A > Hidden > C', { entity: { id: 1 } }),
    ]);
    expect(simplify(tree)).toEqual([
        [1, 'Hidden > Visible', []],
        [2, 'A', [[5, 'Hidden > C', []]]],
        [3, 'A', [[4, 'B', []]]],
    ]);
});
