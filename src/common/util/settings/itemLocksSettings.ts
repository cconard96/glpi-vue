import type { ComposerTranslation } from "vue-i18n";
import Checkbox from "@cjdevstudios/bumblevue/checkbox";
import { Setting } from "@/modules/setup/settings/useSettings.ts";
import FieldSelect from "@/common/forms/FieldSelect.vue";

export function getItemLocksSettings($t: ComposerTranslation): Array<Setting> {
    return [
        {
            context: 'core',
            scope: 'global',
            category: 'item_locks',
            name: 'lock_use_lock_item',
            label: $t('settings.core.lock_use_lock_item.label', 'Use locks'),
            keywords: $t('settings.core.lock_use_lock_item.keywords', ''),
            field: {
                component: Checkbox,
                props: { binary: true, trueValue: '1', falseValue: '0' },
            },
            glpiWebOnly: true,
        },
        {
            context: 'core',
            scope: 'global',
            category: 'item_locks',
            name: 'lock_lockprofile_id',
            label: $t('settings.core.lock_lockprofile_id.label', 'Profile to be used when viewing a locked item'),
            keywords: $t('settings.core.lock_lockprofile_id.keywords', ''),
            field: {
                component: FieldSelect,
                props: { type: 'Profile', showClear: false },
            },
            glpiWebOnly: true,
        },
    ];
}