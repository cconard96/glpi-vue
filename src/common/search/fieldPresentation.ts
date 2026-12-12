/**
 * Presentation metadata (labels, renderers and enum values) for schema properties.
 *
 * The OpenAPI schema only describes the data, so the presentation is resolved from (most specific first):
 * 1. Overrides for a property of a specific schema ({@link SCHEMA_FIELD_PRESENTATIONS})
 * 2. Overrides for a property name shared by all schemas ({@link COMMON_FIELD_PRESENTATIONS})
 * 3. Inference from the OpenAPI schema (type, format, enum, x-itemtype)
 *
 * Labels may differ depending on the context (Ex: search vs form). They are resolved in this order, using the first match:
 * 1. Schema override for the context, then a `fields.<Schema>.<path>._<context>` translation
 * 2. Schema override default label, then a `fields.<Schema>.<path>._label` translation
 * 3. Same for the common property overrides with `fields._common.<path>...` translations
 * 4. For nested paths, "<parent label> › <leaf label>"
 * 5. The humanized property name
 * The translation keys allow adding or overriding labels without code changes.
 */
import type { Component } from 'vue';
import type { OpenAPISchemaDefinition } from '@/types';
import { i18n } from '@/common/util/i18n';
import type { TagSeverity, Translate } from '@/common/itilEnums';
import { COMMON_FIELD_PRESENTATIONS, SCHEMA_FIELD_PRESENTATIONS } from '@/common/search/fieldPresentationRegistry';

export type { Translate } from '@/common/itilEnums';

export type LabelContext = 'search' | 'form';
export type LabelFn = (t: Translate) => string;
/** A label for all contexts, or labels per context with an optional default */
export type LabelSpec = LabelFn | Partial<Record<LabelContext | 'default', LabelFn>>;

export type Renderer = 'text' | 'number' | 'boolean' | 'date' | 'datetime' | 'html' | 'enum' | 'tag' | 'assistanceStatus' | 'dropdown' | 'user' | 'object';

/** The user fields needed by the formatUsername data helper. The "name" of user joins is not reliable. */
export const USER_DISPLAY_FIELDS = ['id', 'username', 'firstname', 'realname'];

export interface EnumStyle {
    /** Background color for tags, or the icon color for renderers with an icon (Ex: assistanceStatus) */
    color?: string;
    /** Icon class */
    icon?: string;
    severity?: TagSeverity;
}

export interface PresentationEnumOption extends EnumStyle {
    value: number | string;
    label: string;
}

export interface FieldPresentation {
    label?: LabelSpec;
    /** Built-in renderer or a custom component receiving `value`, `row` and `column` props */
    renderer?: Renderer | Component;
    /** Replaces the enum values parsed from the schema */
    enumOptions?: (t: Translate) => PresentationEnumOption[];
    /** Styles applied to the enum values (from the schema or {@link enumOptions}) */
    enumStyles?: Record<string | number, EnumStyle>;
    /** Not offered as a column or criterion */
    hidden?: boolean;
    /**
     * Sub-fields requested for object properties.
     * They don't need to be declared in the embedded schema since joined objects may be queried with their full schema in GraphQL (Ex: users).
     */
    selection?: string[];
}

export interface ResolvedFieldPresentation {
    path: string;
    label: string;
    renderer: Renderer | Component;
    enumOptions: PresentationEnumOption[] | null;
    hidden: boolean;
    /** Sub-fields requested for object properties, or null to use the defaults */
    selection: string[] | null;
}

export interface I18nAdapter {
    t: Translate;
    /** Whether a translation exists */
    te: (key: string) => boolean;
}

const defaultI18n: I18nAdapter = {
    t: (key, fallback) => i18n.global.t(key, fallback),
    te: (key) => i18n.global.te(key),
};

export interface PresentationRegistry {
    common: Record<string, FieldPresentation>;
    schemas: Record<string, Record<string, FieldPresentation>>;
}

const defaultRegistry: PresentationRegistry = {
    common: COMMON_FIELD_PRESENTATIONS,
    schemas: SCHEMA_FIELD_PRESENTATIONS,
};

/** Convert a property name to a readable label (Ex: date_creation -> Date creation) */
export function humanizePropertyName(name: string): string {
    if (name === 'id') {
        return 'ID';
    }
    const words = name.replace(/_/g, ' ').trim();
    return words.charAt(0).toUpperCase() + words.slice(1);
}

export function pickLabel(spec: LabelSpec | undefined, context: LabelContext | 'default'): LabelFn | undefined {
    if (spec === undefined) {
        return undefined;
    }
    if (typeof spec === 'function') {
        return context === 'default' ? spec : undefined;
    }
    return spec[context];
}

/**
 * Get the label of a property.
 * @param schemaName The schema name or null to only use the common labels
 * @param path The property path in dot notation
 * @param context Where the label is displayed
 */
export function getFieldLabel(schemaName: string | null, path: string, context: LabelContext = 'search', adapter: I18nAdapter = defaultI18n, registry: PresentationRegistry = defaultRegistry): string {
    const levels: Array<[FieldPresentation | undefined, string]> = [];
    if (schemaName !== null) {
        levels.push([registry.schemas[schemaName]?.[path], `fields.${schemaName}.${path}`]);
    }
    levels.push([registry.common[path], `fields._common.${path}`]);

    for (const [presentation, key_base] of levels) {
        for (const ctx of [context, 'default'] as const) {
            const label_fn = pickLabel(presentation?.label, ctx);
            if (label_fn) {
                return label_fn(adapter.t);
            }
            const key = `${key_base}.${ctx === 'default' ? '_label' : `_${ctx}`}`;
            if (adapter.te(key)) {
                return adapter.t(key, key);
            }
        }
    }

    const last_dot = path.lastIndexOf('.');
    if (last_dot !== -1) {
        const parent = getFieldLabel(schemaName, path.slice(0, last_dot), context, adapter, registry);
        const leaf = getFieldLabel(null, path.slice(last_dot + 1), context, adapter, registry);
        return `${parent} › ${leaf}`;
    }
    return humanizePropertyName(path);
}

