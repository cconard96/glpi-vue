/**
 * Model and RSQL serializer for the search criteria builder.
 *
 * The criteria are a tree of rules and groups similar to the GLPI web UI search criteria, but they target HL API schema properties instead of search options.
 * They are converted to an RSQL filter with {@link toRSQL}.
 */
import type { OpenAPISchemaDefinition } from '@/types';
import { getFieldLabel, resolveFieldPresentation } from '@/common/search/fieldPresentation';

export type CriterionLink = 'AND' | 'OR' | 'AND NOT' | 'OR NOT';
export const LINKS: CriterionLink[] = ['AND', 'OR', 'AND NOT', 'OR NOT'];

export type FieldKind = 'string' | 'number' | 'date' | 'datetime' | 'boolean' | 'enum' | 'dropdown';

export type OperatorKey =
    | 'contains'
    | 'notcontains'
    | 'startswith'
    | 'endswith'
    | 'equals'
    | 'notequals'
    | 'lessthan'
    | 'lessorequal'
    | 'greaterthan'
    | 'greaterorequal'
    | 'in'
    | 'notin'
    | 'empty'
    | 'notempty'
    | 'isnull'
    | 'notnull';

export interface CriterionRule {
    kind: 'rule';
    id: string;
    link: CriterionLink;
    field: string | null;
    operator: OperatorKey | null;
    value: unknown;
}

export interface CriterionGroup {
    kind: 'group';
    id: string;
    link: CriterionLink;
    children: Criterion[];
}

export type Criterion = CriterionRule | CriterionGroup;

export interface EnumOption {
    value: number | string;
    label: string;
}

export interface FieldDefinition {
    /** Property path in dot notation (Ex: location.id) */
    key: string;
    /** Localized label of the field (includes the parent label for nested fields, Ex: "Location › Name") */
    label: string;
    /** Name of the group the field belongs to (the top-level property for nested properties, or null for top-level properties) */
    group: string | null;
    /** Localized label of the group */
    group_label?: string;
    kind: FieldKind;
    /** Options for enum fields */
    enum_options?: EnumOption[];
    /** Schema name used to fetch options for dropdown fields */
    dropdown_schema?: string;
}

interface OperatorDefinition {
    /** The RSQL operator */
    rsql: string;
    /** The UI operator used when the rule is negated */
    negation: OperatorKey;
    /** Operators which don't take any value */
    unary?: boolean;
    /** Operators which take a list of values */
    multiple?: boolean;
    /** Transform the (already stringified) value before it is quoted. Used for LIKE patterns. */
    pattern?: (value: string) => string;
}

/** Remove LIKE wildcards from a value as they cannot be escaped */
const stripWildcards = (value: string) => value.replace(/[*%]/g, '');

export const OPERATORS: Record<OperatorKey, OperatorDefinition> = {
    contains: { rsql: '=ilike=', negation: 'notcontains', pattern: (v) => `*${stripWildcards(v)}*` },
    notcontains: { rsql: '=notilike=', negation: 'contains', pattern: (v) => `*${stripWildcards(v)}*` },
    // The negation of these is handled by NEGATED_PATTERN_OPERATORS since they need to keep their pattern
    startswith: { rsql: '=ilike=', negation: 'startswith', pattern: (v) => `${stripWildcards(v)}*` },
    endswith: { rsql: '=ilike=', negation: 'endswith', pattern: (v) => `*${stripWildcards(v)}` },
    equals: { rsql: '==', negation: 'notequals' },
    notequals: { rsql: '!=', negation: 'equals' },
    lessthan: { rsql: '=lt=', negation: 'greaterorequal' },
    lessorequal: { rsql: '=le=', negation: 'greaterthan' },
    greaterthan: { rsql: '=gt=', negation: 'lessorequal' },
    greaterorequal: { rsql: '=ge=', negation: 'lessthan' },
    in: { rsql: '=in=', negation: 'notin', multiple: true },
    notin: { rsql: '=out=', negation: 'in', multiple: true },
    empty: { rsql: '=empty=', negation: 'notempty', unary: true },
    notempty: { rsql: '=notempty=', negation: 'empty', unary: true },
    isnull: { rsql: '=isnull=', negation: 'notnull', unary: true },
    notnull: { rsql: '=notnull=', negation: 'isnull', unary: true },
};

/** Negations of startswith/endswith need their own RSQL operator since they keep their pattern */
const NEGATED_PATTERN_OPERATORS: Partial<Record<OperatorKey, string>> = {
    startswith: '=notilike=',
    endswith: '=notilike=',
};

