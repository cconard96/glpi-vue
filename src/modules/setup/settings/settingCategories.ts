import type { RouteComponent, RouteLocationNormalizedGeneric, RouteLocationRaw, RouteRecordRaw } from "vue-router";

/*
 * Settings category tree. Kept free of heavy imports so the router can generate routes from it
 * without pulling every setting definition into the main bundle. Route components must be lazy imports.
 */

export interface SettingCategoryData {
    label: string;
    description: string;
    icon: string;
    /**
     * Sub-categories. A category with children only shows its sub-categories in the Settings view, never a settings form,
     * so settings that don't belong to a specific child should go in a "General" child.
     */
    children?: Record<string, SettingCategoryData>;
    /**
     * Render a specific route inside the Settings view instead of the default DynamicSettingsForm (or sub-category cards).
     * A child route of the Settings route is generated at /setup/settings/{category path}, so the Settings header and back button stay visible.
     */
    route?: SettingCategoryRoute;
}

export interface SettingCategoryRoute {
    component: RouteComponent | (() => Promise<RouteComponent | { default: RouteComponent }>);
    props?: Record<string, any> | ((route: RouteLocationNormalizedGeneric) => Record<string, any>);
    /**
     * Deeper routes belonging to this category, e.g. an item form opened from a search. Paths are relative to the category's route.
     * They render in place of the category's component (not inside it), and the back button returns to the category's route.
     */
    children?: Array<{
        name: string;
        path: string;
        component: SettingCategoryRoute['component'];
        props?: SettingCategoryRoute['props'];
        /** Label of the last breadcrumb, after the category's own breadcrumb (e.g. the name of the opened item) */
        breadcrumb?: (route: RouteLocationNormalizedGeneric) => string;
    }>;
}

export const settingCategories = {
    'application': {
        label: 'Application',
        description: 'Application settings for your GLPI instance',
        icon: 'ti ti-adjustments'
    },
    'default_preferences': {
        label: 'Default Preferences',
        description: 'Default preferences for users, including language, theme, and notification settings',
        icon: 'ti ti-palette',
    },
    // 'search': {
    //     label: 'Search',
    //     description: 'Search settings',
    //     icon: 'ti ti-search',
    // },
    // 'item_locks': {
    //     label: 'Item locks',
    //     description: 'Locking items when they are edited to prevent concurrent modifications',
    //     icon: 'ti ti-lock',
    // },
    "projects": {
        label: 'Projects',
        description: 'Project management',
        icon: 'ti ti-briefcase',
    },
    "security": {
        label: 'Security',
        description: 'Password policies, 2FA and other security related settings',
        icon: 'ti ti-shield-lock',
    },
    //TODO
    "asset_definitions": {
        label: 'Asset definitions',
        description: 'Custom asset definitions',
        icon: 'ti ti-database-cog',
    },
    "notifications": {
        label: 'Notifications',
        description: 'Notifications',
        icon: 'ti ti-bell',
    },
    "webhooks": {
        label: 'Webhooks',
        description: 'Webhooks',
        icon: 'ti ti-webhook',
    },
    "slm": {
        label: 'Service levels',
        description: 'Service levels (SLA and OLA))',
        icon: 'ti ti-checkup-list',
    },
    "field_unicity": {
        label: 'Field unicity',
        description: 'Field unicity constraints',
        icon: 'ti ti-fingerprint',
    },
    "crontasks": {
        label: 'Automatic actions',
        description: 'Sutomatic actions and scheduled tasks',
        icon: 'ti ti-settings-automation',
    },
    "authentication": {
        label: 'Authentication',
        description: 'Authentication methods and identity providers',
        icon: 'ti ti-login',
        children: {
            "general": {
                label: 'General',
                description: 'Settings common to all authentication sources',
                icon: 'ti ti-adjustments',
            },
            "ldap": {
                label: 'LDAP',
                description: 'LDAP directories',
                icon: 'ti ti-sitemap',
                route: {
                    component: () => import('@/modules/setup/ldap/LDAPDashboard.vue'),
                },
            },
            "mail": {
                label: 'Mail servers',
                description: 'Authentication against IMAP/POP mail servers',
                icon: 'ti ti-mail',
            },
            "cas": {
                label: 'CAS',
                description: 'Central Authentication Service',
                icon: 'ti ti-id-badge',
            },
            "x509": {
                label: 'x509 certificate',
                description: 'Authentication using client certificates',
                icon: 'ti ti-certificate',
            },
            "other": {
                label: 'Other',
                description: 'Authentication delegated to the web server (HTTP/SSO)',
                icon: 'ti ti-server',
            },
        },
    },
    "oauth": {
        label: 'OAuth',
        description: 'OAuth clients',
        icon: 'ti ti-key',
    },
    "email_receivers": {
        label: 'Email receivers',
        description: 'Email receivers and processing',
        icon: 'ti ti-mail',
    },
    "external_links": {
        label: 'External links',
        description: 'External links and integrations',
        icon: 'ti ti-link',
    },
    "plugins": {
        label: 'Plugins',
        description: 'Plugins',
        icon: 'ti ti-puzzle',
    },
    "dictionaries": {
        label: 'Dictionaries',
        description: 'Dictionaries',
        icon: 'ti ti-vocabulary',
    },
    "rules": {
        label: 'Rules',
        description: 'Rules and business logic',
        icon: 'ti ti-book',
    },
    "inventory": {
        label: 'Inventory',
        description: 'Inventory management and discovery',
        icon: 'ti ti-cloud-download',
    },
    "forms": {
        label: 'Forms',
        description: 'Assistance forms',
        icon: 'ti ti-forms',
    }
} as const satisfies Record<string, SettingCategoryData>;

