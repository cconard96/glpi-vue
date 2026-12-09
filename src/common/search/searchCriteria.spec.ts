import { describe, expect, test } from 'vitest';
import components from '@tests/fixtures/components.json';
import { type Criterion, type CriterionLink, type FieldDefinition, fromRSQL, getFieldDefinitions, type OperatorKey, quoteValue, toRSQL } from './searchCriteria';

const FIELDS: FieldDefinition[] = [
    { key: 'name', label: 'name', group: null, kind: 'string' },
    { key: 'id', label: 'id', group: null, kind: 'number' },
    { key: 'is_recursive', label: 'is_recursive', group: null, kind: 'boolean' },
    { key: 'date', label: 'date', group: null, kind: 'datetime' },
    { key: 'birthday', label: 'birthday', group: null, kind: 'date' },
    { key: 'urgency', label: 'urgency', group: null, kind: 'enum', enum_options: [{ value: 1, label: 'Very low' }] },
    { key: 'location.id', label: 'id', group: 'location', kind: 'dropdown', dropdown_schema: 'Location' },
    { key: 'location.name', label: 'name', group: 'location', kind: 'string' },
];

let id = 0;
function rule(field: string | null, operator: OperatorKey | null, value: unknown = null, link: CriterionLink = 'AND'): Criterion {
    return { kind: 'rule', id: `r${++id}`, link, field, operator, value };
}
function group(children: Criterion[], link: CriterionLink = 'AND'): Criterion {
    return { kind: 'group', id: `g${++id}`, link, children };
}