/** Operators available in the UI for each kind of field. The first one is the default. */
export const OPERATORS_BY_KIND: Record<FieldKind, OperatorKey[]> = {
    string: ['contains', 'notcontains', 'equals', 'notequals', 'startswith', 'endswith', 'empty', 'notempty'],
    number: ['equals', 'notequals', 'lessthan', 'lessorequal', 'greaterthan', 'greaterorequal', 'isnull', 'notnull'],
    date: ['equals', 'notequals', 'lessthan', 'lessorequal', 'greaterthan', 'greaterorequal', 'isnull', 'notnull'],
    datetime: ['lessthan', 'lessorequal', 'greaterthan', 'greaterorequal', 'isnull', 'notnull'],
    boolean: ['equals'],
    enum: ['equals', 'notequals', 'in', 'notin'],
    dropdown: ['equals', 'notequals', 'in', 'notin', 'isnull', 'notnull'],
};

export function isUnaryOperator(operator: OperatorKey | null): boolean {
    return operator !== null && OPERATORS[operator].unary === true;
}

export function isMultipleOperator(operator: OperatorKey | null): boolean {
    return operator !== null && OPERATORS[operator].multiple === true;
}

let id_counter = 0;
function newId(): string {
    return typeof crypto !== 'undefined' && 'randomUUID' in crypto ? crypto.randomUUID() : `criterion-${++id_counter}`;
}

export function createRule(link: CriterionLink = 'AND'): CriterionRule {
    return { kind: 'rule', id: newId(), link, field: null, operator: null, value: null };
}

export function createGroup(link: CriterionLink = 'AND'): CriterionGroup {
    return { kind: 'group', id: newId(), link, children: [createRule()] };
}

function getFieldKind(prop: OpenAPISchemaDefinition & { enum?: unknown[] }): FieldKind | null {
    if (Array.isArray(prop.enum) && prop.enum.length > 0) {
        return 'enum';
    }
    switch (prop.type) {
        case 'string':
            if (prop.format === 'date') {
                return 'date';
            }
            if (prop.format === 'date-time') {
                return 'datetime';
            }
            if (prop.format === 'binary' || prop.format === 'byte' || prop.format === 'password') {
                return null;
            }
            return 'string';
        case 'integer':
        case 'number':
            return 'number';
        case 'boolean':
            return 'boolean';
        default:
            return null;
    }
}

/** Properties which are never offered as search fields */
const EXCLUDED_FIELDS = ['content', 'is_deleted'];

/**
 * Get the fields which can be used in criteria from a component schema.
 * The labels and enum values are localized using the field presentation of the schema properties (see fieldPresentation.ts).
 * Nested object properties (and array item properties) are flattened in dot notation.
 * Mapped properties are excluded since they cannot be used in RSQL filters.
 */
export function getFieldDefinitions(schema: Partial<OpenAPISchemaDefinition>, schemaName: string = ''): FieldDefinition[] {
    const fields: FieldDefinition[] = [];
    const walk = (properties: Record<string, OpenAPISchemaDefinition>, prefix: string, parent: OpenAPISchemaDefinition | null, group: string | null) => {
        for (let [name, prop] of Object.entries(properties)) {
            if (!prop || prop['x-mapped-from'] !== undefined) {
                continue;
            }
            if (prop.type === 'array') {
                prop = prop.items;
                if (!prop) {
                    continue;
                }
            }
            const key = `${prefix}${name}`;
            if (EXCLUDED_FIELDS.includes(key)) {
                continue;
            }
            if (prop.type === 'object') {
                if (prop.properties && prop['x-mapped-from'] === undefined) {
                    walk(prop.properties, `${key}.`, prop, group ?? name);
                }
                continue;
            }
            let kind = getFieldKind(prop);
            if (kind === null) {
                continue;
            }
            const presentation = resolveFieldPresentation(schemaName, key, prop, parent);
            if (presentation.hidden) {
                continue;
            }
            const field: FieldDefinition = { key, label: presentation.label, group, kind };
            if (group !== null) {
                field.group_label = getFieldLabel(schemaName || null, group);
            }
            const parent_schema = parent?.['x-full-schema'] as string | undefined;
            if (kind === 'enum') {
                field.enum_options = (presentation.enumOptions ?? []).map(({ value, label }) => ({ value, label }));
            } else if (name === 'id' && parent_schema) {
                field.kind = kind = 'dropdown';
                field.dropdown_schema = parent_schema;
            }
            fields.push(field);
        }
    };
    walk(schema.properties ?? {}, '', null, null);
    return fields;
}

