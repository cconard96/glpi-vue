<script setup lang="ts">
    import DataView from '@cjdevstudios/bumblevue/dataview';
    import SelectButton from "@cjdevstudios/bumblevue/selectbutton";
    import Button from "@cjdevstudios/bumblevue/button";
    import Tag from "@cjdevstudios/bumblevue/tag";
    import { useApi } from "@/common/api/useApi.ts";
    import { ref } from "vue";
    import { useI18n } from "vue-i18n";
    import { RouterLink } from "vue-router";

    const layout = ref('grid');
    const { doGraphQLRequest } = useApi();
    const { t: $t } = useI18n();

    /**
     * Return if the directory is LDAPS, StartTLS, regular LDAP or unknown based on the host (may contain a protocol) and port
     * @todo Finish this check. GLPI API is missing some required information (like the use_tls flag which indicates StartTLS).
     */
    const getLDAPConnectionType = (directory: { host: string, port: number }): {
        label: string,
        severity: string,
        icon: string,
        tooltip: string,
    } => {
        const host = directory.host.toLowerCase();
        const port = directory.port;

        if (host.startsWith('ldaps://') || port === 636) {
            return {
                label: 'LDAPS',
                severity: 'success',
                icon: '',
                tooltip: '',
            };
        } else if (host.startsWith('ldap://') || port === 389) {
            return {
                label: 'LDAP',
                severity: 'danger',
                icon: 'font-bold ti ti-alert-triangle',
                tooltip: $t('setup.authentication.ldap.unsecure_connection_type', 'LDAP is not secure. Consider using LDAPS instead.'),
            };
        } else {
            return {
                label: 'Unknown',
                severity: 'warn',
                icon: 'font-bold ti ti-question-mark',
                tooltip: $t('setup.authentication.ldap.unknown_connection_type', 'Unknown connection type. Please check the host and port settings.'),
            };
        }
    };

    const { directories, replicas, entities } = await doGraphQLRequest(`
        query {
            LDAPDirectory { id name is_default is_active host port }
            LDAPDirectoryReplicate { id ldap_directory { id } }
            Entity { id, authldap { id } }
        }
    `).then((res) => {
        // inject connection type info into each directory object for easier access in the template
        res.data.LDAPDirectory.forEach((directory) => {
            directory.connection_type = getLDAPConnectionType(directory);
        });
        return {
            directories: res.data.LDAPDirectory,
            replicas: res.data.LDAPDirectoryReplicate,
            entities: res.data.Entity || [],
        };
    });

    const getReplicaCount = (directory: { id: number }): number => {
        return replicas.filter((replica) => replica.ldap_directory.id === directory.id).length;
    };

    const getEntityCount = (directory: { id: number, is_default: boolean}): number => {
        return entities.filter((entity) => entity.authldap?.id === directory.id || (directory.is_default && !entity.authldap)).length;
    };

    const defaultDirLabel = $t('setup.authentication.ldap.default_directory', 'Default Directory');
    const notDefaultDirLabel = $t('setup.authentication.ldap.not_default_directory', 'Not Default Directory');
</script>

<template>
    <section class="overflow-hidden">
        <DataView :value="directories" :rows="directories.length" layout="grid" class="h-full flex flex-col" :pt:content="{'class': 'h-full overflow-y-auto'}">
            <template #header>
                <div class="flex flex-row justify-between">
                    <div>
                        <Button class="items-baseline" icon="ti ti-plus" size="small" :label="$t('item.add')"></Button>
                    </div>
                    <SelectButton v-model="layout" :options="['list', 'grid']">
                        <template #option="slotProps">
                            <i
                                :title="slotProps.option === 'list' ? 'List' : 'Grid'"
                                :aria-label="slotProps.option === 'list' ? 'List' : 'Grid'"
                                :class="slotProps.option === 'list' ? 'ti ti-layout-list' : 'ti ti-layout-grid'"
                            ></i>
                        </template>
                    </SelectButton>
                </div>
            </template>
            <template #grid>
                <div class="grid gap-4 p-2" :class="layout === 'list' ? 'grid-cols-1' : 'grid-cols-1 lg:grid-cols-2 xl:grid-cols-3'">
                    <div v-for="directory in directories" :key="directory.id" class="flex p-4 border border-(--p-dataview-border-color) rounded-lg shadow-sm">
                        <div class="grow shrink basis-0">
                            <div class="flex justify-between">
                                <div class="flex gap-2 items-baseline">
                                    <i :class="directory.is_default ? 'ti ti-star-filled text-yellow-500' : 'ti ti-star text-muted-color'"
                                       :title="directory.is_default ? defaultDirLabel : notDefaultDirLabel"
                                       :aria-label="directory.is_default ? defaultDirLabel : notDefaultDirLabel"
                                    ></i>
                                    <RouterLink :to="`/setup/settings/authentication/ldap/${directory.id}`" class="text-xl font-semibold mb-2">
                                        {{ directory.name }}
                                    </RouterLink>
                                </div>
                                <Tag :value="directory.connection_type.label"
                                     class="mb-2 select-none"
                                     :severity="directory.connection_type.severity"
                                     :icon="directory.connection_type.icon"
                                     :title="directory.connection_type.tooltip" />
                            </div>
                            <div>
                                <Tag :value="directory.is_active ? $t('setup.authentication.ldap.active', 'Active') : $t('setup.authentication.ldap.inactive', 'Inactive')"
                                     class="mb-2 select-none"
                                     :severity="directory.is_active ? 'info' : 'warn'"
                                     :icon="directory.is_active ? 'ti ti-plug-connected' : 'ti ti-plug-connected-x'" />
                                <Tag v-if="getReplicaCount(directory)"
                                     :value="$t('setup.authentication.ldap.replica_count', { count: getReplicaCount(directory) }, '{count} Replicas')"
                                     :severity="'secondary'"
                                />
                                <Tag v-if="getEntityCount(directory)"
                                     class="mb-2 select-none"
                                     :value="$t('setup.authentication.ldap.entity_count', { count: getEntityCount(directory) }, '{count} Entities')"
                                     :severity="'secondary'"
                                />
                            </div>
                        </div>
                    </div>
                </div>
            </template>
        </DataView>
    </section>
</template>

<style scoped></style>
