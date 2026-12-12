/**
 * Presentation overrides for schema properties. See {@link resolveFieldPresentation} for how they are used.
 *
 * Only add what cannot be inferred from the schema. Labels may also be added or overridden in the locale files without an entry here:
 * `fields.<Schema>.<path>._label` for a schema, `fields._common.<path>._label` for all schemas, and `_search`/`_form` instead of `_label` for a specific context.
 */
import type { FieldPresentation } from '@/common/search/fieldPresentation';
import { getUrgencyImpactPriorityOptions, ITIL_STATUS_ICONS } from '@/common/itilEnums';

/** Presentation of properties shared by all schemas, keyed by property path */
export const COMMON_FIELD_PRESENTATIONS: Record<string, FieldPresentation> = {
    id: { label: (t) => t('fields._common.id._label', 'ID') },
    name: { label: (t) => t('fields._common.name._label', 'Name') },
    completename: { label: (t) => t('fields._common.completename._label', 'Complete name') },
    comment: { label: (t) => t('fields._common.comment._label', 'Comments') },
    content: { label: (t) => t('fields._common.content._label', 'Description') },
    entity: { label: (t) => t('fields._common.entity._label', 'Entity') },
    is_recursive: { label: (t) => t('fields._common.is_recursive._label', 'Child entities') },
    location: { label: (t) => t('fields._common.location._label', 'Location') },
    category: { label: (t) => t('fields._common.category._label', 'Category') },
    type: { label: (t) => t('fields._common.type._label', 'Type') },
    status: { label: (t) => t('fields._common.status._label', 'Status') },
    manufacturer: { label: (t) => t('fields._common.manufacturer._label', 'Manufacturer') },
    model: { label: (t) => t('fields._common.model._label', 'Model') },
    serial: { label: (t) => t('fields._common.serial._label', 'Serial number') },
    otherserial: { label: (t) => t('fields._common.otherserial._label', 'Inventory number') },
    user: { label: (t) => t('fields._common.user._label', 'User') },
    group: { label: (t) => t('fields._common.group._label', 'Group') },
    user_tech: { label: (t) => t('fields._common.user_tech._label', 'Technician in charge') },
    group_tech: { label: (t) => t('fields._common.group_tech._label', 'Group in charge') },
    date: { label: (t) => t('fields._common.date._label', 'Date') },
    date_creation: { label: (t) => t('fields._common.date_creation._label', 'Creation date') },
    date_mod: { label: (t) => t('fields._common.date_mod._label', 'Last update') },
    urgency: {
        label: (t) => t('assistance.fields.urgency', 'Urgency'),
        renderer: 'tag',
        enumOptions: (t) => getUrgencyImpactPriorityOptions(false, t),
    },
    impact: {
        label: (t) => t('assistance.fields.impact', 'Impact'),
        renderer: 'tag',
        enumOptions: (t) => getUrgencyImpactPriorityOptions(false, t),
    },
    priority: {
        label: (t) => t('assistance.fields.priority', 'Priority'),
        renderer: 'tag',
        enumOptions: (t) => getUrgencyImpactPriorityOptions(true, t),
    },
};

/** Presentation shared by Ticket, Change and Problem */
const ITIL_FIELD_PRESENTATIONS: Record<string, FieldPresentation> = {
    // The ITIL status labels come from the schema since they differ between itemtypes
    status: { renderer: 'assistanceStatus', enumStyles: ITIL_STATUS_ICONS },
    date: { label: (t) => t('fields._itil.date._label', 'Opening date') },
    user_recipient: { label: (t) => t('fields._itil.user_recipient._label', 'Writer') },
    user_editor: { label: (t) => t('fields._itil.user_editor._label', 'Last edit by') },
    begin_waiting_date: { label: (t) => t('assistance.fields.begin_waiting_date', 'Begin waiting date') },
    resolution_date: { label: (t) => t('assistance.fields.resolution_date', 'Resolution date') },
    date_solve: { label: (t) => t('assistance.fields.date_solve', 'Solve date') },
    date_close: { label: (t) => t('assistance.fields.date_close', 'Close date') },
    actiontime: { label: (t) => t('assistance.fields.actiontime', 'Action time') },
    sla_tto: { label: (t) => t('assistance.fields.sla_tto', 'SLA Time to Own') },
    sla_ttr: { label: (t) => t('assistance.fields.sla_ttr', 'SLA Time to Resolve') },
    ola_tto: { label: (t) => t('assistance.fields.ola_tto', 'OLA Time to Own') },
    ola_ttr: { label: (t) => t('assistance.fields.ola_ttr', 'OLA Time to Resolve') },
    sla_level_ttr: { label: (t) => t('assistance.fields.sla_level_ttr', 'SLA Level Time to Resolve') },
    ola_level_ttr: { label: (t) => t('assistance.fields.ola_level_ttr', 'OLA Level Time to Resolve') },
    sla_waiting_duration: { label: (t) => t('assistance.fields.sla_waiting_duration', 'SLA Waiting Duration') },
    ola_waiting_duration: { label: (t) => t('assistance.fields.ola_waiting_duration', 'OLA Waiting Duration') },
    ola_ttr_begin_date: { label: (t) => t('assistance.fields.ola_ttr_begin_date', 'OLA TTR Begin Date') },
    ola_tto_begin_date: { label: (t) => t('assistance.fields.ola_tto_begin_date', 'OLA TTO Begin Date') },
};

/** Presentation of properties of specific schemas, keyed by schema name then property path */
export const SCHEMA_FIELD_PRESENTATIONS: Record<string, Record<string, FieldPresentation>> = {
    Ticket: {
        ...ITIL_FIELD_PRESENTATIONS,
        name: { label: (t) => t('fields.Ticket.name._label', 'Title') },
    },
    Change: {
        ...ITIL_FIELD_PRESENTATIONS,
        name: { label: (t) => t('fields.Change.name._label', 'Title') },
    },
    Problem: {
        ...ITIL_FIELD_PRESENTATIONS,
        name: { label: (t) => t('fields.Problem.name._label', 'Title') },
    },
};
