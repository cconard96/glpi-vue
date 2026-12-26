import { afterEach, beforeEach, describe, expect, test } from 'vitest';
import { page } from 'vitest/browser';
import { http, HttpResponse } from 'msw';
import ToastService from '@cjdevstudios/bumblevue/toastservice';
import VueDOMPurifyHTML from 'vue-dompurify-html';
import { createMemoryHistory, createRouter } from 'vue-router';
import FormViewer from './FormViewer.vue';
import { getInitialValue, getAnswersFromValues, getInitialValues, toRenderedForm } from './useFormRenderer';
import { validateAnswers } from './formValidation';
import { getSubmittedAnswers } from './formSubmission';
import { getConditionSourceQuestions, isInitialVisibilityUnreliable, parseFormVisibility, toApiAnswers } from './formVisibility';
import { renderAsync } from '@tests/utils.ts';
import { mswServer, startMockServer, stopMockServer } from '@tests/request-mocks.ts';

const NS = 'Glpi\\Form\\QuestionType\\';

function apiQuestion(id: number, type: string, name: string, overrides: Record<string, unknown> = {}) {
    return {
        id,
        uuid: `q${id}`,
        name,
        type: `${NS}${type}`,
        is_mandatory: false,
        vertical_rank: id,
        horizontal_rank: null,
        description: null,
        default_value: null,
        extra_data: null,
        visibility_strategy: 'always_visible',
        visibility_conditions: '[]',
        validation_strategy: 'no_validation',
        validation_conditions: '[]',
        ...overrides,
    };
}

/** Visibility as computed by the API: question 3 is only visible if "Yes" is selected in question 2 */
function apiVisibility(show_question_3: boolean) {
    return {
        form_visibility: true,
        sections_visibility: [{ id: 10, is_visible: true }, { id: 20, is_visible: true }],
        questions_visibility: [1, 2, 3, 4].map((id) => ({ id, is_visible: id !== 3 || show_question_3 })),
        comments_visibility: [] as Array<{ id: number, is_visible: boolean }>,
    };
}

const apiForm = {
    id: 1,
    name: 'Request a laptop',
    form_description: '<p>Fill this form</p>',
    render_layout: 'step_by_step',
    submit_button_visibility_strategy: 'always_visible',
    submit_button_conditions: '[]',
    visibility: apiVisibility(false),
    sections: [
        {
            id: 10,
            uuid: 's1',
            name: 'First step',
            description: null,
            rank: 0,
            visibility_strategy: 'always_visible',
            conditions: '[]',
            questions: [
                apiQuestion(1, 'QuestionTypeShortText', 'Your name', { is_mandatory: true }),
                apiQuestion(2, 'QuestionTypeRadio', 'Need accessories', {
                    extra_data: JSON.stringify({ options: { a: 'Yes', b: 'No' } }),
                    default_value: 'b',
                }),
                apiQuestion(3, 'QuestionTypeNumber', 'How many', {
                    visibility_strategy: 'visible_if',
                    visibility_conditions: JSON.stringify([{ item: 'question-q2', value_operator: 'equals', value: 'a', logic_operator: 'and' }]),
                    validation_strategy: 'valid_if',
                    validation_conditions: JSON.stringify([{ item: 'question-q3', value_operator: 'less_than', value: '5' }]),
                }),
            ],
        },
        {
            id: 20,
            uuid: 's2',
            name: 'Second step',
            description: null,
            rank: 1,
            visibility_strategy: 'always_visible',
            conditions: '[]',
            questions: [
                apiQuestion(4, 'QuestionTypeEmail', 'Contact email'),
            ],
        },
    ],
};

