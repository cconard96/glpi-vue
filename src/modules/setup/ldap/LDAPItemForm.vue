<script setup lang="ts">
    import AdvancedForm from "@/common/forms/AdvancedForm.vue";
    import { useLDAPDirectory } from "@/modules/setup/ldap/useLDAPDirectory.ts";
    import { inject, ref } from "vue";
    import { useToast } from "@cjdevstudios/bumblevue/usetoast";
    import type { FormSubmitEvent } from "@cjdevstudios/bumblevue-forms";
    import FormFields from "@/common/forms/FormFields.vue";
    import ValidatedFormField from "@/common/forms/ValidatedFormField.vue";
    import InputText from "@cjdevstudios/bumblevue/inputtext";
    import { components } from "../../../../data/hlapiv2_schema";
    import Checkbox from "@cjdevstudios/bumblevue/checkbox";
    import { useApi } from "@/common/api/useApi.ts";
    import Textarea from "@cjdevstudios/bumblevue/textarea";
    import Fieldset from "@cjdevstudios/bumblevue/fieldset";
    import Button from "@cjdevstudios/bumblevue/button";
    import { useConfirm } from "@cjdevstudios/bumblevue/useconfirm";

    const ldapDirectory: ReturnType<typeof useLDAPDirectory> = inject('mainItem');
    const toast = useToast();
    const initialValues = ldapDirectory.item.value;
    const { doGraphQLRequest } = useApi();
    const confirm = useConfirm();
    /** Is it implied that this directory will be the default? This is true if the directory explicitly has is_default = true or if it is the only directory */
    const isDefaultImplied = await doGraphQLRequest(`query { LDAPDirectory(filter: "is_active==true", limit: 1) { id } }`).then(res => res.data.LDAPDirectory.length === 0 || res.data.LDAPDirectory[0].id == initialValues.id);
    initialValues.is_default = initialValues.is_default || isDefaultImplied;
    const useBind = ref(initialValues.use_bind);

    function onFormSubmit(event: FormSubmitEvent<components['schemas']['LDAPDirectory']>) {
        if (!event.valid) {
            return;
        }
        ldapDirectory.createOrUpdateItem(event.values, toast);
    }

    function onFormStateChanged(states: Record<string, any>) {
        useBind.value = states.use_bind.value;
    }
</script>

