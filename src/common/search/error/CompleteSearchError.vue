<script setup lang="ts">
    import Card from "@cjdevstudios/bumblevue/card";
    import { GraphQLFormattedError } from "graphql/error";

    defineProps<{ errors: Array<GraphQLFormattedError> }>();
</script>

<template>
    <Card class="place-self-center-safe items-center max-w-lg">
        <template #header>
            <img src="/illustrations/server-error.svg" class="mx-auto max-w-80" alt=""/>
        </template>
        <template #title>
            <div v-text="$t('search.search_error', 'An error occurred while searching.')"></div>
            <div v-text="$t('error.try_again', 'Please try again later.')"></div>
        </template>
        <template #subtitle>
            {{ $t('search.search_error_subtitle', 'If the problem persists, these details may help you or the support team to identify the issue:') }}
            <br>
            {{ $t('search.search_error_details', 'Details:') }}
            <div class="max-h-80 overflow-y-auto">
                <ul class="list-disc list-inside">
                    <li v-for="(error, index) in errors" :key="index">{{ error }}</li>
                </ul>
            </div>
        </template>
    </Card>
</template>

<style scoped></style>
