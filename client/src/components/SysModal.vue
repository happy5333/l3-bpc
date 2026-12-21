<script setup lang="ts">
import { useI18n } from 'vue-i18n';

const props = withDefaults(
  defineProps<{
    title: string;
    confirmText?: string;
    cancelText?: string;
    confirmLoading?: boolean;
    width?: string;
  }>(),
  { confirmText: '', cancelText: '', confirmLoading: false, width: '520px' },
);

const emit = defineEmits<{ (e: 'close'): void; (e: 'confirm'): void }>();

const { t } = useI18n();
</script>

<template>
  <div class="sys-modal-mask" @click.self="emit('close')">
    <div class="sys-modal" :style="{ width: props.width }">
      <div class="sys-modal__header">
        <span>{{ title }}</span>
        <button type="button" class="sys-modal__close" @click="emit('close')">✕</button>
      </div>
      <div class="sys-modal__body">
        <slot />
      </div>
      <div class="sys-modal__footer">
        <slot name="footer">
          <button type="button" class="sys-btn" @click="emit('close')">
            {{ cancelText || t('system.common.cancel') }}
          </button>
          <button
            type="button"
            class="sys-btn sys-btn--primary"
            :disabled="confirmLoading"
            @click="emit('confirm')"
          >
            {{ confirmText || t('system.common.confirm') }}
          </button>
        </slot>
      </div>
    </div>
  </div>
</template>
