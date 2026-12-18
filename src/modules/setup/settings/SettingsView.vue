<script setup lang="ts">
    import { computed, onMounted, onUnmounted, useId } from "vue";
    import AutoComplete from '@cjdevstudios/bumblevue/autocomplete';
    import InputGroup from '@cjdevstudios/bumblevue/inputgroup';
    import InputGroupAddon from '@cjdevstudios/bumblevue/inputgroupaddon';
    import ProgressSpinner from '@cjdevstudios/bumblevue/progressspinner';
    import { useSettings, SearchableSetting, getActiveCategoryPath, getCategory, getCategoryLabelPath } from "./useSettings.ts";
    import { useI18n } from "vue-i18n";
    import { RouterView, useRoute } from "vue-router";

    /*
     * Shell of the Settings view (search and header). The content is rendered by child routes:
     * either the generic category view (sub-category cards or settings form) or a route defined by the category itself.
     * Navigating up the hierarchy is done with the breadcrumbs (see getSettingsBreadcrumbs).
     */

    const { t: $t } = useI18n();
    const { searchQuery, filteredSettings, gotoSetting: gotoSearchResult } = useSettings();
    const route = useRoute();

    const activeCategoryPath = computed(() => getActiveCategoryPath(route));
    const activeCategory = computed(() => activeCategoryPath.value ? getCategory(activeCategoryPath.value) : null);

    // noinspection JSDeprecatedSymbols
    /** * On Mac, show '⌘' instead of 'Ctrl' for the search shortcut. */
    const searchModifier = navigator.platform.toUpperCase().includes('MAC') ? '⌘' : 'Ctrl';
    const searchInputID = useId();

    function handleKeyDown(event: KeyboardEvent) {
        if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
            event.preventDefault();
            const searchInput = document.getElementById(searchInputID) as HTMLInputElement;
            if (searchInput) {
                searchInput.focus();
            }
        }
    }
    onMounted(() => {
        document.title = $t('setup.setting.menu_label', 'Settings');
        window.addEventListener('keydown', handleKeyDown);
    });
    onUnmounted(() => {
        window.removeEventListener('keydown', handleKeyDown);
    });

    function onSearchSelect(setting: SearchableSetting) {
        searchQuery.value = '';
        gotoSearchResult(setting);
    }
</script>

<template>
    <section class="h-full overflow-hidden">
        <div class="flex flex-col h-full">
            <div class="flex flex-row-reverse mb-2 basis-auto">
                <InputGroup>
                    <AutoComplete :inputId="searchInputID" placeholder="Search all settings"
                                  v-model="searchQuery" :suggestions="filteredSettings" :delay="150" optionLabel="label" @optionSelect="onSearchSelect($event.value)">
                        <template #option="{option}">
                            <div v-tooltip.bottom="option.label" class="p-2 hover:bg-primary/10 rounded cursor-pointer">
                                <div class="font-semibold">
                                    {{ getCategoryLabelPath(option.category) }} > {{ option.label }}
                                </div>
                                <div class="text-sm text-muted-color">
                                    {{ option?.description }}
                                </div>
                            </div>
                        </template>
                    </AutoComplete>
                    <InputGroupAddon>
                        <kbd>{{ searchModifier }}+K</kbd>
                    </InputGroupAddon>
                </InputGroup>
            </div>
            <div class="flex flex-col h-full min-h-0 p-2">
                <div class="mb-4">
                    <h1 class="text-heading-1 mb-2">
                        <template v-if="activeCategory">
                            <i v-if="activeCategory.icon" :class="`${activeCategory.icon} me-2`"></i>
                            {{ activeCategory.label }}
                        </template>
                        <template v-else-if="activeCategoryPath === null">Settings</template>
                        <template v-else>Unknown category</template>
                    </h1>
                </div>
                <RouterView v-slot="{ Component }">
                    <Suspense>
                        <component :is="Component" :key="route.path" class="min-h-0" />
                        <template #fallback>
                            <div class="flex justify-center items-center h-full w-full">
                                <ProgressSpinner />
                            </div>
                        </template>
                    </Suspense>
                </RouterView>
            </div>
        </div>
    </section>
</template>

<style scoped>

</style>