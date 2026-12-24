import { useApi } from '@/common/api/useApi.ts';
import { defineAsyncComponent } from "vue";
import { RouteLocationNormalizedGeneric, RouteRecordRaw } from "vue-router";
import { i18n } from "./i18n.ts"
import { useSessionStore } from "@/common/useSessionStore.ts";
import { getSettingsBreadcrumbs, getSettingsCategoryRoutes } from "@/modules/setup/settings/settingCategories.ts";

function normalizeItemtype<T extends string>(itemtype: T): Capitalize<T> {
    return (itemtype.charAt(0).toUpperCase() + itemtype.slice(1)) as Capitalize<T>;
}

function getComponentModuleLabel(component_module: string): string {
    switch (component_module) {
        case 'assets':
            return i18n.global.t('assets.menu_label');
        case 'assistance':
            return i18n.global.t('assistance.menu_label');
        case 'management':
            return i18n.global.t('management.menu_label');
        case 'tools':
            return i18n.global.t('tools.menu_label');
        case 'administration':
            return i18n.global.t('administration.menu_label');
        case 'setup':
            return i18n.global.t('setup.menu_label');
        default:
            return component_module.charAt(0).toUpperCase() + component_module.slice(1);
    }
}

function getComponentModuleBreadcrumbActionsComponent(component_module: string) {
    switch (component_module) {
        case 'assets':
            return defineAsyncComponent(() => import('@/common/layout/AssetItemBreadcrumbActions.vue'));
        case 'projects':
            return defineAsyncComponent(() => import('@/common/layout/ProjectBreadcrumbActions.vue'));
        default:
            return null;
    }
}

const allModulesPattern = 'assets|assistance|management|tools|administration|setup';
const itemtypePattern = '[a-zA-Z_]+';

