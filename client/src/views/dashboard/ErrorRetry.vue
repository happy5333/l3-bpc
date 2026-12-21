<script setup lang="ts">
import { useI18n } from 'vue-i18n';
import AppIcon from '@/components/AppIcon.vue';

defineProps<{ message?: string | null }>();
defineEmits<{ retry: [] }>();

const { t } = useI18n();
</script>

<template>
  <div class="error-block">
    <span class="error-icon"><AppIcon name="alert" /></span>
    <div class="error-text">{{ message || t('dashboard.error.default') }}</div>
    <button class="btn" type="button" @click="$emit('retry')">{{ t('dashboard.error.retryBtn') }}</button>
  </div>
</template>
