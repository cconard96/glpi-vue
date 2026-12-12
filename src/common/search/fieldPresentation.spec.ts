import { afterEach, describe, expect, test } from 'vitest';
import components from '@tests/fixtures/components.json';
import { i18n } from '@/common/util/i18n';
import { getEnumOptionsFromSchema, getFieldLabel, getPropertyByPath, humanizePropertyName, type I18nAdapter, type PresentationRegistry, resolveFieldPresentation } from './fieldPresentation';

const schemas = (components as any).schemas;

/** An adapter using a fixed set of translations */
function adapter(messages: Record<string, string> = {}): I18nAdapter {
    return {
        t: (key, fallback) => messages[key] ?? fallback,
        te: (key) => key in messages,
    };
}

const registry: PresentationRegistry = {
    common: {
        name: { label: () => 'Name' },
        urgency: { label: { default: () => 'Urgency', search: () => 'Urg.' }, renderer: 'tag' },
    },
    schemas: {
        Ticket: {
            name: { label: () => 'Title' },
            urgency: { label: { form: () => 'Urgency of the request' } },
        },
    },
};

describe('getFieldLabel', () => {
    test('schema labels override common labels', () => {
        expect(getFieldLabel('Ticket', 'name', 'search', adapter(), registry)).toBe('Title');
        expect(getFieldLabel('Computer', 'name', 'search', adapter(), registry)).toBe('Name');
    });

    test('context labels', () => {
        // The schema only defines a form label, so the common search label is used for the search
        expect(getFieldLabel('Ticket', 'urgency', 'search', adapter(), registry)).toBe('Urg.');
        expect(getFieldLabel('Ticket', 'urgency', 'form', adapter(), registry)).toBe('Urgency of the request');
        // No form label for other schemas, so the default label is used
        expect(getFieldLabel('Change', 'urgency', 'form', adapter(), registry)).toBe('Urgency');
    });

    test('translations without a registry entry', () => {
        const messages = {
            'fields.Ticket.foo._label': 'Foo (ticket)',
            'fields._common.foo._label': 'Foo',
            'fields._common.bar._search': 'Bar (search)',
            'fields._common.bar._label': 'Bar',
        };
        expect(getFieldLabel('Ticket', 'foo', 'search', adapter(messages), registry)).toBe('Foo (ticket)');
        expect(getFieldLabel('Computer', 'foo', 'search', adapter(messages), registry)).toBe('Foo');
        expect(getFieldLabel('Computer', 'bar', 'search', adapter(messages), registry)).toBe('Bar (search)');
        expect(getFieldLabel('Computer', 'bar', 'form', adapter(messages), registry)).toBe('Bar');
    });

    test('a context translation is preferred over a default label of the same level', () => {
        const messages = { 'fields.Ticket.name._search': 'Ticket title' };
        expect(getFieldLabel('Ticket', 'name', 'search', adapter(messages), registry)).toBe('Ticket title');
        expect(getFieldLabel('Ticket', 'name', 'form', adapter(messages), registry)).toBe('Title');
    });

    test('nested paths', () => {
        expect(getFieldLabel('Ticket', 'location.name', 'search', adapter(), registry)).toBe('Location › Name');
        const messages = { 'fields.Ticket.location.name._label': 'Location name' };
        expect(getFieldLabel('Ticket', 'location.name', 'search', adapter(messages), registry)).toBe('Location name');
    });

    test('humanized fallback', () => {
        expect(getFieldLabel('Ticket', 'date_creation', 'search', adapter(), registry)).toBe('Date creation');
        expect(humanizePropertyName('id')).toBe('ID');
    });

    test('uses the application translations by default', () => {
        expect(getFieldLabel('Ticket', 'name')).toBe('Title');
        expect(getFieldLabel('Computer', 'name')).toBe('Name');
        expect(getFieldLabel('Ticket', 'urgency')).toBe('Urgency');
    });

    describe('with a translation added at runtime', () => {
        afterEach(() => {
            i18n.global.mergeLocaleMessage(i18n.global.locale.value, { fields: { Ticket: { some_field: { _label: '' } } } });
        });
        test('picks it up', () => {
            i18n.global.mergeLocaleMessage(i18n.global.locale.value, { fields: { Ticket: { some_field: { _label: 'Some translated field' } } } });
            expect(getFieldLabel('Ticket', 'some_field')).toBe('Some translated field');
        });
    });
});

