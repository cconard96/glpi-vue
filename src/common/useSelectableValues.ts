import { useApi } from "@/common/api/useApi";

/** Maximum page size allowed by the API */
const PAGE_SIZE = 100;
/** Separator used by GLPI between the levels of a tree item's complete name */
const TREE_SEPARATOR = ' > ';

export interface SelectableValuesContext {
    /** Schema of the item being created/updated. Example: Computer */
    schemaName: string;
    /** Property of the schema to get the values for. It must have the `x-selectable` extension in the OpenAPI schema. */
    property: string;
    /** ID of the item being updated. Must be omitted when creating an item. */
    itemId?: number | null;
    /** Entity of the item being created. The API uses the active entity by default and ignores this when there is an item ID. */
    entity?: number | null;
}

export interface SelectableValue {
    id: number;
    /** Name of the value, or the complete name ("Parent > Child") for tree types */
    label: string;
    /** Only for locations */
    code: string | null;
    /** Only for locations */
    alias: string | null;
    /** Only for models */
    product_number: string | null;
    entity: { id: number } | null;
}

export interface SelectableValueOption extends SelectableValue {
    name: string;
    children?: SelectableValueOption[];
}

/**
 * Convert values to a tree based on their complete names, since the API does not return the parent of the values.
 *
 * Some ancestors may not be selectable themselves (Example: a status hidden for computers with a child that is visible).
 * In that case, the value is attached to its closest selectable ancestor and the missing levels are kept in its name.
 */
export function buildSelectableValuesTree(values: SelectableValue[]): SelectableValueOption[] {
    const options: SelectableValueOption[] = values.map((value) => ({ ...value, name: value.label, children: [] }));
    const optionsByLabel = new Map<string, SelectableValueOption[]>();
    options.forEach((option) => {
        optionsByLabel.set(option.label, [...(optionsByLabel.get(option.label) ?? []), option]);
    });

    return options.filter((option) => {
        let index = option.label.lastIndexOf(TREE_SEPARATOR);
        while (index > 0) {
            const candidates = optionsByLabel.get(option.label.slice(0, index));
            if (candidates) {
                // Different entities can have items with the same complete name
                const parent = candidates.find((candidate) => candidate.entity?.id === option.entity?.id) ?? candidates[0];
                option.name = option.label.slice(index + TREE_SEPARATOR.length);
                parent.children!.push(option);
                return false;
            }
            index = option.label.lastIndexOf(TREE_SEPARATOR, index - 1);
        }
        return true;
    });
}

/**
 * A composable to get the values that can be selected for a property of an item, using the SelectableValues GraphQL query.
 * Unlike {@link useDropdown}, the API applies the restrictions specific to the item (Example: status visibility per asset type).
 */
export function useSelectableValues() {
    const { doGraphQLRequest, graphQLStringEscape } = useApi();

    /**
     * Get all values, following the pagination cursor until the last page.
     */
    async function getSelectableValues(context: SelectableValuesContext): Promise<SelectableValue[]> {
        // The GLPI GraphQL endpoint ignores query variables, so the arguments must be in the query itself
        const args = [
            `schema_name: "${graphQLStringEscape(context.schemaName)}"`,
            `property: "${graphQLStringEscape(context.property)}"`,
            `limit: ${PAGE_SIZE}`,
        ];
        if (context.itemId) {
            args.push(`id: ${Number(context.itemId)}`);
        } else if (context.entity !== null && context.entity !== undefined) {
            args.push(`entity: ${Number(context.entity)}`);
        }

        const values: SelectableValue[] = [];
        let cursor: string | null = null;
        do {
            const page_args = cursor ? [...args, `cursor: "${graphQLStringEscape(cursor)}"`] : args;
            const response: any = await doGraphQLRequest(`
                query {
                    SelectableValues(${page_args.join(', ')}) {
                        values { id label code alias product_number entity { id } }
                        next_cursor
                    }
                }
            `);
            values.push(...response.data.SelectableValues.values);
            cursor = response.data.SelectableValues.next_cursor;
        } while (cursor);

        return values;
    }

    async function getSelectableValueOptions(context: SelectableValuesContext, tree = false): Promise<SelectableValueOption[]> {
        const values = await getSelectableValues(context);
        return tree ? buildSelectableValuesTree(values) : values.map((value) => ({ ...value, name: value.label }));
    }

    return {
        getSelectableValues,
        getSelectableValueOptions,
    };
}