type CategoryPaths<T> = {
    [K in keyof T & string]: K | (T[K] extends { children: infer C } ? `${K}.${CategoryPaths<C>}` : never)
}[keyof T & string];

/** Dot-separated path to a category, e.g. "authentication" or "authentication.ldap" */
export type SettingCategoryPath = CategoryPaths<typeof settingCategories>;

/**
 * Get the chain of categories from the top level down to the category at the given path.
 * Returns null if any segment of the path doesn't exist.
 */
export function getCategoryChain(path: string): Array<SettingCategoryData & { key: string, path: string }> | null {
    const chain: Array<SettingCategoryData & { key: string, path: string }> = [];
    let level: Record<string, SettingCategoryData> | undefined = settingCategories;
    let currentPath = '';
    for (const key of path.split('.')) {
        const category: SettingCategoryData | undefined = level?.[key];
        if (!category) {
            return null;
        }
        currentPath = currentPath ? `${currentPath}.${key}` : key;
        chain.push({ ...category, key, path: currentPath });
        level = category.children;
    }
    return chain;
}

export function getCategory(path: string): SettingCategoryData | null {
    return getCategoryChain(path)?.at(-1) ?? null;
}

/** Path of the parent category, or null for top-level categories */
export function getParentCategoryPath(path: string): string | null {
    const index = path.lastIndexOf('.');
    return index === -1 ? null : path.slice(0, index);
}

/** Full label of a category including its ancestors, e.g. "Authentication > LDAP" */
export function getCategoryLabelPath(path: string, separator = ' > '): string {
    return getCategoryChain(path)?.map(c => c.label).join(separator) ?? path;
}

/** Name of the route generated for a category that defines its own {@link SettingCategoryData.route} */
export function getCategoryRouteName(path: string): string {
    return `Settings.${path}`;
}

/** Route that shows a category: its own route if it defines one, otherwise the generic category view */
export function getCategoryRoute(path: string | null): RouteLocationRaw {
    if (path && getCategory(path)?.route) {
        return { name: getCategoryRouteName(path) };
    }
    return { name: 'Settings', params: { category: path ? path.split('.') : [] } };
}

/**
 * Child routes of the Settings route for every category (at any depth) that defines its own route.
 * Each record has `meta.settingsCategory` set so the Settings view knows which category is active.
 */
export function getSettingsCategoryRoutes(
    categories: Record<string, SettingCategoryData> = settingCategories,
    parentPath: string | null = null,
): RouteRecordRaw[] {
    const records: RouteRecordRaw[] = [];
    for (const [key, category] of Object.entries(categories)) {
        const path = parentPath ? `${parentPath}.${key}` : key;
        const urlPath = path.split('.').join('/');
        if (category.route) {
            const meta = { settingsCategory: path };
            records.push({
                name: getCategoryRouteName(path),
                path: urlPath,
                component: category.route.component,
                props: category.route.props ?? false,
                meta,
            });
            for (const child of category.route.children ?? []) {
                records.push({
                    name: child.name,
                    path: `${urlPath}/${child.path.replace(/^\//, '')}`,
                    component: child.component,
                    props: child.props ?? true,
                    meta: { ...meta, settingsBreadcrumb: child.breadcrumb },
                });
            }
        }
        if (category.children) {
            records.push(...getSettingsCategoryRoutes(category.children, path));
        }
    }
    return records;
}

/**
 * Category path of the current route. Category routes declare it in meta; the generic category route uses the repeatable `category` param.
 * Returns null for the top level of the Settings view.
 */
export function getActiveCategoryPath(route: RouteLocationNormalizedGeneric): string | null {
    if (typeof route.meta.settingsCategory === 'string') {
        return route.meta.settingsCategory;
    }
    const segments = ([] as string[]).concat(route.params.category ?? []);
    return segments.length ? segments.join('.') : null;
}

/** True when on a deeper route belonging to a category (one of its {@link SettingCategoryRoute.children}) */
export function isCategorySubRoute(route: RouteLocationNormalizedGeneric): boolean {
    const path = getActiveCategoryPath(route);
    return path !== null
        && typeof route.meta.settingsCategory === 'string'
        && route.name !== getCategoryRouteName(path);
}

/**
 * Breadcrumbs for the Settings view: Setup > Settings > each category level > sub-route label (if any).
 * Every crumb except the current page links to its level.
 */
export function getSettingsBreadcrumbs(route: RouteLocationNormalizedGeneric): Array<{ label: string, route?: RouteLocationRaw, disabled?: boolean }> {
    const path = getActiveCategoryPath(route);
    const chain = path ? (getCategoryChain(path) ?? []) : [];
    const subRoute = isCategorySubRoute(route);
    const subRouteLabel = subRoute && typeof route.meta.settingsBreadcrumb === 'function'
        ? route.meta.settingsBreadcrumb(route) as string
        : null;

    const crumbs: Array<{ label: string, route?: RouteLocationRaw, disabled?: boolean }> = [
        { label: 'Setup', disabled: true },
        { label: 'Settings', route: path === null ? undefined : getCategoryRoute(null) },
    ];
    chain.forEach((category, index) => {
        const isCurrent = index === chain.length - 1 && !subRoute;
        crumbs.push({ label: category.label, route: isCurrent ? undefined : getCategoryRoute(category.path) });
    });
    if (subRouteLabel) {
        crumbs.push({ label: subRouteLabel });
    }
    return crumbs;
}
