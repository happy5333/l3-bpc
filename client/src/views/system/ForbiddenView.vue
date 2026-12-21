<script setup lang="ts">
import { useRouter } from 'vue-router';
import { useI18n } from 'vue-i18n';

const { t } = useI18n();
const router = useRouter();
</script>

<template>
  <div class="sys-forbidden">
    <div class="sys-forbidden__code">403</div>
    <p class="sys-forbidden__text">{{ t('system.errors.forbidden') }}</p>
    <p class="sys-forbidden__text">{{ t('system.errors.forbiddenHint') }}</p>
    <button type="button" class="sys-btn sys-btn--primary" @click="router.push('/dashboard')">
      {{ t('system.errors.backHome') }}
    </button>
  </div>
</template>