describe('toRSQL', () => {
    test.each([
        ['contains', 'foo', "name=ilike='*foo*'"],
        ['notcontains', 'foo', "name=notilike='*foo*'"],
        ['startswith', 'foo', "name=ilike='foo*'"],
        ['endswith', 'foo', "name=ilike='*foo'"],
        ['equals', 'foo', "name=='foo'"],
        ['notequals', 'foo', "name!='foo'"],
        ['empty', null, 'name=empty='],
        ['notempty', null, 'name=notempty='],
    ] as const)('string operator %s', (operator, value, expected) => {
        expect(toRSQL([rule('name', operator, value)], FIELDS)).toBe(expected);
    });

    test.each([
        ['contains', "name=notilike='*foo*'"],
        ['notcontains', "name=ilike='*foo*'"],
        ['startswith', "name=notilike='foo*'"],
        ['endswith', "name=notilike='*foo'"],
        ['equals', "name!='foo'"],
        ['notequals', "name=='foo'"],
    ] as const)('negated string operator %s', (operator, expected) => {
        expect(toRSQL([rule('name', operator, 'foo', 'AND NOT')], FIELDS)).toBe(expected);
    });

    test.each([
        ['lessthan', "id=lt='5'", "id=ge='5'"],
        ['lessorequal', "id=le='5'", "id=gt='5'"],
        ['greaterthan', "id=gt='5'", "id=le='5'"],
        ['greaterorequal', "id=ge='5'", "id=lt='5'"],
        ['isnull', 'id=isnull=', 'id=notnull='],
        ['notnull', 'id=notnull=', 'id=isnull='],
    ] as const)('number operator %s and its negation', (operator, expected, negated) => {
        expect(toRSQL([rule('id', operator, '5')], FIELDS)).toBe(expected);
        expect(toRSQL([rule('id', operator, '5', 'AND NOT')], FIELDS)).toBe(negated);
    });

    test('boolean values', () => {
        expect(toRSQL([rule('is_recursive', 'equals', true)], FIELDS)).toBe("is_recursive=='1'");
        expect(toRSQL([rule('is_recursive', 'equals', false)], FIELDS)).toBe("is_recursive=='0'");
    });

    test('date values', () => {
        const date = new Date(2026, 0, 2, 3, 4, 5);
        expect(toRSQL([rule('date', 'greaterthan', date)], FIELDS)).toBe("date=gt='2026-01-02 03:04:05'");
        expect(toRSQL([rule('birthday', 'equals', date)], FIELDS)).toBe("birthday=='2026-01-02'");
    });

    test('lists', () => {
        expect(toRSQL([rule('urgency', 'in', [1, 2])], FIELDS)).toBe('urgency=in=(1,2)');
        expect(toRSQL([rule('location.id', 'notin', [3])], FIELDS)).toBe('location.id=out=(3)');
        expect(toRSQL([rule('location.id', 'in', [3], 'AND NOT')], FIELDS)).toBe('location.id=out=(3)');
        expect(toRSQL([rule('urgency', 'in', [])], FIELDS)).toBe('');
    });

    test('single value for dropdowns', () => {
        expect(toRSQL([rule('location.id', 'equals', 3)], FIELDS)).toBe("location.id=='3'");
    });

    test('quoting', () => {
        expect(quoteValue('a;b,c(d)')).toBe("'a;b,c(d)'");
        expect(quoteValue("it's")).toBe('"it\'s"');
        expect(quoteValue('a\\b')).toBe("'a\\\\b'");
        expect(toRSQL([rule('name', 'contains', "O'Brien")], FIELDS)).toBe('name=ilike="*O\'Brien*"');
        // Wildcards cannot be escaped so they are removed
        expect(toRSQL([rule('name', 'contains', 'a*b%c')], FIELDS)).toBe("name=ilike='*abc*'");
    });

    test('incomplete rules are ignored', () => {
        expect(toRSQL([rule(null, null), rule('name', 'contains', ''), rule('name', null, 'x'), rule('unknown', 'equals', 'x'), rule('id', 'contains', 'x')], FIELDS)).toBe('');
        expect(toRSQL([rule('name', 'contains', '*')], FIELDS)).toBe('');
        expect(toRSQL([rule(null, null), rule('name', 'equals', 'a', 'OR')], FIELDS)).toBe("name=='a'");
    });

    test('links', () => {
        expect(toRSQL([rule('name', 'equals', 'a'), rule('id', 'equals', '1'), rule('id', 'equals', '2', 'OR')], FIELDS)).toBe("name=='a';id=='1',id=='2'");
        expect(toRSQL([rule('name', 'equals', 'a'), rule('name', 'equals', 'b', 'OR NOT')], FIELDS)).toBe("name=='a',name!='b'");
    });

    test('groups are wrapped in parentheses', () => {
        const criteria = [rule('name', 'contains', 'foo'), group([rule('urgency', 'equals', 1), rule('urgency', 'equals', 2, 'OR')])];
        expect(toRSQL(criteria, FIELDS)).toBe("name=ilike='*foo*';(urgency=='1',urgency=='2')");
    });

    test('single child groups are not wrapped', () => {
        expect(toRSQL([rule('name', 'contains', 'foo'), group([rule('id', 'equals', '1')], 'OR')], FIELDS)).toBe("name=ilike='*foo*',id=='1'");
        expect(toRSQL([group([rule('id', 'equals', '1'), rule('id', 'equals', '2', 'OR')])], FIELDS)).toBe("id=='1',id=='2'");
    });

    test('empty groups are ignored', () => {
        expect(toRSQL([rule('id', 'equals', '1'), group([]), group([rule(null, null)], 'OR')], FIELDS)).toBe("id=='1'");
    });

    test('negated groups use De Morgan', () => {
        // a AND NOT (b OR c) = a AND (NOT b AND NOT c)
        const criteria = [rule('id', 'equals', '1'), group([rule('name', 'equals', 'b'), rule('name', 'equals', 'c', 'OR')], 'AND NOT')];
        expect(toRSQL(criteria, FIELDS)).toBe("id=='1';(name!='b';name!='c')");
        // NOT (b AND NOT c) = NOT b OR c
        expect(toRSQL([group([rule('name', 'equals', 'b'), rule('name', 'equals', 'c', 'AND NOT')], 'AND NOT')], FIELDS)).toBe("name!='b',name=='c'");
        // Nested: NOT (b AND (c OR d)) = NOT b OR (NOT c AND NOT d)
        const nested = [group([rule('name', 'equals', 'b'), group([rule('name', 'equals', 'c'), rule('name', 'equals', 'd', 'OR')])], 'AND NOT')];
        expect(toRSQL(nested, FIELDS)).toBe("name!='b',(name!='c';name!='d')");
    });

    test('values containing separators do not cause extra parentheses detection issues', () => {
        const criteria = [group([rule('name', 'equals', 'a;b')]), rule('id', 'equals', '1', 'OR')];
        expect(toRSQL(criteria, FIELDS)).toBe("name=='a;b',id=='1'");
    });
});