const pad = (n: number) => String(n).padStart(2, '0');

function formatDate(value: Date): string {
    return `${value.getFullYear()}-${pad(value.getMonth() + 1)}-${pad(value.getDate())}`;
}

function formatDateTime(value: Date): string {
    return `${formatDate(value)} ${pad(value.getHours())}:${pad(value.getMinutes())}:${pad(value.getSeconds())}`;
}

/**
 * Quote a single RSQL value.
 *
 * The HL API lexer only removes the escape character before `;`, `,`, `(`, `)` and `\`, so escaping a quote with a backslash would keep the backslash in the value.
 * Instead, the value is wrapped in whichever quote character it doesn't contain.
 */
export function quoteValue(value: string): string {
    const escaped = value.replace(/\\/g, '\\\\');
    if (!value.includes("'")) {
        return `'${escaped}'`;
    }
    if (!value.includes('"')) {
        return `"${escaped}"`;
    }
    // Contains both quote types. The quotes will keep the backslash but this is the best that can be done.
    return `'${escaped.replace(/'/g, "\\'")}'`;
}

function stringifyValue(value: unknown, kind: FieldKind): string | null {
    if (value === null || value === undefined) {
        return null;
    }
    if (value instanceof Date) {
        if (isNaN(value.getTime())) {
            return null;
        }
        return kind === 'date' ? formatDate(value) : formatDateTime(value);
    }
    if (typeof value === 'boolean') {
        return value ? '1' : '0';
    }
    if (typeof value === 'object' && 'id' in (value as object)) {
        return stringifyValue((value as { id: unknown }).id, kind);
    }
    const str = String(value);
    return str === '' ? null : str;
}

/** Whether a rule is complete enough to be converted to RSQL */
export function isRuleComplete(rule: CriterionRule, fields: Map<string, FieldDefinition>): boolean {
    return ruleToRSQL(rule, fields, false) !== null;
}

function ruleToRSQL(rule: CriterionRule, fields: Map<string, FieldDefinition>, negate: boolean): string | null {
    const field = rule.field !== null ? fields.get(rule.field) : undefined;
    if (!field || rule.operator === null || !OPERATORS_BY_KIND[field.kind].includes(rule.operator)) {
        return null;
    }
    const operator = OPERATORS[rule.operator];
    let rsql_operator = operator.rsql;
    if (negate) {
        rsql_operator = NEGATED_PATTERN_OPERATORS[rule.operator] ?? OPERATORS[operator.negation].rsql;
    }
    if (operator.unary) {
        return `${field.key}${rsql_operator}`;
    }
    if (operator.multiple) {
        const values = (Array.isArray(rule.value) ? rule.value : [rule.value]).map((v) => stringifyValue(v, field.kind)).filter((v): v is string => v !== null);
        if (values.length === 0) {
            return null;
        }
        // Lists are parsed with str_getcsv on the server, so only numeric values are left unquoted. Other values are double-quoted.
        const list = values.map((v) => (/^-?\d+(\.\d+)?$/.test(v) ? v : `"${v.replace(/"/g, '""').replace(/[()\\]/g, '\\$&')}"`));
        return `${field.key}${rsql_operator}(${list.join(',')})`;
    }
    let value = stringifyValue(Array.isArray(rule.value) ? rule.value[0] : rule.value, field.kind);
    if (value === null) {
        return null;
    }
    if (operator.pattern) {
        value = operator.pattern(value);
        if (value.replace(/\*/g, '') === '') {
            return null;
        }
    }
    return `${field.key}${rsql_operator}${quoteValue(value)}`;
}

function isNegated(link: CriterionLink): boolean {
    return link === 'AND NOT' || link === 'OR NOT';
}

/**
 * Convert a list of criteria to an RSQL filter.
 *
 * RSQL has no NOT operator, so negated criteria ("AND NOT"/"OR NOT") are converted using De Morgan's laws: each operator is replaced by its inverse and the links of the negated group are swapped.
 * Incomplete rules and empty groups are ignored. The link of the first effective criterion of a group is ignored except for its negation.
 * Note that "x != 1" and "NOT (x == 1)" don't behave the same for NULL values in SQL.
 */
