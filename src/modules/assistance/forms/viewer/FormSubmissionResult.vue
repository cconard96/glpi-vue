<script setup lang="ts">
    import Button from "@cjdevstudios/bumblevue/button";
    import { onMounted, useTemplateRef } from "vue";
    import type { CreatedItem, FormSubmission } from "@/modules/assistance/forms/viewer/formSubmission";

    defineProps<{
        submission: FormSubmission
    }>();

    const heading = useTemplateRef<HTMLElement>('heading');

    /** Forms can also create items of types provided by plugins, which have no page here */
    function getItemRoute(item: CreatedItem) {
        return ['Ticket', 'Change', 'Problem'].includes(item.itemtype)
            ? { name: 'ITILTimeline', params: { itemtype: item.itemtype.toLowerCase(), id: item.id } }
            : null;
    }

    // The form is replaced by this message, so move the focus to it to have it announced
    onMounted(() => heading.value?.focus());
</script>

<template>
    <div class="mt-4 w-full max-w-4xl flex flex-col items-center gap-4 text-center">
        <i class="ti ti-circle-check text-6xl text-green-600" aria-hidden="true"></i>
        <h1 ref="heading" tabindex="-1" class="text-heading-1 outline-none">{{ $t('form.submit.success', 'Your form has been submitted') }}</h1>
        <ul v-if="submission.created_items.length" class="flex flex-col gap-2">
            <li v-for="item in submission.created_items" :key="`${item.itemtype}-${item.id}`">
                <RouterLink v-if="getItemRoute(item)" :to="getItemRoute(item)!" class="text-primary hover:underline">{{ item.name }} (#{{ item.id }})</RouterLink>
                <span v-else>{{ item.name }} (#{{ item.id }})</span>
            </li>
        </ul>
        <Button as="router-link" to="/" severity="secondary" icon="ti ti-home" :label="$t('common.error.go_back_home', 'Go back to home')"></Button>
    </div>
</template>

<style scoped></style>