/**
 * Parse the enum labels from a schema description in the format used by the HL API:
 * ```
 * - 1: New
 * - 2: Processing (assigned)
 * ```
 */
export function getEnumOptionsFromSchema(prop: OpenAPISchemaDefinition & { enum?: Array<number | string> }): PresentationEnumOption[] {
    const labels: Record<string, string> = {};
    for (const line of (prop.description ?? '').split('\n')) {
        const match = line.match(/^\s*-\s*([^:]+):\s*(.+)$/);
        if (match) {
            labels[match[1].trim()] = match[2].trim();
        }
    }
    return (prop.enum ?? []).map((value) => ({ value, label: labels[String(value)] ?? String(value) }));
}

type SchemaProp = OpenAPISchemaDefinition & { enum?: Array<number | string> };

function isUserObject(prop: SchemaProp | undefined): boolean {
    return prop?.type === 'object' && (prop['x-itemtype'] === 'User' || prop['x-full-schema'] === 'User');
}

function isDropdownObject(prop: SchemaProp | undefined): boolean {
    return prop?.type === 'object' && (prop['x-full-schema'] !== undefined || prop['x-itemtype'] !== undefined);
}

/** Objects like ITIL statuses which are an enum value with a name ({ id: 1, name: 'New' }) */
function isEnumObject(prop: SchemaProp | undefined): boolean {
    return prop?.type === 'object' && Array.isArray((prop.properties?.id as SchemaProp | undefined)?.enum);
}

function inferRenderer(prop: SchemaProp): Renderer {
    if (Array.isArray(prop.enum) && prop.enum.length > 0) {
        return 'enum';
    }
    switch (prop.type) {
        case 'object':
            if (isEnumObject(prop)) {
                return 'enum';
            }
            if (isUserObject(prop)) {
                return 'user';
            }
            return isDropdownObject(prop) ? 'dropdown' : 'object';
        case 'string':
            if (prop.format === 'date') {
                return 'date';
            }
            if (prop.format === 'date-time') {
                return 'datetime';
            }
            return prop.format === 'html' ? 'html' : 'text';
        case 'integer':
        case 'number':
            return 'number';
        case 'boolean':
            return 'boolean';
        default:
            return 'text';
    }
}

/**
 * Resolve the presentation of a property.
 * @param schemaName The schema name (Ex: Ticket)
 * @param path The property path in dot notation
 * @param prop The property schema
 * @param parent The schema of the parent object for nested properties.
 *               The "id" of dropdowns (Ex: location.id) and enum objects (Ex: status.id) use the label and enum values of their parent since they represent it.
 */
export function resolveFieldPresentation(
    schemaName: string,
    path: string,
    prop: SchemaProp,
    parent: SchemaProp | null = null,
    context: LabelContext = 'search',
    adapter: I18nAdapter = defaultI18n,
    registry: PresentationRegistry = defaultRegistry,
): ResolvedFieldPresentation {
    const represents_parent = parent !== null && path.endsWith('.id') && (isDropdownObject(parent) || isEnumObject(parent));
    const presentation_path = represents_parent ? path.slice(0, -'.id'.length) : path;
    const presentation: FieldPresentation = {
        ...registry.common[presentation_path],
        ...registry.schemas[schemaName]?.[presentation_path],
    };

    let enum_options: PresentationEnumOption[] | null = null;
    if (presentation.enumOptions) {
        enum_options = presentation.enumOptions(adapter.t);
    } else if (Array.isArray(prop.enum)) {
        enum_options = getEnumOptionsFromSchema(prop);
    } else if (isEnumObject(prop)) {
        enum_options = getEnumOptionsFromSchema(prop.properties!.id as SchemaProp);
    }
    if (enum_options && presentation.enumStyles) {
        const styles = presentation.enumStyles;
        enum_options = enum_options.map((o) => ({ ...styles[o.value], ...o }));
    }

    return {
        path,
        label: getFieldLabel(schemaName, presentation_path, context, adapter, registry),
        renderer: (represents_parent ? undefined : presentation.renderer) ?? inferRenderer(prop),
        enumOptions: enum_options,
        hidden: presentation.hidden ?? false,
        selection: presentation.selection ?? (isUserObject(prop) ? USER_DISPLAY_FIELDS : null),
    };
}

/**
 * Find a property and its parent object in a schema by its path in dot notation.
 * Array properties are traversed through their items.
 */
export function getPropertyByPath(schema: Partial<OpenAPISchemaDefinition>, path: string): { prop: SchemaProp; parent: SchemaProp | null } | null {
    let parent: SchemaProp | null = null;
    let current: SchemaProp | undefined = schema as SchemaProp;
    for (const part of path.split('.')) {
        if (current?.type === 'array') {
            current = current.items as SchemaProp;
        }
        const next: SchemaProp | undefined = current?.properties?.[part] as SchemaProp | undefined;
        if (!next) {
            return null;
        }
        parent = current === schema ? null : current!;
        current = next;
    }
    return current ? { prop: current, parent } : null;
}