describe('getFieldDefinitions', () => {
    const fields = getFieldDefinitions((components as any).schemas.Ticket, 'Ticket');
    const byKey = new Map(fields.map((f) => [f.key, f]));

    test('classifies field kinds', () => {
        expect(byKey.get('name')?.kind).toBe('string');
        expect(byKey.get('id')?.kind).toBe('number');
        expect(byKey.get('date')?.kind).toBe('datetime');
        expect(byKey.get('urgency')?.kind).toBe('enum');
        expect(byKey.get('location.id')).toMatchObject({ kind: 'dropdown', dropdown_schema: 'Location', group: 'location' });
        expect(byKey.get('location.name')).toMatchObject({ kind: 'string', group: 'location' });
    });

    test('uses localized labels', () => {
        expect(byKey.get('name')?.label).toBe('Title');
        expect(byKey.get('urgency')?.label).toBe('Urgency');
        // The id of a dropdown represents the dropdown itself
        expect(byKey.get('location.id')).toMatchObject({ label: 'Location', group_label: 'Location' });
        expect(byKey.get('location.name')?.label).toBe('Location › Name');
        expect(byKey.get('status.id')?.label).toBe('Status');
    });

    test('uses localized enum values', () => {
        expect(byKey.get('urgency')?.enum_options).toContainEqual({ value: 4, label: 'High' });
    });

    test('parses enum labels', () => {
        expect(byKey.get('status.id')?.enum_options).toContainEqual({ value: 10, label: 'Approval' });
    });

    test('excludes some fields', () => {
        expect(byKey.has('content')).toBe(false);
        expect(byKey.has('is_deleted')).toBe(false);
        expect(fields.some((f) => f.key === 'team')).toBe(false);
    });

    test('flattens array items', () => {
        expect(byKey.get('team.name')?.kind).toBe('string');
    });

    test('excludes mapped properties', () => {
        const mapped = getFieldDefinitions({
            properties: {
                a: { type: 'string', 'x-mapped-from': 'b' },
                obj: { type: 'object', 'x-mapped-from': 'c', properties: { x: { type: 'string' } } },
                b: { type: 'string' },
            },
        } as any);
        expect(mapped.map((f) => f.key)).toEqual(['b']);
    });
});

