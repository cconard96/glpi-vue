import { NavigationFailure, RouteLocationRaw, useRouter } from "vue-router";
import { useI18n } from "vue-i18n";
import { type Component, computed, ref } from "vue";
import { useApi } from "@/common/api/useApi.ts";
import { components } from "../../../../data/hlapiv2_schema";
import { useFuse } from "@vueuse/integrations/useFuse";
import { getApplicationSettings } from "@/common/util/settings/applicationSettings.ts";
import { getItemLocksSettings } from "@/common/util/settings/itemLocksSettings.ts";
import { getProjectSettings } from "@/common/util/settings/projectSettings.ts";
import { getSearchSettings } from "@/common/util/settings/searchSettings.ts";
import { getSecuritySettings } from "@/common/util/settings/securitySettings.ts";
import { getUserPreferencesSettings } from "@/common/util/settings/userPreferences.ts";
import { getVirtualSettings } from "@/common/util/settings/virtualSettings.ts";
import { useSessionStore } from "@/common/useSessionStore.ts";
import type { SchemaName } from "@/types";
import { getCategoryRoute, type SettingCategoryPath } from "./settingCategories.ts";

export * from "./settingCategories.ts";


export const settingScopes = {
    'global': 'Global',
    'entity': 'Entity',
    'profile': 'Profile',
    'user': 'User',
} as const satisfies Record<string, string>;

/**
 * The schema real settings are read from/written to when a setting doesn't specify one explicitly.
 * - Config stores settings as key/value rows (filtered by context and name).
 * - The others store settings as properties of a single item (an entity, a profile, or the user's preferences).
 */
export const defaultScopeSchemas = {
    'global': 'Config',
    'entity': 'Entity',
    'profile': 'Profile',
    'user': 'UserPreferences',
} as const satisfies Record<keyof typeof settingScopes, SchemaName>;

export type SettingSchema = 'Config' | 'Entity' | 'Profile' | 'UserPreferences';

export const settingContexts = ['core', 'inventory'] as const;


export interface Setting {
    context: string;
    scope: keyof typeof settingScopes;
    category: SettingCategoryPath;
    name: string;
    label: string;
    /** Extra keywords, those not already in the label or description, to help searching for this setting in the UI */
    keywords: string;
    field: {
        component: Component,
        props: Record<string, any>,
        helpText?: string,
    },
    /** This setting only affects things in the official GLPI web interface, not this SPA frontend. In some cases GLPI web-only settings may be exposed if they are important and indirectly affect this frontend. */
    glpiWebOnly?: boolean,
    /** Schema the value is stored in. Defaults to the schema for the scope (see {@link defaultScopeSchemas}). */
    schema?: SettingSchema,
    /** Property name in the schema if it differs from {@link Setting.name}. Ignored for Config (rows are matched by name). */
    property?: string,
}

interface VirtualSettingEntry {
    name: string;
    label: string;
    description?: string;
    /** Extra keywords, those not already in the label or description, to help searching for this entry in the UI */
    keywords?: string;
    /** Where to send the user when this entry is selected. Defaults to the parent's route, then to the category page. */
    route?: RouteLocationRaw;
}

/**
 * A search-only entry for things centralized in the Settings view that aren't real settings (Webhooks, LDAP directories, OAuth clients, etc.).
 * They have no value or field and are never rendered in a settings form.
 */
export interface VirtualSetting extends VirtualSettingEntry {
    category: SettingCategoryPath;
    /**
     * Supplemental entries, typically fields of the resource, shown in search as "{parent label}: {entry label}".
     * Each inherits the parent's route unless it specifies its own.
     */
    entries?: Array<VirtualSettingEntry>;
}

/** Flattened shape used by the settings search for both real and virtual settings */
export interface SearchableSetting {
    key: string;
    category: SettingCategoryPath;
    name: string;
    label: string;
    description?: string;
    keywords: string;
    route: RouteLocationRaw;
    virtual: boolean;
}

export function getSettingSchema(setting: Pick<Setting, 'scope' | 'schema'>): SettingSchema {
    return setting.schema ?? defaultScopeSchemas[setting.scope];
}

