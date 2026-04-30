<script setup lang="ts">
    import FileUpload from "./FileUpload.vue";
    import Editor, { EditorProps } from "@cjdevstudios/bumblevue/editor";
    import { FileUploadProps } from "@cjdevstudios/bumblevue/fileupload";

    withDefaults(defineProps<{
        enable_file_upload?: boolean;
        editorProps?: EditorProps;
        fileUploadProps?: FileUploadProps;
        height?: string;
    }>(), {
        enable_file_upload: false,
        editorProps: () => ({}),
        fileUploadProps: () => ({}),
        height: '150px',
    });

    const model = defineModel({
        default: '',
        type: String
    });
</script>

<template>
    <div>
        <Editor :editorStyle="`height: ${height}`" v-model="model" v-bind="editorProps"></Editor>
        <FileUpload v-if="enable_file_upload" v-bind="fileUploadProps"></FileUpload>
    </div>
</template>

<style scoped>

</style>