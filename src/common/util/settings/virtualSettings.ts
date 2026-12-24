import type { ComposerTranslation } from "vue-i18n";
import { VirtualSetting } from "@/modules/setup/settings/useSettings.ts";

/**
 * Search-only entries for configuration resources centralized in the Settings view.
 * These have no stored value; selecting one in the search navigates to its route.
 */
export function getVirtualSettings($t: ComposerTranslation): Array<VirtualSetting> {
    return [
        {
            category: 'authentication.ldap',
            name: 'ldap',
            label: $t('settings.virtual.ldap.label', 'LDAP'),
            description: $t('settings.virtual.ldap.description', 'LDAP directories used for authentication and user import'),
            keywords: $t('settings.virtual.ldap.keywords', 'active directory ad directory'),
            entries: [
                {
                    name: 'login_field',
                    label: $t('settings.virtual.ldap.login_field.label', 'Login field'),
                    keywords: $t('settings.virtual.ldap.login_field.keywords', 'uid samaccountname username'),
                },
            ],
        },
    ];
}