<template>
    <section class="h-full overflow-y-auto">
        <AdvancedForm schemaName="LDAPDirectory" :initialValues="initialValues" class="flex flex-col gap-4 w-full sm-w-56 px-4" @submit="onFormSubmit" @stateChanged="onFormStateChanged">
            <FormFields>
                <ValidatedFormField name="name" :label="$t('fields._common.name', 'Name')" :required="true"
                                    :as="InputText" :fieldProps="{ type: 'text' }"></ValidatedFormField>
                <ValidatedFormField name="host" :label="$t('setup.ldapdirectory.fields.server', 'Server')" :required="true"
                                    :as="InputText" :fieldProps="{ type: 'text', placeholder: 'ldaps://ad.example.com' }"></ValidatedFormField>
                <ValidatedFormField name="is_default" :label="$t('setup.ldapdirectory.fields.default', 'Default')"
                                    :as="Checkbox" :fieldProps="{ binary: true, disabled: isDefaultImplied }"></ValidatedFormField>
                <ValidatedFormField name="is_active" :label="$t('setup.ldapdirectory.fields.active', 'Active')"
                                    :as="Checkbox" :fieldProps="{ binary: true }"></ValidatedFormField>
                <ValidatedFormField name="comment" :label="$t('fields._common.comment', 'Comments')" :as="Textarea" :fieldProps="{rows: 3}"></ValidatedFormField>
                <div></div>
                <ValidatedFormField name="basedn" :label="$t('setup.ldapdirectory.fields.basedn', 'Base DN')" :required="true"
                                    :as="InputText" :fieldProps="{ type: 'text', placeholder: 'cn=users,dc=example,dc=com' }"
                                    :helpText="$t('setup.ldapdirectory.fields.basedn_help', 'The distinguished name of the OU or container where user account search will be performed (including nested OUs).')"
                ></ValidatedFormField>
                <ValidatedFormField name="connection_filter" :label="$t('setup.ldapdirectory.fields.connection_filter', 'Connection Filter')"
                                    :as="InputText" :fieldProps="{ type: 'text', placeholder: '(&(objectClass=user)(objectCategory=person)(!(userAccountControl:1.2.840.113556.1.4.803:=2)))' }"
                                    :helpText="$t('setup.ldapdirectory.fields.connection_filter_help', 'The filter to use when connecting to the LDAP server. This filter is used to limit the scope of the search. You almost never want this to be empty. If specified, it must be a valid LDAP filter with the outer parentheses.')">
                </ValidatedFormField>
                <ValidatedFormField name="login_field" :label="$t('setup.ldapdirectory.fields.login_field', 'Login Field')" :required="true"
                                    :as="InputText" :fieldProps="{ type: 'text', placeholder: 'samaccountname' }"
                                    :helpText="$t('setup.ldapdirectory.fields.login_field_help', 'The LDAP attribute that contains the username/login name of the user account.')">
                </ValidatedFormField>
                <ValidatedFormField name="sync_field" :label="$t('setup.ldapdirectory.fields.sync_field', 'Sync Field')" :required="true"
                                    :as="InputText" :fieldProps="{ type: 'text', placeholder: 'objectguid' }"
                                    :helpText="$t('setup.ldapdirectory.fields.sync_field_help', 'The LDAP attribute that contains the unique identifier of the user account. This is used to determine if a user account already exists in the system and should be updated, or if it is a new account that should be created.')">
                </ValidatedFormField>
            </FormFields>
            <Fieldset :legend="$t('setup.ldapdirectory.fields.binddn_legend', 'Authentication')">
                <FormFields>
                    <ValidatedFormField name="use_bind" :label="$t('setup.ldapdirectory.fields.use_bind', 'Use Bind')"
                                        :as="Checkbox" :fieldProps="{ binary: true }"
                                        :helpText="$t('setup.ldapdirectory.fields.use_bind_help', 'If checked, bind authentication will be used. In most cases, this is required. In some environments, specifically some LDAPS environments, anonymous binds may be allowed but they are not as secure and should be avoided.')">
                    </ValidatedFormField>
                    <div></div>
                    <ValidatedFormField v-if="useBind" name="rootdn" :label="$t('setup.ldapdirectory.fields.binddn', 'Bind DN')" :required="true"
                                        :as="InputText" :fieldProps="{ type: 'text', placeholder: 'cn=binduser,cn=users,dc=example,dc=com' }"
                                        :helpText="$t('setup.ldapdirectory.fields.binddn_help', 'The distinguished name of the user account that will be used to bind to the LDAP server and perform searches.')">
                    </ValidatedFormField>
                    <!--TODO The bind password is writeOnly so we cannot show it or know if it is set. We should make a new UndisclosedPassword component that shows a password by InputText to allow changing the value, and a Clear checkbox to remove any set value. -->
                    <ValidatedFormField v-if="useBind" name="rootdn_password" :label="$t('setup.ldapdirectory.fields.bindpw', 'Bind Password')" :required="true"
                                        :as="InputText" :fieldProps="{ type: 'password' }"
                                        :helpText="$t('setup.ldapdirectory.fields.bindpw_help', 'The password for the bind user account.')">
                    </ValidatedFormField>
                </FormFields>
            </Fieldset>
            <div class="flex flex-row-reverse gap-x-2">
                <Button v-if="ldapDirectory.item.value.id && ldapDirectory.getDefinition().canUpdate()" type="submit" :label="$t('common.save')" icon="ti ti-device-floppy" class="me-2"></Button>
                <Button v-if="ldapDirectory.item.value.id && ldapDirectory.getDefinition().canPurge()" type="submit" severity="warn" variant="outlined" :label="$t('common.purge')" icon="ti ti-trash-x" @click="ldapDirectory.purgeItem(confirm)"></Button>
                <Button v-if="!ldapDirectory.item.value.id && ldapDirectory.getDefinition().canCreate()" type="submit" :label="$t('common.add')" icon="ti ti-plus"></Button>
            </div>
        </AdvancedForm>
    </section>
</template>

<style scoped></style>
