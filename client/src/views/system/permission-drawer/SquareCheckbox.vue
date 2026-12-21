<script setup lang="ts">
const props = defineProps<{
  modelValue: boolean;
  disabled?: boolean;
  indeterminate?: boolean;
  ariaLabel?: string;
}>();

const emit = defineEmits<{ (e: 'update:modelValue', value: boolean): void }>();

function toggle() {
  if (props.disabled) return;
  emit('update:modelValue', !props.modelValue);
}
</script>

<template>
  <span
    class="sqx"
    :class="{ 'is-checked': modelValue, 'is-disabled': disabled, 'is-indeterminate': indeterminate && !modelValue }"
    role="checkbox"
    :aria-checked="modelValue"
    :aria-label="ariaLabel"
    :tabindex="disabled ? -1 : 0"
    @click.stop="toggle"
    @keydown.space.prevent="toggle"
  >
    <svg v-if="modelValue" viewBox="0 0 16 16" aria-hidden="true">
      <path d="M3.5 8.5l3 3 6-7" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" />
    </svg>
    <svg v-else-if="indeterminate" viewBox="0 0 16 16" aria-hidden="true">
      <path d="M4 8h8" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" />
    </svg>
  </span>
</template>

<style scoped>
.sqx {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 16px;
  height: 16px;
  border: 1px solid #c8cdd6;
  border-radius: 3px;
  background: #fff;
  color: #fff;
  cursor: pointer;
  flex-shrink: 0;
  transition: background 0.15s, border-color 0.15s;
  outline: none;
}

.sqx:focus-visible {
  box-shadow: 0 0 0 2px rgba(31, 58, 95, 0.18);
}

.sqx svg {
  width: 12px;
  height: 12px;
}

.sqx.is-checked,
.sqx.is-indeterminate {
  background: var(--primary);
  border-color: var(--primary);
}

.sqx.is-disabled {
  cursor: not-allowed;
  background: #f2f3f5;
  border-color: #dfe2e8;
  color: #a8adb7;
}
</style>
