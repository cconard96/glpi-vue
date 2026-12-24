<script setup lang="ts">
    import TabbedForm from "@/common/TabbedForm.vue";
    import ItemFormHeader from "@/common/forms/ItemFormHeader.vue";
    import { TabDefinition } from "@/types";
    import { useI18n } from "vue-i18n";
    import { getEmptyItem, loadItem, useLDAPDirectory } from "@/modules/setup/ldap/useLDAPDirectory.ts";
    import { defineAsyncComponent, provide } from "vue";

    const props = defineProps<{
        id?: number;
    }>();

    const { t: $t } = useI18n();

    const tabs: Array<TabDefinition> = [
        {
            key: 'main',
            label: $t('setup.authentication.ldap.label', 1, {
                default: 'LDAP Directory | LDAP Directories'
            }),
            icon: 'ti ti-address-book',
            component: defineAsyncComponent(() => import('@/modules/setup/ldap/LDAPItemForm.vue')),
        }
    ];

    const isNewItem = !props.id;
    const ldapDirectory = useLDAPDirectory(!isNewItem ? await loadItem(props.id) : await getEmptyItem());
    provide('mainItem', ldapDirectory);
</script>

<template>
    <div class="grid grid-rows-[auto_1fr] h-full overflow-hidden">
        <ItemFormHeader></ItemFormHeader>
        <TabbedForm :tabs="tabs"></TabbedForm>
    </div>
</template>

<style scoped></style>