export function useSettings() {
    const { t: $t } = useI18n({ useScope: 'global' });
    const { doGraphQLRequest } = useApi();
    const SHOW_GLPI_WEB_ONLY_SETTINGS = false;

    const allSettings: Array<Setting> = [
        ...getApplicationSettings($t),
        ...getSearchSettings($t),
        ...getItemLocksSettings($t),
        ...getProjectSettings($t),
        ...getSecuritySettings($t),
        ...getUserPreferencesSettings($t),
    ];
    const virtualSettings: Array<VirtualSetting> = getVirtualSettings($t);

    const allSettingsForSearch = computed<Array<SearchableSetting>>(() => {
        // Field definitions are excluded as the AutoComplete component doesn't handle nested objects well.
        const real = allSettings.filter((setting) => {
            return SHOW_GLPI_WEB_ONLY_SETTINGS || !setting.glpiWebOnly;
        }).map(setting => ({
            key: `${setting.context}.${setting.scope}.${setting.category}.${setting.name}`,
            category: setting.category,
            name: setting.name,
            label: setting.label,
            keywords: setting.keywords,
            route: getSettingRoute(setting),
            virtual: false,
        }));
        const virtual = virtualSettings.flatMap((setting) => {
            const parentRoute = setting.route ?? getCategoryRoute(setting.category);
            return [
                {
                    key: `virtual.${setting.category}.${setting.name}`,
                    category: setting.category,
                    name: setting.name,
                    label: setting.label,
                    description: setting.description,
                    keywords: setting.keywords ?? '',
                    route: parentRoute,
                    virtual: true,
                },
                ...(setting.entries ?? []).map(entry => ({
                    key: `virtual.${setting.category}.${setting.name}.${entry.name}`,
                    category: setting.category,
                    name: entry.name,
                    label: `${setting.label}: ${entry.label}`,
                    description: entry.description,
                    keywords: entry.keywords ?? '',
                    route: entry.route ?? parentRoute,
                    virtual: true,
                })),
            ];
        });
        return [...real, ...virtual];
    });

    const searchQuery = ref('');
    const { results } = useFuse(searchQuery, allSettingsForSearch, {
        resultLimit: 10,
        fuseOptions: {
            keys: ['name', 'label', 'description', 'keywords'],
            minMatchCharLength: 1,
            threshold: 0.5,
        }
    });

    function getSettingRoute(setting: Pick<Setting, 'category'>): RouteLocationRaw {
        //TODO Include context and scope once the Settings route supports them
        return getCategoryRoute(setting.category);
    }

    const router = useRouter();
    function gotoSetting(setting: SearchableSetting): Promise<void | NavigationFailure> {
        return router.push(setting.route);
    }

    function getSettingDefinitions(context?: string, scope?: string, category?: string) {
        return allSettings.filter(setting => {
            if (!SHOW_GLPI_WEB_ONLY_SETTINGS && setting.glpiWebOnly) {
                return false;
            }
            if (context && setting.context !== context) {
                return false;
            }
            if (scope && setting.scope !== scope) {
                return false;
            }
            return !(category && setting.category !== category);
        });
    }

    /**
     * Load the current values for the matching settings.
     * Settings are grouped by schema and each schema is queried once.
     * @param itemId ID of the Entity/Profile/User to read item-based settings from. For the user scope, it defaults to the current user.
     */
    async function getSettingValues(context: string, scope?: string, category?: string, itemId?: number) {
        const definitions = getSettingDefinitions(context, scope, category);
        const bySchema = new Map<SettingSchema, Array<Setting>>();
        for (const setting of definitions) {
            const schema = getSettingSchema(setting);
            bySchema.set(schema, [...(bySchema.get(schema) ?? []), setting]);
        }
        // Nothing filtered: still allow loading the whole Config context
        if (bySchema.size === 0 && !scope && !category) {
            return getConfigValues(context, null);
        }

        const results = await Promise.all([...bySchema.entries()].map(([schema, settings]) => {
            if (schema === 'Config') {
                return getConfigValues(context, scope || category ? settings.map(s => s.name) : null);
            }
            return getItemValues(schema, settings, itemId);
        }));
        return Object.assign({}, ...results) as Record<string, any>;
    }

    async function getConfigValues(context: string, names: string[] | null) {
        const nameFilter = names ? `;name=in=(${names.join(',')})` : '';
        const response = await doGraphQLRequest<{
            Config: Array<components['schemas']['Config']>
        }>(`
            query {
                Config(filter: "context==${context}${nameFilter}") {
                    name value
                }
            }
        `);
        const values: Record<string, any> = {};
        (response.data?.Config ?? []).forEach((item) => {
            values[item.name!] = item.value;
        });
        return values;
    }

    async function getItemValues(schema: Exclude<SettingSchema, 'Config'>, settings: Array<Setting>, itemId?: number) {
        if (itemId === undefined && schema === 'UserPreferences') {
            itemId = useSessionStore().getUserID ?? undefined;
        }
        if (itemId === undefined || itemId === null) {
            throw new Error(`An item ID is required to load ${schema} settings`);
        }
        const properties = [...new Set(settings.map(s => s.property ?? s.name))];
        const response = await doGraphQLRequest<Record<string, Array<Record<string, any>>>>(`
            query {
                ${schema}(id: ${Number(itemId)}) {
                    ${properties.join(' ')}
                }
            }
        `);
        const item = response.data?.[schema]?.[0] ?? {};
        const values: Record<string, any> = {};
        settings.forEach((setting) => {
            values[setting.name] = item[setting.property ?? setting.name];
        });
        return values;
    }

    const filteredSettings = computed(() => {
        return results.value.map(result => result.item);
    });

    return {
        getSettingRoute,
        getCategoryRoute,
        gotoSetting,
        getSettingDefinitions,
        getSettingValues,
        searchQuery,
        filteredSettings,
    }
}