describe('Form renderer helpers', () => {
    const form = toRenderedForm(apiForm);

    test('initial values use the GLPI default value formats', () => {
        const values = getInitialValues(form);
        expect(values).toEqual({ answers_1: '', answers_2: 'b', answers_3: null, answers_4: '' });

        const checkbox = toRenderedForm({ ...apiForm, sections: [{ ...apiForm.sections[0], questions: [
            apiQuestion(5, 'QuestionTypeCheckbox', 'Checkbox', { extra_data: JSON.stringify({ options: { a: 'A', b: 'B' } }), default_value: 'a,b,missing' }),
            apiQuestion(6, 'QuestionTypeRequester', 'Requester', {
                extra_data: JSON.stringify({ is_multiple_actors: true, enabled_types: ['User', 'Group'] }),
                default_value: JSON.stringify({ users_ids: [3], groups_ids: [7] }),
            }),
            apiQuestion(7, 'QuestionTypeObserver', 'Observer', { default_value: JSON.stringify({ users_ids: [], groups_ids: [7, 8] }) }),
            apiQuestion(8, 'QuestionTypeItemDropdown', 'Location', { extra_data: JSON.stringify({ itemtype: 'Location' }), default_value: JSON.stringify({ items_id: -1 }) }),
            apiQuestion(9, 'QuestionTypeDateTime', 'Date', { extra_data: JSON.stringify({ is_default_value_current_time: 1, is_date_enabled: 1, is_time_enabled: 0 }) }),
            apiQuestion(10, 'QuestionTypeUrgency', 'Urgency', { default_value: '0' }),
        ] }] }).sections[0].questions;
        expect(getInitialValue(checkbox[0])).toEqual(['a', 'b']);
        expect(getInitialValue(checkbox[1])).toEqual(['users_id-3', 'groups_id-7']);
        expect(getInitialValue(checkbox[2])).toEqual(['groups_id-7']);
        expect(getInitialValue(checkbox[3])).toBeNull();
        expect(getInitialValue(checkbox[4])).toMatch(/^\d{4}-\d{2}-\d{2}$/);
        expect(getInitialValue(checkbox[5])).toBeNull();
    });

    test('validation reports mandatory and validation condition errors for visible questions only', () => {
        const $t = (_key: string, named: any, fallback?: string) => (fallback ?? named).replace('{value}', named?.value ?? '');
        const answers = (values: Record<string, unknown>) => getAnswersFromValues(form, { ...getInitialValues(form), ...values });

        const hidden = parseFormVisibility(apiVisibility(false))!;
        const visible = parseFormVisibility(apiVisibility(true))!;

        expect(validateAnswers(form, answers({}), hidden, $t)).toEqual({ answers_1: [{ message: 'This field is mandatory' }] });
        // Hidden question: validation is skipped
        expect(validateAnswers(form, answers({ answers_1: 'John', answers_3: 10 }), hidden, $t)).toEqual({});
        expect(validateAnswers(form, answers({ answers_1: 'John', answers_2: 'a', answers_3: 10 }), visible, $t))
            .toEqual({ answers_3: [{ message: 'The value must be less than 5' }] });
        expect(validateAnswers(form, answers({ answers_1: 'John', answers_4: 'not an email' }), hidden, $t))
            .toEqual({ answers_4: [{ message: 'Please enter a valid email' }] });
    });

    test('unanswered and file questions are left out of the submission', () => {
        const with_other_types = toRenderedForm({ ...apiForm, sections: [{ ...apiForm.sections[0], questions: [
            apiQuestion(1, 'QuestionTypeShortText', 'Text'),
            apiQuestion(2, 'QuestionTypeRadio', 'Radio', { extra_data: JSON.stringify({ options: { a: 'A' } }) }),
            apiQuestion(3, 'QuestionTypeFile', 'File'),
            apiQuestion(4, 'QuestionTypeItemDropdown', 'Location', { extra_data: JSON.stringify({ itemtype: 'Location' }) }),
            apiQuestion(5, 'QuestionTypeItem', 'Not configured'),
            apiQuestion(6, 'QuestionTypeRequester', 'Requester', { extra_data: JSON.stringify({ is_multiple_actors: true }) }),
        ] }] });
        const answers = getAnswersFromValues(with_other_types, { ...getInitialValues(with_other_types), answers_3: ['a.png'], answers_6: ['users_id-2'] });
        expect(getSubmittedAnswers(with_other_types, answers)).toEqual([
            { id: 1, value: '' },
            { id: 4, value: '{"itemtype":"Location","items_id":-1}' },
            { id: 6, value: '["users_id-2"]' },
        ]);
    });

    test('only the questions used by conditions are sent, unless the form has comments', () => {
        expect(getConditionSourceQuestions(form).map(({ id }) => id)).toEqual([2]);
        const with_comment = toRenderedForm({ ...apiForm, visibility: { ...apiVisibility(false), comments_visibility: [{ id: 1, is_visible: true }] } });
        expect(getConditionSourceQuestions(with_comment).map(({ id }) => id)).toEqual([1, 2, 3, 4]);
    });

    test('answers are encoded as strings for the API', () => {
        const questions = form.sections.flatMap((section) => section.questions);
        expect(toApiAnswers(questions, { 1: 'text', 2: ['a', 'b'], 3: 5, 4: { itemtype: 'Location', items_id: 3 } })).toEqual([
            { id: 1, value: 'text' },
            { id: 2, value: '["a","b"]' },
            { id: 3, value: '5' },
            { id: 4, value: '{"itemtype":"Location","items_id":3}' },
        ]);
        expect(toApiAnswers(questions, { 1: '', 2: [], 3: null })).toEqual([
            { id: 1, value: '' }, { id: 2, value: null }, { id: 3, value: null }, { id: 4, value: null },
        ]);
    });

    test('the initial visibility is not trusted for default values the API cannot evaluate', () => {
        const [text] = form.sections[0].questions;
        const actor = { ...text, id: 5, type_name: 'QuestionTypeRequester' };
        const date = { ...text, id: 6, type_name: 'QuestionTypeDateTime', extra_data: { is_default_value_current_time: 1 } };
        expect(isInitialVisibilityUnreliable([text], { 1: 'x' })).toBe(false);
        expect(isInitialVisibilityUnreliable([actor], { 5: [] })).toBe(false);
        expect(isInitialVisibilityUnreliable([actor], { 5: ['users_id-2'] })).toBe(true);
        expect(isInitialVisibilityUnreliable([date], { 6: '2026-12-26' })).toBe(true);
    });
});