export const routes: RouteRecordRaw[] = [
    {
        name: 'auth_callback',
        path: '/auth-callback',
        props: (route) => {
            return {
                code: route.query.code,
                state: route.query.state,
                error: route.query.error,
                error_description: route.query.error_description,
            };
        },
        component: () => import('@/views/AuthCallbackView.vue'),
        meta: {requiresAuth: false}
    },
    { name: 'Login', path: '/login', component: () => import('@/views/LoginView.vue'), meta: {requiresAuth: false} },
    {
        name: 'Home',
        path: '/',
        component: () => import('@/views/HomeView.vue'),
        children: [
            { name: 'Homepage', path: '/', component: () => import('@/modules/home/Homepage.vue'), props: true },
            { name: 'ServiceCatalog', path: '/ServiceCatalog', component: () => import('@/modules/home/HelpdeskView.vue'), props: true },
            {
                name: 'ITILTimeline',
                path: 'assistance/:itemtype(ticket|change|problem)/:id(\\d+)',
                component: () => import('@/modules/assistance/timeline/TimelineView.vue'),
                props: (route: RouteLocationNormalizedGeneric) => {
                    const id = parseInt(route.params.id as string);
                    return {
                        itemtype: route.params.itemtype,
                        id: isNaN(id) ? null : id,
                    };
                },
                meta: {
                    breadcrumbs: (route: RouteLocationNormalizedGeneric) => {
                        return [
                            { label: getComponentModuleLabel('assistance'), disabled: true },
                            { label: normalizeItemtype(route.params.itemtype as string), route: `/assistance/${route.params.itemtype}` },
                        ];
                    }
                }
            },
            {
                name: 'AssistanceSearch',
                path: `assistance/:itemtype(ticket|change|problem)`,
                component: () => import('@/modules/assistance/search/AssistanceSearch.vue'),
                props: (route) => {
                    return {
                        itemtype: normalizeItemtype(route.params.itemtype as string),
                    };
                },
                meta: {
                    breadcrumbs: (route: RouteLocationNormalizedGeneric) => {
                        return [
                            { label: getComponentModuleLabel('assistance'), disabled: true },
                            { label: normalizeItemtype(route.params.itemtype as string), route: `/assistance/${route.params.itemtype}` }
                        ];
                    },
                    breadcrumbActionsComponent: (route: RouteLocationNormalizedGeneric) => {
                        return getComponentModuleBreadcrumbActionsComponent('assistance');
                    }
                }
            },
            {
                name: 'LDAPDashboard',
                path: 'setup/settings/authentication/ldap',
                alias: ['setup/ldapserver'],
                component: () => import('@/modules/setup/ldap/LDAPDashboard.vue'),
                meta: {
                    breadcrumbs: () => {
                        return [
                            { label: getComponentModuleLabel('setup'), disabled: true },
                            { label: 'Settings', route: `/setup/settings` },
                            { label: 'Authentication', route: `/setup/settings/authentication` },
                            { label: 'LDAP', route: `/setup/settings/authentication/ldap` },
                        ];
                    }
                }
            },
            {
                name: 'LDAPForm',
                path: 'setup/settings/authentication/ldap/:id(\\d+)',
                alias: ['setup/ldapserver/:id(\\d+)'],
                component: () => import('@/modules/setup/ldap/LDAPItemView.vue'),
                props: (route: RouteLocationNormalizedGeneric) => {
                    const id = parseInt(route.params.id as string);
                    return {
                        id: isNaN(id) ? null : id,
                    };
                },
                meta: {
                    breadcrumbs: () => {
                        return [
                            { label: getComponentModuleLabel('setup'), disabled: true },
                            { label: 'Settings', route: `/setup/settings` },
                            { label: 'Authentication', route: `/setup/settings/authentication` },
                            { label: 'LDAP', route: `/setup/settings/authentication/ldap` },
                        ];
                    }
                }
            },
            {
                name: 'Search',
                path: `:component_module(${allModulesPattern})/:itemtype(${itemtypePattern})`,
                component: () => import('@/common/search/SearchComponent.vue'),
                props: (route) => {
                    return {
                        component_module: route.params.component_module as string,
                        itemtype: normalizeItemtype(route.params.itemtype as string),
                    };
                },
                meta: {
                    breadcrumbs: (route: RouteLocationNormalizedGeneric) => {
                        return [
                            ...route.params.component_module ? [
                                { label: getComponentModuleLabel(route.params.component_module as string), disabled: true }
                            ] : [],
                            { label: normalizeItemtype(route.params.itemtype as string), route: `/${route.params.component_module}/${route.params.itemtype}` }
                        ];
                    },
                    breadcrumbActionsComponent: (route: RouteLocationNormalizedGeneric) => {
                        let componentModule = route.params.component_module as string;
                        if (componentModule === 'tools' && route.params.itemtype === 'project') {
                            componentModule = 'projects'; // use projects breadcrumb actions for tools/project search
                        }
                        return getComponentModuleBreadcrumbActionsComponent(componentModule);
                    }
                }
            },
            {
                name: 'RenderedForm',
                path: 'assistance/form/:form_id(\\d+)',
                component: () => import('@/modules/assistance/forms/viewer/FormViewer.vue'),
                props: (route: RouteLocationNormalizedGeneric) => {
                    const form_id = parseInt(route.params.form_id as string);
                    return {
                        form_id: isNaN(form_id) ? null : form_id,
                    };
                },
                meta: {
                    breadcrumbs: (route: RouteLocationNormalizedGeneric) => {
                        return [
                            { label: getComponentModuleLabel('assistance'), disabled: true },
                            { label: 'Form', route: `/assistance/form/${route.params.form_id}` },
                        ];
                    }
                }
            },
            {
                name: 'FormEditor',
                path: 'assistance/form/:form_id(\\d+)/edit',
                component: () => import('@/modules/assistance/forms/FormEditorView.vue'),
                meta: {
                    breadcrumbs: (route: RouteLocationNormalizedGeneric) => {
                        return [
                            { label: getComponentModuleLabel('assistance'), disabled: true },
                            { label: 'Form', route: `/assistance/form/${route.params.form_id}` },
                            { label: 'Edit', disabled: true },
                        ];
                    }
                }
            },
            {
                name: 'AssistanceStats',
                path: '/assistance/statistics',
                alias: ['/assistance/stat', '/assistance/stats'],
                component: () => import('@/modules/assistance/stats/StatisticsView.vue'),
                meta: {
                    breadcrumbs: () => {
                        return [
                            { label: 'Assistance', disabled: true },
                            { label: 'Statistics', route: `/assistance/statistics` },
                        ];
                    }
                }
            },
            {
                name: 'AssetItemForm',
                path: `:component_module(assets)/:itemtype(${itemtypePattern})/:id(\\d+)`,
                component: () => import('@/modules/assets/AssetItemView.vue'),
                props: (route: RouteLocationNormalizedGeneric) => {
                    return {
                        component_module: 'assets',
                        itemtype: normalizeItemtype(route.params.itemtype as string),
                        id: parseInt(route.params.id as string),
                    };
                },
                meta: {
                    breadcrumbs: (route: RouteLocationNormalizedGeneric) => {
                        return [
                            { label: getComponentModuleLabel('assets'), disabled: true },
                            { label: normalizeItemtype(route.params.itemtype as string), route: `/assets/${route.params.itemtype}` },
                        ];
                    },
                    breadcrumbActionsComponent: () => getComponentModuleBreadcrumbActionsComponent('assets'),
                }
            },
            {
                name: 'AssetItemFormByUniqueField',
                path: `:component_module(assets)/:itemtype(${itemtypePattern})/:unique_field(uuid|name|serial|otherserial)/:unique_value`,
                component: () => import('@/modules/assets/AssetItemView.vue'),
                beforeEnter: async (to: RouteLocationNormalizedGeneric) => {
                    const { doGraphQLRequest } = useApi();
                    const itemtype = normalizeItemtype(to.params.itemtype as string);
                    const unique_field = to.params.unique_field;
                    const unique_value = to.params.unique_value;
                    return await doGraphQLRequest(`query { ${itemtype}(filter: "${unique_field}=='${unique_value}'") { id } }`).then(response => {
                        const items = response.data[itemtype];
                        if (items.length === 1) {
                            return {path: `/assets/${to.params.itemtype}/${items[0].id}`};
                        } else if (items.length > 1) {
                            // multiple results, redirect to search page with filter
                            return { path: `/assets/${to.params.itemtype}`, query: { filter: `${unique_field}=='${unique_value}'` } };
                        } else {
                            return { name: 'NotFound' };
                        }
                    });
                }
            },
            {
                name: 'NewAssetItemForm',
                path: `:component_module(assets)/:itemtype(${itemtypePattern})/new`,
                component: () => import('@/modules/assets/AssetItemView.vue'),
                props: (route: RouteLocationNormalizedGeneric) => {
                    return {
                        component_module: 'assets',
                        itemtype: normalizeItemtype(route.params.itemtype as string),
                        id: 0,
                    };
                },
                meta: {
                    breadcrumbs: (route: RouteLocationNormalizedGeneric) => {
                        return [
                            { label: getComponentModuleLabel('assets'), disabled: true },
                            { label: normalizeItemtype(route.params.itemtype as string), route: `/assets/${route.params.itemtype}` },
                        ];
                    },
                    breadcrumbActionsComponent: () => getComponentModuleBreadcrumbActionsComponent('assets'),
                }
            },
            {
                name: 'ItemForm',
                path: ':component_module(assistance|management|tools|administration|setup)/:itemtype/:id(\\d+)',
                component: () => import('@/common/TabbedForm.vue'),
                props: (route: RouteLocationNormalizedGeneric) => {
                    const id = parseInt(route.params.id as string);
                    return {
                        component_module: route.params.component_module,
                        itemtype: route.params.itemtype,
                        id: isNaN(id) ? null : id,
                    };
                },
                meta: {
                    breadcrumbs: (route: RouteLocationNormalizedGeneric) => {
                        return [
                            ...route.params.component_module ? [
                                { label: getComponentModuleLabel(route.params.component_module as string), disabled: true }
                            ] : [],
                            { label: normalizeItemtype(route.params.itemtype as string), route: `/${route.params.component_module}/${route.params.itemtype}` },
                        ];
                    },
                    breadcrumbActionsComponent: (route: RouteLocationNormalizedGeneric) => {
                        return route.params.itemtype === 'project' ? getComponentModuleBreadcrumbActionsComponent('projects') : null;
                    },
                }
            },
            {
                name: 'NewItemForm',
                path: ':component_module(assistance|management|tools|administration|setup)/:itemtype/new',
                component: () => import('@/common/TabbedForm.vue'),
                props: true,
                meta: {
                    breadcrumbs: (route: RouteLocationNormalizedGeneric) => {
                        return [
                            ...route.params.component_module ? [
                                { label: getComponentModuleLabel(route.params.component_module as string), disabled: true }
                            ] : [],
                            { label: normalizeItemtype(route.params.itemtype as string), route: `/${route.params.component_module}/${route.params.itemtype}` },
                        ];
                    }
                }
            },
            {
                name: 'Knowbase',
                path: 'tools/knowbase/:article_id(\\d+)?',
                alias: ['tools/knowbase/:article_id(\\d+)?', '/tools/knowledgebase/:article_id(\\d+)?', '/tools/kb/:article_id(\\d+)?'],
                component: () => import('@/modules/tools/kb/KBSearchView.vue'),
                meta: {
                    breadcrumbs: () => {
                        return [
                            { label: 'Tools', disabled: true },
                            { label: 'Knowledge Base', route: `/tools/knowbase` },
                        ];
                    }
                }
            },
            {
                name: 'Planning',
                path: 'assistance/planning',
                component: () => import('@/modules/assistance/planning/PlanningView.vue'),
            },
            {
                name: 'PluginDirectory',
                path: 'setup/plugin',
                component: () => import('@/modules/setup/plugins/PluginDirectory.vue'),
            },
            {
                path: 'setup/settings',
                component: () => import('@/modules/setup/settings/SettingsView.vue'),
                meta: {
                    // Inherited by all child routes (route meta is merged), so breadcrumbs follow the category hierarchy
                    breadcrumbs: getSettingsBreadcrumbs,
                },
                children: [
                    // Categories with their own route. Static paths rank above the generic route below.
                    ...getSettingsCategoryRoutes(),
                    {
                        name: 'Settings',
                        // Each segment is one level of the category path, e.g. /setup/settings/authentication/general
                        path: ':category(\\w+)*',
                        component: () => import('@/modules/setup/settings/SettingsCategoryContent.vue'),
                        props: (route: RouteLocationNormalizedGeneric) => {
                            const segments = ([] as string[]).concat(route.params.category ?? []);
                            return {
                                category: segments.length ? segments.join('.') : undefined,
                            };
                        },
                    },
                ],
            },
            {
                name: 'GlobalProjectKanban',
                path: ':component_module(tools)/:itemtype(project)/kanban',
                component: () => import('@/modules/tools/projects/ProjectKanban.vue'),
                meta: {
                    title: 'Global Project Kanban',
                    breadcrumbs: () => {
                        return [
                            { label: 'Project', disabled: true },
                            { label: 'Global Kanban', route: `/tools/project/kanban` },
                        ];
                    },
                    breadcrumbActionsComponent: () => getComponentModuleBreadcrumbActionsComponent('projects'),
                }
            },
            {
                name: 'ProjectKanban',
                path: ':component_module(tools)/:itemtype(project)/:id(\\d+)/kanban',
                component: () => import('@/modules/tools/projects/ProjectKanban.vue'),
                meta: {
                    title: 'Project Kanban',
                    breadcrumbs: (route: RouteLocationNormalizedGeneric) => {
                        return [
                            { label: 'Project', route: `/tools/project` },
                            { label: `#${route.params.id}`, route: `/tools/project/${route.params.id}` },
                            { label: 'Kanban', route: `/tools/project/${route.params.id}/kanban` },
                        ];
                    },
                    breadcrumbActionsComponent: () => getComponentModuleBreadcrumbActionsComponent('projects'),
                }
            },
            {
                name: 'NewProjectForm',
                path: `:component_module(tools)/:itemtype(project)/new`,
                component: () => import('@/modules/tools/projects/ProjectForm.vue'),
                props: (route: RouteLocationNormalizedGeneric) => {
                    return {
                        component_module: 'tools',
                        itemtype: normalizeItemtype(route.params.itemtype as string),
                        id: 0,
                    };
                },
                meta: {
                    breadcrumbs: (route: RouteLocationNormalizedGeneric) => {
                        return [
                            { label: getComponentModuleLabel('assets'), disabled: true },
                            { label: normalizeItemtype(route.params.itemtype as string), route: `/tools/${route.params.itemtype}` },
                        ];
                    },
                    breadcrumbActionsComponent: () => getComponentModuleBreadcrumbActionsComponent('projects'),
                }
            },
            {
                name: 'ProjectForm',
                path: `:component_module(tools)/:itemtype(project)/:id`,
                component: () => import('@/modules/tools/projects/ProjectItemView.vue'),
                props: (route: RouteLocationNormalizedGeneric) => {
                    return {
                        component_module: 'tools',
                        id: parseInt(route.params.id as string),
                    };
                },
                meta: {
                    breadcrumbs: (route: RouteLocationNormalizedGeneric) => {
                        return [
                            { label: getComponentModuleLabel('assets'), disabled: true },
                            { label: normalizeItemtype(route.params.itemtype as string), route: `/tools/${route.params.itemtype}` },
                        ];
                    },
                    breadcrumbActionsComponent: () => getComponentModuleBreadcrumbActionsComponent('projects'),
                }
            },
            { name: 'NotFound', path: '/:pathMatch(.*)*', component: () => import('@/views/NotFoundView.vue') }
        ],
    },
    { name: 'NotFoundAnonymous', path: '/:pathMatch(.*)*', component: () => import('@/views/NotFoundView.vue') }
];