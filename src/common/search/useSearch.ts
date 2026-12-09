import type { components } from "../../../data/hlapiv2_schema";
import { useApi } from "@/common/api/useApi";
import { type Component, computed, ref, Ref, watch } from "vue";
import { getPropertyByPath, type PresentationEnumOption, type Renderer, resolveFieldPresentation } from "@/common/search/fieldPresentation";
import { getAvailableVirtualColumns, isVirtualColumn, resolveVirtualColumn } from "@/common/search/virtual/virtualColumns";
import { GraphQLFormattedError } from "graphql/error";

export interface SearchOptions {
    rsqlFilter?: string,
    start?: number,
    limit?: number,
    sort?: string,
    displayedFields?: string[],
    isDeleted?: boolean,
}

export interface PaginationData {
    start?: number,
    limit?: number,
    totalCount?: number,
}

const DEFAULT_OPTIONS: SearchOptions = {
    start: 0,
    limit: 10,
    isDeleted: false,
}

export interface SearchColumn {
    field: string,
    /** Localized header */
    header: string,
    type: string,
    format: string,
    renderer: Renderer | Component,
    enumOptions: PresentationEnumOption[] | null,
    /** The paths requested in the GraphQL query for this column (Ex: location.id and location.name for the location column) */
    selection: string[],
    /** Compute the displayed value from the result (virtual columns). By default, the value of the field is used. */
    value?: (row: Record<string, any>) => unknown,
    /** Props given to the renderer when it is a component */
    rendererProps?: Record<string, unknown>,
}

/** Sub-properties requested for object columns, in order of preference */
const OBJECT_COLUMN_FIELDS = ['id', 'name', 'completename'];

interface ExtraSearchComposableOptions {
    restoreSearchOptions?: boolean,
    restoreSearchOptionsKey?: string|null,
}