describe('fromRSQL', () => {
    /** Remove the generated ids to compare criteria */
    const strip = (criteria: Criterion[] | null): unknown =>
        criteria?.map((c) => (c.kind === 'rule' ? { link: c.link, field: c.field, operator: c.operator, value: c.value } : { link: c.link, children: strip(c.children) })) ?? null;

    test('empty filter', () => {
        expect(fromRSQL('', FIELDS)).toEqual([]);
        expect(fromRSQL('  ', FIELDS)).toEqual([]);
    });

    test.each([
        [[rule('name', 'contains', 'foo')]],
        [[rule('name', 'notcontains', 'foo')]],
        [[rule('name', 'startswith', 'foo')]],
        [[rule('name', 'endswith', 'foo', 'AND NOT')]],
        [[rule('name', 'equals', "it's")]],
        [[rule('name', 'equals', 'a;b,c(d)\\e')]],
        [[rule('name', 'empty')]],
        [[rule('id', 'greaterorequal', '5'), rule('id', 'isnull', null, 'OR NOT')]],
        [[rule('is_recursive', 'equals', true), rule('is_recursive', 'equals', false, 'AND NOT')]],
        [[rule('date', 'greaterthan', new Date(2026, 0, 2, 3, 4, 5)), rule('birthday', 'equals', new Date(2026, 0, 2))]],
        [[rule('urgency', 'in', [1]), rule('location.id', 'notin', [3, 4], 'OR')]],
        [[rule('location.id', 'equals', 3)]],
        [[rule('name', 'contains', 'foo'), group([rule('urgency', 'equals', 1), rule('urgency', 'equals', 1, 'OR')])]],
        [[rule('id', 'equals', '1'), group([rule('name', 'equals', 'b'), rule('name', 'equals', 'c', 'OR')], 'AND NOT')]],
        [[group([rule('name', 'equals', 'b'), group([rule('name', 'equals', 'c'), rule('name', 'equals', 'd', 'OR')])], 'AND NOT')]],
        [[rule('name', 'equals', 'a'), rule('id', 'equals', '1'), rule('id', 'equals', '2', 'OR')]],
    ])('round trip %#', (criteria) => {
        const rsql = toRSQL(criteria, FIELDS);
        const parsed = fromRSQL(rsql, FIELDS);
        expect(parsed).not.toBeNull();
        expect(toRSQL(parsed!, FIELDS)).toBe(rsql);
    });

    test('restores values with their types', () => {
        const parsed = fromRSQL("is_recursive=='1';date=gt='2026-01-02 03:04:05';birthday=='2026-01-02';urgency=in=(1);location.id=='3'", FIELDS);
        expect(strip(parsed)).toEqual([
            { link: 'AND', field: 'is_recursive', operator: 'equals', value: true },
            { link: 'AND', field: 'date', operator: 'greaterthan', value: new Date(2026, 0, 2, 3, 4, 5) },
            { link: 'AND', field: 'birthday', operator: 'equals', value: new Date(2026, 0, 2) },
            { link: 'AND', field: 'urgency', operator: 'in', value: [1] },
            { link: 'AND', field: 'location.id', operator: 'equals', value: 3 },
        ]);
    });

    test('default ticket filter', () => {
        const fields = getFieldDefinitions((components as any).schemas.Ticket);
        expect(strip(fromRSQL('status.id=out=(5,6)', fields))).toEqual([{ link: 'AND', field: 'status.id', operator: 'notin', value: [5, 6] }]);
    });

    test('follows the SQL precedence', () => {
        expect(strip(fromRSQL("name=='a';name=='b',name=='c'", FIELDS))).toEqual([
            { link: 'AND', field: 'name', operator: 'equals', value: 'a' },
            { link: 'AND', field: 'name', operator: 'equals', value: 'b' },
            { link: 'OR', field: 'name', operator: 'equals', value: 'c' },
        ]);
        expect(strip(fromRSQL("name=='a';(name=='b',name=='c')", FIELDS))).toEqual([
            { link: 'AND', field: 'name', operator: 'equals', value: 'a' },
            {
                link: 'AND',
                children: [
                    { link: 'AND', field: 'name', operator: 'equals', value: 'b' },
                    { link: 'OR', field: 'name', operator: 'equals', value: 'c' },
                ],
            },
        ]);
        // Parentheses around a single comparison are dropped
        expect(strip(fromRSQL("(name=='a'),((name!='b'))", FIELDS))).toEqual([
            { link: 'AND', field: 'name', operator: 'equals', value: 'a' },
            { link: 'OR', field: 'name', operator: 'notequals', value: 'b' },
        ]);
    });

    test('uses NOT links for negated operators not available in the UI', () => {
        expect(strip(fromRSQL("name=notilike='foo*'", FIELDS))).toEqual([{ link: 'AND NOT', field: 'name', operator: 'startswith', value: 'foo' }]);
        expect(strip(fromRSQL("is_recursive!='1'", FIELDS))).toEqual([{ link: 'AND NOT', field: 'is_recursive', operator: 'equals', value: true }]);
    });

    test('accepts unquoted values', () => {
        expect(strip(fromRSQL('name==foo;id=ge=3', FIELDS))).toEqual([
            { link: 'AND', field: 'name', operator: 'equals', value: 'foo' },
            { link: 'AND', field: 'id', operator: 'greaterorequal', value: '3' },
        ]);
    });

    test.each([
        ["unknown=='a'"],
        ["name=like='*a*'"],
        ["name=ilike='a*b'"],
        ["name=ilike='*'"],
        ["(name=='a'"],
        ["name=='a')"],
        ["name=='a"],
        ['name=='],
        ["name=='a';"],
        ['id=empty='],
        ["urgency=='9'"],
        ["location.id=='abc'"],
        ["date=gt='not a date'"],
    ])('returns null for unsupported filter %s', (rsql) => {
        expect(fromRSQL(rsql, FIELDS)).toBeNull();
    });
});