export function toRSQL(criteria: Criterion[], fields: FieldDefinition[] | Map<string, FieldDefinition>, negate = false): string {
    const field_map = fields instanceof Map ? fields : new Map(fields.map((f) => [f.key, f]));
    const parts: Array<{ or: boolean; rsql: string }> = [];
    for (const criterion of criteria) {
        const negate_child = negate !== isNegated(criterion.link);
        let rsql: string | null;
        if (criterion.kind === 'rule') {
            rsql = ruleToRSQL(criterion, field_map, negate_child);
        } else {
            rsql = toRSQL(criterion.children, field_map, negate_child) || null;
        }
        if (rsql === null) {
            continue;
        }
        let is_or = criterion.link.startsWith('OR');
        if (negate) {
            // NOT (a AND b) = NOT a OR NOT b
            is_or = !is_or;
        }
        parts.push({ or: is_or, rsql });
    }
    if (parts.length === 0) {
        return '';
    }
    if (parts.length === 1) {
        return parts[0].rsql;
    }
    // AND has precedence over OR on the server (the filter is converted to SQL as-is), so wrap every child group in parentheses to keep the meaning.
    const wrapped = parts.map((p) => ({ ...p, rsql: needsParentheses(p.rsql) ? `(${p.rsql})` : p.rsql }));
    return wrapped.map((p, i) => (i === 0 ? p.rsql : `${p.or ? ',' : ';'}${p.rsql}`)).join('');
}

/** Whether an RSQL expression contains a top-level AND or OR (outside of quotes and parentheses) */
function needsParentheses(rsql: string): boolean {
    let depth = 0;
    let quote: string | null = null;
    for (let i = 0; i < rsql.length; i++) {
        const char = rsql[i];
        if (char === '\\') {
            i++;
            continue;
        }
        if (quote !== null) {
            if (char === quote) {
                quote = null;
            }
            continue;
        }
        if (char === "'" || char === '"') {
            quote = char;
        } else if (char === '(') {
            depth++;
        } else if (char === ')') {
            depth--;
        } else if (depth === 0 && (char === ';' || char === ',')) {
            return true;
        }
    }
    return false;
}

/* ---------------------------------------------------------------------------------------------------------------------
 * RSQL parsing (RSQL -> criteria)
 * ------------------------------------------------------------------------------------------------------------------- */

/** Characters which lose their escape character in the HL API lexer. Other escaped characters keep the backslash. */
const ESCAPABLE_CHARS = [';', ',', '(', ')', '\\'];
const UNARY_RSQL_OPERATORS = ['=isnull=', '=notnull=', '=empty=', '=notempty='];

type ComparisonToken = { type: 'cmp'; property: string; operator: string; value: string | null };
type Token = { type: '(' | ')' | ';' | ',' } | ComparisonToken;
type ParsedNode = ComparisonToken | { type: 'and' | 'or'; children: ParsedNode[] } | { type: 'paren'; child: ParsedNode };

class RSQLParseError extends Error {}

/**
 * Split an RSQL filter into tokens, following the same rules as the HL API lexer.
 * Values are returned with the escape characters handled but still quoted (or in parentheses for lists).
 */
function tokenizeRSQL(input: string): Token[] {
    const tokens: Token[] = [];
    let i = 0;
    /** Read a char at the current position, handling the escape character. Returns the text to add and whether the char was escaped. */
    const readChar = (): [string, boolean] => {
        const char = input[i];
        if (char === '\\' && i + 1 < input.length) {
            const next = input[i + 1];
            i += 2;
            return [ESCAPABLE_CHARS.includes(next) ? next : `\\${next}`, true];
        }
        i++;
        return [char, false];
    };
    while (i < input.length) {
        const char = input[i];
        if (char === '(' || char === ')' || char === ';' || char === ',') {
            tokens.push({ type: char });
            i++;
            continue;
        }
        if (/\s/.test(char)) {
            i++;
            continue;
        }
        const match = /^([a-zA-Z0-9_.]+)(==|!=|=[a-z]+=)/.exec(input.slice(i));
        if (!match) {
            throw new RSQLParseError(`Invalid filter at position ${i}`);
        }
        i += match[0].length;
        const [, property, operator] = match;
        if (UNARY_RSQL_OPERATORS.includes(operator)) {
            tokens.push({ type: 'cmp', property, operator, value: null });
            continue;
        }
        let value = '';
        const start = input[i];
        if (start === "'" || start === '"' || start === '(') {
            // The value continues until the matching (unescaped) closing char
            const end = start === '(' ? ')' : start;
            value = start;
            i++;
            let closed = false;
            while (i < input.length) {
                const [text, escaped] = readChar();
                value += text;
                if (!escaped && text === end) {
                    closed = true;
                    break;
                }
            }
            if (!closed) {
                throw new RSQLParseError(`Unterminated value for ${property}`);
            }
        } else {
            // The value continues until an unescaped separator or closing parenthesis
            while (i < input.length && ![';', ',', ')'].includes(input[i])) {
                value += readChar()[0];
            }
        }
        if (value === '') {
            throw new RSQLParseError(`Missing value for ${property}`);
        }
        tokens.push({ type: 'cmp', property, operator, value });
    }
    return tokens;
}