export async function useSearch(schemaName: keyof components["schemas"], searchOptions: Ref<SearchOptions>, opts: ExtraSearchComposableOptions = {}) {
    const { doGraphQLRequest, getComponentSchema } = useApi();
    const results = ref<components["schemas"][typeof schemaName]>();
    const loading = ref(false);
    const errors = ref<Array<GraphQLFormattedError>>([]);
    const paginationData = ref<PaginationData>();
    const schema = await getComponentSchema(schemaName);

    /**
     * Get the column definition for a property path, or null if it cannot be displayed (unknown, array or hidden property)
     */
    const getColumn = (field: string): SearchColumn | null => {
        if (isVirtualColumn(field)) {
            return resolveVirtualColumn(schemaName, schema, field);
        }
        const found = getPropertyByPath(schema, field);
        if (!found || found.prop.type === 'array') {
            return null;
        }
        const { prop, parent } = found;
        const presentation = resolveFieldPresentation(schemaName, field, prop, parent);
        if (presentation.hidden) {
            return null;
        }
        let selection = [field];
        if (prop.type === 'object') {
            const sub_fields = presentation.selection ?? OBJECT_COLUMN_FIELDS.filter((sub_field) => prop.properties?.[sub_field] !== undefined);
            if (sub_fields.length === 0) {
                return null;
            }
            selection = sub_fields.map((sub_field) => `${field}.${sub_field}`);
        }
        return {
            field,
            header: presentation.label,
            type: prop.type || 'string',
            format: prop.format || prop.type || 'string',
            renderer: presentation.renderer,
            enumOptions: presentation.enumOptions,
            selection,
        };
    };

    /**
     * The fields displayed when no fields are selected (the first fields of id, name and completename found in the schema)
     */
    const getFallbackDisplayedFields = (): string[] => {
        const fieldsToTry = ['id', 'name', 'completename'];
        return fieldsToTry.filter((field) => field in (schema.properties ?? {}));
    }

    const computeDisplayedFields = () => {
        return searchOptions.value.displayedFields ?? getFallbackDisplayedFields();
    }

    const computedOptions = computed(() => {
        // return { ...DEFAULT_OPTIONS, ...options.value };
        return {
            ...DEFAULT_OPTIONS,
            ...searchOptions.value,
            displayedFields: computeDisplayedFields(),
        };
    });

    const graphQLFieldSelection = computed(async () => {
        if (computedOptions.value.displayedFields) {
            // Maps array like ['id', 'name', 'location.id', 'location.name'] to a GraphQL selection string like '{ id name location { id name } }'
            // Object columns are expanded to the sub-fields they need
            // Unavailable virtual columns are skipped since they are not schema properties
            const selectedPaths = computedOptions.value.displayedFields.flatMap((field) => getColumn(field)?.selection ?? (isVirtualColumn(field) ? [] : [field]));
            const fieldSelection = selectedPaths.reduce((acc, field) => {
                const parts = field.split('.');
                // Workaround for bad user name field. Is discovered as 'name', but it should be 'username'.
                // If the last part is 'name' and the parent is 'user' or starts with 'user_' assume it needs to be 'username' instead.
                if (parts.length > 1 && parts[parts.length - 1] === 'name' && (parts[parts.length - 2] === 'user' || parts[parts.length - 2].startsWith('user_'))) {
                    parts[parts.length - 1] = 'username';
                }
                let currentLevel = acc;
                for (let i = 0; i < parts.length; i++) {
                    const part = parts[i];
                    if (!currentLevel[part]) {
                        currentLevel[part] = {};
                    }
                    currentLevel = currentLevel[part];
                }
                return acc;
            }, {} as Record<string, any>);

            const buildGraphQLSelectionString = (obj: Record<string, any>): string => {
                return Object.entries(obj).map(([key, value]) => {
                    if (Object.keys(value).length > 0) {
                        return `${key} { ${buildGraphQLSelectionString(value)} }`;
                    } else {
                        return key;
                    }
                }).join(' ');
            };

            return `{ ${buildGraphQLSelectionString(fieldSelection)} }`;
        }
        return undefined;
    });

    const escapeRSQL = (filter: string): string => {
        return filter.replace(/\\/g, '\\\\').replace(/"/g, '\\"');
    }

    const updateResults = async () => {
        let finalFilter = computedOptions.value.rsqlFilter || '';
        if (computedOptions.value.isDeleted) {
            finalFilter = finalFilter ? `(${finalFilter});is_deleted==true` : 'is_deleted==true';
        }
        const escapedFilter = escapeRSQL(finalFilter);
        const fieldSelection = await graphQLFieldSelection.value;
        const fieldArgs = [];
        if (escapedFilter) { fieldArgs.push(`filter: "${escapedFilter}"`); }
        if (computedOptions.value.start !== undefined) { fieldArgs.push(`start: ${computedOptions.value.start}`); }
        if (computedOptions.value.limit !== undefined) { fieldArgs.push(`limit: ${computedOptions.value.limit}`); }
        if (computedOptions.value.sort) { fieldArgs.push(`sort: "${computedOptions.value.sort}"`); }
        const fieldArgString = fieldArgs.length > 0 ? `(${fieldArgs.join(', ')})` : '';
        const graphQLQuery = `query {
            ${schemaName}${fieldArgString} ${fieldSelection}
        }`;
        loading.value = true;
        doGraphQLRequest<typeof schemaName>(graphQLQuery, {}, 'no-cache', 'none').then((response) => {
            results.value = response.data[schemaName];
            errors.value = [];
            if (response?.extensions?.pagination[schemaName]) {
                paginationData.value = {
                    start: response.extensions.pagination[schemaName].start,
                    limit: response.extensions.pagination[schemaName].limit,
                    totalCount: response.extensions.pagination[schemaName].total_count,
                };
            } else {
                paginationData.value = undefined;
            }
            loading.value = false;
        }).catch((error) => {
            loading.value = false;
            errors.value = error.errors;
        });
    };

    /**
     * The column definitions for the displayed fields.
     * Keyed by field name.
     */
    const displayedColumns = computed<Record<string, SearchColumn>>(() => {
        const columns: Record<string, SearchColumn> = {};
        for (const field of computedOptions.value.displayedFields || []) {
            const column = getColumn(field);
            if (column) {
                columns[field] = column;
            }
        }
        return columns;
    });

    const persistSearchOptions = (key: string|null = null): void => {
        const searchOptionsKey = `search_opts:${key || schemaName}`;
        localStorage.setItem(searchOptionsKey, JSON.stringify(computedOptions.value));
    }

    const restoreSearchOptions = (key: string|null = null): void => {
        const searchOptionsKey = `search_opts:${key || schemaName}`;
        const storedOptions = localStorage.getItem(searchOptionsKey);
        if (storedOptions) {
            try {
                const parsedOptions = JSON.parse(storedOptions);
                searchOptions.value = { ...searchOptions.value, ...parsedOptions };
            } catch (e) {
                console.error(`Failed to parse stored search options for key ${searchOptionsKey}:`, e);
            }
        }
    }

    /**
     * The columns which can be displayed, keyed by field name.
     * These are the top-level properties, including objects like dropdowns (displayed by their name).
     */
    const getAvailableColumns = (): Record<string, SearchColumn> => {
        const columns: Record<string, SearchColumn> = {};
        for (const field of Object.keys(schema.properties ?? {})) {
            if (field === 'is_deleted' || field === 'content') {
                continue;
            }
            const column = getColumn(field);
            if (column) {
                columns[field] = column;
            }
        }
        for (const column of getAvailableVirtualColumns(schemaName, schema)) {
            columns[column.field] = column;
        }
        return columns;
    }

    const updateDisplayedColumns = (columns: string[]): void => {
        searchOptions.value.displayedFields = columns;
    }

    if (opts.restoreSearchOptions) {
        restoreSearchOptions(opts.restoreSearchOptionsKey || null);
    }

    watch(computedOptions, updateResults, { immediate: true });

    return {
        loading,
        results,
        errors,
        searchOptions,
        computedOptions,
        paginationData,
        displayedColumns,
        persistSearchOptions,
        restoreSearchOptions,
        getAvailableColumns,
        updateDisplayedColumns,
        getFallbackDisplayedFields,
    };
}