import type { ComputedRef, InjectionKey } from 'vue';
import type { CriterionLink, FieldDefinition, FieldKind, OperatorKey } from '@/common/search/searchCriteria';

export interface SearchCriteriaContext {
    fields: ComputedRef<FieldDefinition[]>;
    fieldMap: ComputedRef<Map<string, FieldDefinition>>;
    /** Label for the group of top-level fields */
    mainGroupLabel: ComputedRef<string>;
    /** Apply the criteria */
    search: () => void;
}

export const SEARCH_CRITERIA_CONTEXT: InjectionKey<SearchCriteriaContext> = Symbol('search-criteria');

/** Get the translated labels used by the criteria builder */
export function getCriteriaLabels($t: (key: string, fallback: string) => string) {
    const links: Record<CriterionLink, string> = {
        AND: $t('search.criteria.link.and', 'AND'),
        OR: $t('search.criteria.link.or', 'OR'),
        'AND NOT': $t('search.criteria.link.and_not', 'AND NOT'),
        'OR NOT': $t('search.criteria.link.or_not', 'OR NOT'),
    };
    const operators: Record<OperatorKey, string> = {
        contains: $t('search.criteria.operator.contains', 'contains'),
        notcontains: $t('search.criteria.operator.notcontains', 'not contains'),
        startswith: $t('search.criteria.operator.startswith', 'starts with'),
        endswith: $t('search.criteria.operator.endswith', 'ends with'),
        equals: $t('search.criteria.operator.equals', 'is'),
        notequals: $t('search.criteria.operator.notequals', 'is not'),
        lessthan: $t('search.criteria.operator.lessthan', 'less than'),
        lessorequal: $t('search.criteria.operator.lessorequal', 'less than or equal to'),
        greaterthan: $t('search.criteria.operator.greaterthan', 'greater than'),
        greaterorequal: $t('search.criteria.operator.greaterorequal', 'greater than or equal to'),
        in: $t('search.criteria.operator.in', 'is one of'),
        notin: $t('search.criteria.operator.notin', 'is not one of'),
        empty: $t('search.criteria.operator.empty', 'is empty'),
        notempty: $t('search.criteria.operator.notempty', 'is not empty'),
        isnull: $t('search.criteria.operator.isnull', 'is empty'),
        notnull: $t('search.criteria.operator.notnull', 'is not empty'),
    };
    /** Date fields use before/after wording instead of less/greater than */
    const date_operators: Partial<Record<OperatorKey, string>> = {
        lessthan: $t('search.criteria.operator.before', 'before'),
        lessorequal: $t('search.criteria.operator.on_or_before', 'on or before'),
        greaterthan: $t('search.criteria.operator.after', 'after'),
        greaterorequal: $t('search.criteria.operator.on_or_after', 'on or after'),
    };
    const getOperatorLabel = (operator: OperatorKey, kind: FieldKind) => ((kind === 'date' || kind === 'datetime') && date_operators[operator]) || operators[operator];
    return { links, getOperatorLabel };
}