/** Parse the tokens with the same precedence as SQL (AND binds tighter than OR) since the server converts the filter to SQL as-is */
function parseTokens(tokens: Token[]): ParsedNode {
    let pos = 0;
    const parseOr = (): ParsedNode => {
        const children = [parseAnd()];
        while (tokens[pos]?.type === ',') {
            pos++;
            children.push(parseAnd());
        }
        return children.length === 1 ? children[0] : { type: 'or', children };
    };
    const parseAnd = (): ParsedNode => {
        const children = [parsePrimary()];
        while (tokens[pos]?.type === ';') {
            pos++;
            children.push(parsePrimary());
        }
        return children.length === 1 ? children[0] : { type: 'and', children };
    };
    const parsePrimary = (): ParsedNode => {
        const token = tokens[pos++];
        if (token?.type === '(') {
            const child = parseOr();
            if (tokens[pos++]?.type !== ')') {
                throw new RSQLParseError('Unbalanced parentheses');
            }
            return { type: 'paren', child };
        }
        if (token?.type === 'cmp') {
            return token;
        }
        throw new RSQLParseError('Unexpected token');
    };
    const node = parseOr();
    if (pos !== tokens.length) {
        throw new RSQLParseError('Unexpected token');
    }
    return node;
}

function unquote(value: string): string {
    return /^'.*'$/s.test(value) || /^".*"$/s.test(value) ? value.slice(1, -1) : value;
}

/** Split an RSQL list like `(1,"a,b",'c')`. This mirrors the server which uses str_getcsv and stripslashes. */
function splitList(value: string): string[] {
    if (!/^\(.*\)$/s.test(value)) {
        throw new RSQLParseError('Invalid list');
    }
    const content = value.slice(1, -1);
    const items: string[] = [];
    let current = '';
    let in_quotes = false;
    for (let i = 0; i < content.length; i++) {
        const char = content[i];
        if (char === '"') {
            if (in_quotes && content[i + 1] === '"') {
                current += '"';
                i++;
            } else {
                in_quotes = !in_quotes;
            }
        } else if (char === ',' && !in_quotes) {
            items.push(current);
            current = '';
        } else {
            current += char;
        }
    }
    items.push(current);
    return items.map((item) => unquote(item.replace(/\\(.?)/g, '$1').trim()));
}

const RSQL_TO_OPERATOR: Record<string, OperatorKey> = {
    '==': 'equals',
    '!=': 'notequals',
    '=lt=': 'lessthan',
    '=le=': 'lessorequal',
    '=gt=': 'greaterthan',
    '=ge=': 'greaterorequal',
    '=in=': 'in',
    '=out=': 'notin',
    '=empty=': 'empty',
    '=notempty=': 'notempty',
    '=isnull=': 'isnull',
    '=notnull=': 'notnull',
};

/** Get the UI operator, value and negation for a LIKE pattern */
function parsePattern(operator: string, pattern: string): { operator: OperatorKey; value: string; negate: boolean } {
    const negate = operator === '=notilike=';
    let match: RegExpMatchArray | null;
    if ((match = pattern.match(/^\*([^*%]+)\*$/))) {
        return { operator: negate ? 'notcontains' : 'contains', value: match[1], negate: false };
    }
    if ((match = pattern.match(/^([^*%]+)\*$/))) {
        return { operator: 'startswith', value: match[1], negate };
    }
    if ((match = pattern.match(/^\*([^*%]+)$/))) {
        return { operator: 'endswith', value: match[1], negate };
    }
    throw new RSQLParseError(`Unsupported pattern ${pattern}`);
}

