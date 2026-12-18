<script setup lang="ts">
    import { computed } from "vue";
    import Button from '@cjdevstudios/bumblevue/button';
    import { useRouter } from "vue-router";
    import { useDeviceCapabilities } from "@/common/useDeviceCapabilities.ts";
    import DynamicSettingsForm from "./DynamicSettingsForm.vue";
    import { getCategory, getCategoryRoute, settingCategories, SettingCategoryData } from "./settingCategories.ts";

    /**
     * Default content of a settings category: its sub-category cards if it has children, otherwise its settings form.
     * Categories that define their own route are rendered by that route instead.
     */
    const props = defineProps<{
        /** Dot-separated category path. If not provided, the top-level categories are displayed. */
        category?: string,
    }>();

    const { isMobileScreenSize } = useDeviceCapabilities();
    const router = useRouter();

    const activeCategory = computed(() => props.category ? getCategory(props.category) : null);
    /** Categories to show as cards: the top-level ones, or the children of the active category */
    const visibleCategories = computed<Record<string, SettingCategoryData> | null>(() => {
        if (!props.category) {
            return settingCategories;
        }
        return activeCategory.value?.children ?? null;
    });

    function gotoChildCategory(key: string) {
        router.push(getCategoryRoute(props.category ? `${props.category}.${key}` : key));
    }
</script>

<template>
    <div v-if="visibleCategories"
         :class="isMobileScreenSize ? 'grid grid-cols-1 gap-2 overflow-auto px-2' : 'grid grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4 gap-4 overflow-auto px-2'">
        <div v-for="(category, categoryKey) in visibleCategories" :key="categoryKey" class="p-4 border rounded-lg shadow-sm select-none cursor-pointer border-surface-600" role="button" @click="gotoChildCategory(categoryKey)">
            <div class="flex justify-between">
                <h2 class="text-heading-2">
                    <i v-if="category.icon" :class="`${category.icon} me-2`"></i>
                    {{ category.label }}
                </h2>
                <Button v-if="isMobileScreenSize" icon="ti ti-chevron-right" variant="text" size="small" aria-label="Go to settings"
                        class="p-0" :pt:icon="{class: 'text-2xl'}"></Button>
            </div>
            <div v-if="category.description" class="text-muted-color">{{ category.description }}</div>
        </div>
    </div>
    <div v-else-if="activeCategory" class="overflow-auto px-2">
        <DynamicSettingsForm context="core" scope="global" :category="props.category!"></DynamicSettingsForm>
    </div>
</template>
