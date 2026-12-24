import type { BaseItemDefinition, useBaseItem } from "@/types";
import { useI18n } from "vue-i18n";
import {
    loadItem as loadBaseItem,
    getEmptyItem as getBaseEmptyItem,
    getDefaultRightChecks,
    purgeItem as purgeBaseItem,
} from "@/common/useBaseItem.ts";
import { ref, Ref } from "vue";
import type { components } from "../../../../data/hlapiv2_schema";
import { ToastServiceMethods } from "@cjdevstudios/bumblevue";
import { AxiosResponse } from "axios";
import { BaseRights, useSessionStore } from "@/common/useSessionStore.ts";
import { useConfirm } from "@cjdevstudios/bumblevue/useconfirm";

const { hasRight } = useSessionStore();

const LDAPDirectoryDefinition: BaseItemDefinition<'LDAPDirectory'> = {
    key: 'LDAPDirectory',
    module: 'setup',
    restEndpoint: '/Setup/LDAPDirectory',
    getLabel: (count: number) => {
        const { t: $t } = useI18n();
        return $t('setup.ldapdirectory.label', count, {
            default: 'LDAP Directory | LDAP Directories',
        });
    },
    icon: 'ti ti-address-book',
    rightname: 'config',
    ...getDefaultRightChecks('config'),
    canView: () => hasRight('config', BaseRights.READ),
    canUpdate: () => hasRight('config', BaseRights.UPDATE),
    canCreate: () => hasRight('config', BaseRights.UPDATE),
    canDelete: () => hasRight('config', BaseRights.UPDATE),
    canPurge: () => hasRight('config', BaseRights.UPDATE),
};

/**
 * Parse the data from the form fields into the format expected by the API.
 * Our UI provides a simpler interface for the user.
 */
function parseFormFieldValues(values: components['schemas']['LDAPDirectory']): components['schemas']['LDAPDirectory'] {
    // Parse the host field which we use as a combined field for host and port for easier setup
    // Host may have a protocol prefix (ldap:// or ldaps://) and may have a port specified (e.g. ldap.example.com:389)
    // If the protocol is specified, we can use that to determine the port if missing
    if (values.host) {
        let host = values.host;
        let port = null;
        if (host.startsWith('ldap://')) {
            host = host.replace('ldap://', '');
            port = 389;
        } else if (host.startsWith('ldaps://')) {
            host = host.replace('ldaps://', '');
            port = 636;
        }
        if (host.includes(':')) {
            const parts = host.split(':');
            host = parts[0];
            port = parseInt(parts[1]);
        }
        values.host = host;
        if (port) {
            values.port = port;
        }
    }

    return values;
}

/**
 * Parse the data from the API into the format expected by the form fields.
 * Our UI provides a simpler interface for the user.
 */
function parseAPIFieldValues(values: components['schemas']['LDAPDirectory']): components['schemas']['LDAPDirectory'] {
    // Guess protocol based on the port if not specified then build the new host value with a protocol prefix and port (if not using default ports)
    if (values.host) {
        let host = values.host;
        let port = values.port;
        if (!host.startsWith('ldap://') && !host.startsWith('ldaps://')) {
            if (port === 636) {
                host = `ldaps://${host}`;
            } else {
                host = `ldap://${host}`;
            }
        }
        if ((port && port !== 389 && port !== 636) || host.includes(':')) {
            host = `${host}:${port}`;
        }
        values.host = host;
    }

    return values;
}

export function loadItem(id: number, fields: string[] = []) {
    return loadBaseItem<'LDAPDirectory'>('LDAPDirectory', id, fields).then((item) => {
        return ref(parseAPIFieldValues(item.value));
    });
}

export function getEmptyItem() {
    return getBaseEmptyItem<'LDAPDirectory'>('LDAPDirectory');
}

export function useLDAPDirectory(item: Ref<components['schemas']['LDAPDirectory']>): useBaseItem<'LDAPDirectory'> & {
    createOrUpdateItem: (fields: components['schemas']['LDAPDirectory'], toastService?: ToastServiceMethods, redirectToNewItem?: boolean) => Promise<void | AxiosResponse>;
    purgeItem: (skipConfirmation: boolean) => Promise<boolean>;
} {
    function createOrUpdateItem(fields: components['schemas']['LDAPDirectory'], toastService: ToastServiceMethods = null, redirectToNewItem: boolean = true): Promise<void | AxiosResponse> {
        const handleFailure = (err) => {
            if (err.response && err.response.data && err.response.data.message) {
                toastService.add({severity: 'error', summary: 'Error', detail: err.response.data.message, life: 5000});
            } else {
                toastService.add({severity: 'error', summary: 'Error', detail: 'An unknown error occurred.', life: 5000});
            }
        }

        const parsedFields = parseFormFieldValues(fields);

        if ('id' in parsedFields && parsedFields.id) {
            // Update
        } else {
            // Create
        }
    }

    function purgeItem(confirm: ReturnType<typeof useConfirm> = null): Promise<boolean> {
        return purgeBaseItem(LDAPDirectoryDefinition, item.value.id, confirm);
    }

    return {
        item,
        getDefinition: () => LDAPDirectoryDefinition,
        createOrUpdateItem,
        purgeItem
    };
}