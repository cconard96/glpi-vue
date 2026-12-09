/**
 * Virtual columns are search result columns which are not schema properties, similar to the virtual search options in GLPI.
 * They are computed from one or more properties (Ex: the progress towards an SLA deadline).
 *
 * Their keys start with {@link VIRTUAL_COLUMN_PREFIX} so they cannot conflict with schema properties.
 * They are only columns: they cannot be used in criteria since they don't exist on the server.
 */
import type { Component } from 'vue';
import type { OpenAPISchemaDefinition } from '@/types';
import { i18n } from '@/common/util/i18n';
import { getPropertyByPath, type LabelContext, type LabelSpec, pickLabel, type Renderer } from '@/common/search/fieldPresentation';
import type { SearchColumn } from '@/common/search/useSearch';
import { VIRTUAL_COLUMNS } from '@/common/search/virtual/virtualColumnRegistry';

export const VIRTUAL_COLUMN_PREFIX = '@';

export interface VirtualColumnDefinition {
    /** Column key, starting with {@link VIRTUAL_COLUMN_PREFIX} */
    key: string;
    label: LabelSpec;
    /** Properties which must exist in the schema for the column to be available */
    requires: string[];
    /** Properties requested in the GraphQL query. Properties which don't exist in the schema are ignored. */
    selection: string[];
    renderer: Renderer | Component;
    /** Props given to the renderer when it is a component */
    rendererProps?: Record<string, unknown>;
    /** Compute the value given to the renderer from the result. Without it, the value is undefined. */
    value?: (row: Record<string, any>) => unknown;
    type?: string;
    format?: string;
}

export function isVirtualColumn(field: string): boolean {
    return field.startsWith(VIRTUAL_COLUMN_PREFIX);
}

export function getVirtualColumnDefinitions(schemaName: string): VirtualColumnDefinition[] {
    return VIRTUAL_COLUMNS[schemaName]?.() ?? [];
}

function getLabel(spec: LabelSpec, context: LabelContext): string {
    const label_fn = pickLabel(spec, context) ?? pickLabel(spec, 'default');
    return label_fn ? label_fn((key, fallback) => i18n.global.t(key, fallback)) : '';
}

function toColumn(definition: VirtualColumnDefinition, schema: Partial<OpenAPISchemaDefinition>, context: LabelContext): SearchColumn | null {
    if (definition.requires.some((path) => getPropertyByPath(schema, path) === null)) {
        return null;
    }
    return {
        field: definition.key,
        header: getLabel(definition.label, context),
        type: definition.type ?? 'string',
        format: definition.format ?? definition.type ?? 'string',
        renderer: definition.renderer,
        enumOptions: null,
        selection: definition.selection.filter((path) => getPropertyByPath(schema, path) !== null),
        value: definition.value,
        rendererProps: definition.rendererProps,
    };
}

/**
 * Get a virtual column, or null if it doesn't exist or is not available for the schema (missing required properties)
 */
export function resolveVirtualColumn(schemaName: string, schema: Partial<OpenAPISchemaDefinition>, key: string, context: LabelContext = 'search'): SearchColumn | null {
    const definition = getVirtualColumnDefinitions(schemaName).find((d) => d.key === key);
    return definition ? toColumn(definition, schema, context) : null;
}

/** Get the virtual columns available for a schema */
export function getAvailableVirtualColumns(schemaName: string, schema: Partial<OpenAPISchemaDefinition>, context: LabelContext = 'search'): SearchColumn[] {
    return getVirtualColumnDefinitions(schemaName)
        .map((definition) => toColumn(definition, schema, context))
        .filter((column): column is SearchColumn => column !== null);
}