function parseValue(value: string, field: FieldDefinition): unknown {
    switch (field.kind) {
        case 'boolean': {
            const lower = value.toLowerCase();
            if (lower === '1' || lower === 'true') {
                return true;
            }
            if (lower === '0' || lower === 'false') {
                return false;
            }
            break;
        }
        case 'enum': {
            const option = field.enum_options?.find((o) => String(o.value) === value);
            if (option) {
                return option.value;
            }
            break;
        }
        case 'dropdown': {
            if (/^\d+$/.test(value)) {
                return Number(value);
            }
            break;
        }
        case 'date':
        case 'datetime': {
            const match = value.match(/^(\d{4})-(\d{2})-(\d{2})(?:[ T](\d{2}):(\d{2})(?::(\d{2}))?)?$/);
            const date = match ? new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]), Number(match[4] ?? 0), Number(match[5] ?? 0), Number(match[6] ?? 0)) : new Date(value);
            if (!isNaN(date.getTime())) {
                return date;
            }
            break;
        }
        default:
            return value;
    }
    throw new RSQLParseError(`Invalid value ${value} for ${field.key}`);
}

function comparisonToRule(token: ComparisonToken, link: 'AND' | 'OR', fields: Map<string, FieldDefinition>): CriterionRule {
    const field = fields.get(token.property);
    if (!field) {
        throw new RSQLParseError(`Unknown field ${token.property}`);
    }
    let operator: OperatorKey;
    let raw_value = token.value === null ? null : unquote(token.value);
    let negate = false;
    if (token.operator === '=ilike=' || token.operator === '=notilike=') {
        const pattern = parsePattern(token.operator, raw_value ?? '');
        ({ operator, negate } = pattern);
        raw_value = pattern.value;
    } else if (token.operator in RSQL_TO_OPERATOR) {
        operator = RSQL_TO_OPERATOR[token.operator];
    } else {
        throw new RSQLParseError(`Unsupported operator ${token.operator}`);
    }

    const allowed = OPERATORS_BY_KIND[field.kind];
    if (!allowed.includes(operator)) {
        // Use the opposite operator with a NOT link instead (Ex: "!=" on a boolean field)
        const negation = OPERATORS[operator].negation;
        if (negation === operator || !allowed.includes(negation)) {
            throw new RSQLParseError(`Operator ${token.operator} is not supported for ${field.key}`);
        }
        operator = negation;
        negate = !negate;
    }

    let value: unknown = null;
    if (OPERATORS[operator].multiple) {
        // The list is still in the raw value since lists are not quoted
        value = splitList(token.value ?? '').map((v) => parseValue(v, field));
    } else if (!OPERATORS[operator].unary) {
        value = parseValue(raw_value ?? '', field);
    }
    return { kind: 'rule', id: newId(), link: negate ? `${link} NOT` : link, field: field.key, operator, value };
}

/** Convert a parsed node to a sequence of criteria. A flat sequence already follows the SQL precedence, so only parentheses need groups. */
function nodeToCriteria(node: ParsedNode, fields: Map<string, FieldDefinition>): Criterion[] {
    const criteria: Criterion[] = [];
    const or_terms = node.type === 'or' ? node.children : [node];
    or_terms.forEach((term, term_index) => {
        const and_items = term.type === 'and' ? term.children : [term];
        and_items.forEach((item, item_index) => {
            const link = item_index === 0 && term_index > 0 ? 'OR' : 'AND';
            if (item.type === 'cmp') {
                criteria.push(comparisonToRule(item, link, fields));
            } else if (item.type === 'paren') {
                const children = nodeToCriteria(item.child, fields);
                if (children.length === 1) {
                    // Keep the negation of the single child
                    criteria.push({ ...children[0], link: isNegated(children[0].link) ? `${link} NOT` : link });
                } else {
                    criteria.push({ kind: 'group', id: newId(), link, children });
                }
            } else {
                // Not possible as nested AND/OR are always in parentheses
                throw new RSQLParseError('Unexpected expression');
            }
        });
    });
    return criteria;
}

/**
 * Convert an RSQL filter to criteria for the criteria builder.
 * Returns null if the filter is invalid or cannot be represented by the criteria builder (unknown fields, unsupported operators or LIKE patterns, etc.).
 * Negated operators which are not available in the UI are converted to a "NOT" link with the opposite operator.
 */
export function fromRSQL(rsql: string, fields: FieldDefinition[] | Map<string, FieldDefinition>): Criterion[] | null {
    const field_map = fields instanceof Map ? fields : new Map(fields.map((f) => [f.key, f]));
    if (rsql.trim() === '') {
        return [];
    }
    try {
        return nodeToCriteria(parseTokens(tokenizeRSQL(rsql)), field_map);
    } catch (e) {
        if (e instanceof RSQLParseError) {
            return null;
        }
        throw e;
    }
}