describe('FormViewer', () => {
    /** Bodies of the visibility requests */
    let visibility_requests: any[] = [];

    function mockVisibility(respond: (body: any) => Response | Promise<Response>) {
        mswServer.use(http.post(`${import.meta.env.VITE_GLPI_URL}/api.php/Form/1/Visibility`, async ({ request }) => {
            const body = await request.json();
            visibility_requests.push(body);
            return respond(body);
        }));
    }

    beforeEach(async () => {
        visibility_requests = [];
        await startMockServer();
        mswServer.use(http.post(`${import.meta.env.VITE_GLPI_URL}/api.php/GraphQL`, () => HttpResponse.json({ data: { Form: [apiForm] } })));
        mockVisibility((body) => HttpResponse.json(apiVisibility(body.answers[0].value === 'a')));
        // Valid token so API requests do not trigger a refresh/login
        localStorage.setItem('jwt', JSON.stringify({ access_token: 'TEST_ACCESS_TOKEN', refresh_token: 'TEST_REFRESH_TOKEN', expiration: Date.now() + 3600 * 1000 }));
    });

    afterEach(() => {
        localStorage.removeItem('jwt');
        stopMockServer();
    });

    async function renderViewer() {
        const component = { template: '<div/>' };
        const router = createRouter({ history: createMemoryHistory(), routes: [
            { path: '/', component },
            { name: 'ITILTimeline', path: '/assistance/:itemtype(ticket|change|problem)/:id', component },
        ] });
        return renderAsync(FormViewer, {
            props: { form_id: 1 },
            global: { plugins: [ToastService, VueDOMPurifyHTML, router] },
        });
    }

    /** Bodies of the submissions */
    let submissions: any[] = [];

    function mockSubmission(respond: () => Response) {
        submissions = [];
        mswServer.use(http.post(`${import.meta.env.VITE_GLPI_URL}/api.php/Form/1/Answers`, async ({ request }) => {
            submissions.push(await request.json());
            return respond();
        }));
    }

    async function fillAndSubmit() {
        await page.getByLabelText('Your name').fill('John');
        await page.getByRole('button', { name: 'Continue' }).click();
        await page.getByLabelText('Contact email').fill('john@example.com');
        await page.getByRole('button', { name: 'Submit' }).click();
    }

    test('applies visibility conditions', async () => {
        await renderViewer();
        await expect.element(page.getByRole('heading', { name: 'Request a laptop' })).toBeVisible();
        await expect.element(page.getByRole('radio', { name: 'No' })).toBeChecked();
        await expect.element(page.getByText('How many')).not.toBeVisible();

        // The initial state comes with the form
        expect(visibility_requests).toEqual([]);

        await page.getByText('Yes', { exact: true }).click();
        await expect.element(page.getByText('How many')).toBeVisible();
        expect(visibility_requests).toEqual([{ answers: [{ id: 2, value: 'a' }] }]);
    });

    test('answers not used by conditions do not trigger an evaluation', async () => {
        await renderViewer();
        await page.getByLabelText('Your name').fill('John');
        await new Promise((resolve) => setTimeout(resolve, 600));
        expect(visibility_requests).toEqual([]);
    });

    test('continuing waits for the visibility of the current answers', async () => {
        // Question 3 becomes visible with an invalid value, which must block the navigation
        const form = structuredClone(apiForm);
        form.sections[0].questions[2].default_value = '10' as any;
        mswServer.use(http.post(`${import.meta.env.VITE_GLPI_URL}/api.php/GraphQL`, () => HttpResponse.json({ data: { Form: [form] } })));
        await renderViewer();
        await page.getByLabelText('Your name').fill('John');
        await page.getByText('Yes', { exact: true }).click();
        await page.getByRole('button', { name: 'Continue' }).click();
        await expect.element(page.getByText('The value must be less than 5')).toBeVisible();
        await expect.element(page.getByText('Step 1 of 2')).toBeVisible();
    });

    test('a failed evaluation keeps the current state and is retried before continuing', async () => {
        mockVisibility(() => new HttpResponse(null, { status: 500 }));
        await renderViewer();
        await page.getByLabelText('Your name').fill('John');
        await page.getByText('Yes', { exact: true }).click();
        await expect.poll(() => visibility_requests.length).toBe(1);
        await page.getByRole('button', { name: 'Continue' }).click();
        await expect.poll(() => visibility_requests.length).toBe(2);
        await expect.element(page.getByText('Step 1 of 2')).toBeVisible();
        await expect.element(page.getByText('How many')).not.toBeVisible();

        mockVisibility(() => HttpResponse.json(apiVisibility(true)));
        await page.getByRole('button', { name: 'Continue' }).click();
        await expect.element(page.getByText('Step 2 of 2')).toBeVisible();
    });

    test('step by step navigation validates the current section', async () => {
        await renderViewer();
        await expect.element(page.getByText('Step 1 of 2')).toBeVisible();
        await expect.element(page.getByRole('button', { name: 'Submit' })).not.toBeInTheDocument();

        await page.getByRole('button', { name: 'Continue' }).click();
        await expect.element(page.getByText('This field is mandatory')).toBeVisible();
        await expect.element(page.getByText('Step 1 of 2')).toBeVisible();

        await page.getByLabelText('Your name').fill('John');
        await page.getByRole('button', { name: 'Continue' }).click();
        await expect.element(page.getByText('Step 2 of 2')).toBeVisible();
        await expect.element(page.getByText('Contact email')).toBeVisible();
        await expect.element(page.getByText('Your name')).not.toBeVisible();
        await expect.element(page.getByRole('button', { name: 'Submit' })).toBeVisible();

        await page.getByRole('button', { name: 'Back' }).click();
        await expect.element(page.getByText('Step 1 of 2')).toBeVisible();
        await expect.element(page.getByLabelText('Your name')).toHaveValue('John');
    });

    test('submits the answers and links to the created items', async () => {
        mockSubmission(() => HttpResponse.json({ id: 5, created_items: [
            { itemtype: 'Ticket', id: 42, name: 'New laptop' },
            { itemtype: 'GlpiPlugin\\Foo\\Bar', id: 3, name: 'Plugin item' },
        ] }, { status: 201 }));
        await renderViewer();
        await fillAndSubmit();

        await expect.element(page.getByRole('heading', { name: 'Your form has been submitted' })).toHaveFocus();
        await expect.element(page.getByRole('link', { name: 'New laptop (#42)' })).toHaveAttribute('href', '/assistance/ticket/42');
        await expect.element(page.getByText('Plugin item (#3)')).toBeVisible();
        await expect.element(page.getByText('Contact email')).not.toBeVisible();
        expect(submissions).toEqual([{ answers: [
            { id: 1, value: 'John' }, { id: 2, value: 'b' }, { id: 4, value: 'john@example.com' },
        ] }]);
        // The form is not evaluated again once submitted
        await new Promise((resolve) => setTimeout(resolve, 600));
        expect(visibility_requests).toEqual([]);
    });

    test('errors of the server are shown on the fields until they are changed', async () => {
        mockSubmission(() => HttpResponse.json({ status: 'ERROR_INVALID_PARAMETER', title: 'Invalid', detail: [
            { question_id: 1, question_name: 'Your name', message: 'Rejected by the server' },
        ] }, { status: 400 }));
        await renderViewer();
        await fillAndSubmit();

        // The first section with an error is shown
        await expect.element(page.getByText('Step 1 of 2')).toBeVisible();
        await expect.element(page.getByText('Rejected by the server')).toBeVisible();

        await page.getByLabelText('Your name').fill('Jane');
        await expect.element(page.getByText('Rejected by the server')).not.toBeInTheDocument();

        mockSubmission(() => HttpResponse.json({ id: 5, created_items: [] }, { status: 201 }));
        await page.getByRole('button', { name: 'Continue' }).click();
        await page.getByRole('button', { name: 'Submit' }).click();
        await expect.element(page.getByRole('heading', { name: 'Your form has been submitted' })).toBeVisible();
        expect(submissions[0].answers[0]).toEqual({ id: 1, value: 'Jane' });
    });

    test('the form can be submitted again after a server failure', async () => {
        mockSubmission(() => new HttpResponse(null, { status: 500 }));
        await renderViewer();
        await fillAndSubmit();
        await expect.poll(() => submissions.length).toBe(1);
        await expect.element(page.getByLabelText('Contact email')).toHaveValue('john@example.com');

        mockSubmission(() => HttpResponse.json({ id: 5, created_items: [] }, { status: 201 }));
        await page.getByRole('button', { name: 'Submit' }).click();
        await expect.element(page.getByRole('heading', { name: 'Your form has been submitted' })).toBeVisible();
    });

    test('file questions are disabled', async () => {
        const form = structuredClone(apiForm);
        form.sections[0].questions.push(apiQuestion(5, 'QuestionTypeFile', 'Attachment'));
        mswServer.use(http.post(`${import.meta.env.VITE_GLPI_URL}/api.php/GraphQL`, () => HttpResponse.json({ data: { Form: [form] } })));
        const { container } = await renderViewer();
        await expect.element(page.getByText('Files cannot be submitted here yet.')).toBeVisible();
        expect(container.querySelector<HTMLInputElement>('input[type=file]')!.disabled).toBe(true);
    });
});