describe('resolveFieldPresentation', () => {
    const resolve = (schema: string, path: string) => {
        const found = getPropertyByPath(schemas[schema], path)!;
        return resolveFieldPresentation(schema, path, found.prop, found.parent);
    };

    test('urgency is a tag with colored localized values', () => {
        const urgency = resolve('Ticket', 'urgency');
        expect(urgency).toMatchObject({ label: 'Urgency', renderer: 'tag' });
        expect(urgency.enumOptions).toHaveLength(5);
        expect(urgency.enumOptions).toContainEqual({ value: 4, label: 'High', color: '#ffbfbf' });
    });

    test('ITIL status uses the assistance status icons with the schema labels', () => {
        const status = resolve('Ticket', 'status');
        expect(status).toMatchObject({ label: 'Status', renderer: 'assistanceStatus' });
        expect(status.enumOptions).toContainEqual({ value: 4, label: 'Pending', icon: 'ti ti-circle-filled', color: '#ffa500' });
    });

    test('the id of an enum object or dropdown represents its parent', () => {
        const status_id = resolve('Ticket', 'status.id');
        expect(status_id.label).toBe('Status');
        expect(status_id.enumOptions).toContainEqual({ value: 4, label: 'Pending', icon: 'ti ti-circle-filled', color: '#ffa500' });
        expect(resolve('Ticket', 'location.id').label).toBe('Location');
    });

    test('inference from the schema', () => {
        expect(resolve('Ticket', 'location')).toMatchObject({ label: 'Location', renderer: 'dropdown' });
        expect(resolve('Ticket', 'date_creation')).toMatchObject({ label: 'Creation date', renderer: 'datetime' });
        expect(resolve('Ticket', 'content').renderer).toBe('html');
        expect(resolve('Ticket', 'is_deleted').renderer).toBe('boolean');
        expect(resolve('Ticket', 'id').renderer).toBe('number');
        expect(resolve('Ticket', 'external_id')).toMatchObject({ label: 'External id', renderer: 'text' });
    });

    test('users are displayed with the fields needed by formatUsername', () => {
        expect(resolve('Ticket', 'user_recipient')).toMatchObject({ label: 'Writer', renderer: 'user', selection: ['id', 'username', 'firstname', 'realname'] });
        expect(resolve('Ticket', 'user_editor').renderer).toBe('user');
        expect(resolve('Ticket', 'location').selection).toBeNull();
        // The id is still a dropdown value for the criteria
        expect(resolve('Ticket', 'user_recipient.id').label).toBe('Writer');
    });

    test('schema overrides are merged with common overrides', () => {
        const found = getPropertyByPath(schemas.Ticket, 'urgency')!;
        const resolved = resolveFieldPresentation('Ticket', 'urgency', found.prop, null, 'form', adapter(), registry);
        // The label comes from the schema override and the renderer from the common override
        expect(resolved).toMatchObject({ label: 'Urgency of the request', renderer: 'tag' });
    });
});

describe('getEnumOptionsFromSchema', () => {
    test('falls back to the raw value', () => {
        expect(getEnumOptionsFromSchema({ type: 'integer', enum: [1, 2], description: '- 1: One' } as any)).toEqual([
            { value: 1, label: 'One' },
            { value: 2, label: '2' },
        ]);
    });
});

describe('getPropertyByPath', () => {
    test('finds nested and array item properties', () => {
        expect(getPropertyByPath(schemas.Ticket, 'location.name')?.parent?.['x-full-schema']).toBe('Location');
        expect(getPropertyByPath(schemas.Ticket, 'team.name')?.prop.type).toBe('string');
        expect(getPropertyByPath(schemas.Ticket, 'name')?.parent).toBeNull();
        expect(getPropertyByPath(schemas.Ticket, 'unknown.name')).toBeNull();
    });
});
