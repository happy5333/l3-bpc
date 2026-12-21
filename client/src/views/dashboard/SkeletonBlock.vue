<script setup lang="ts">
withDefaults(defineProps<{ height?: string; width?: string; radius?: string }>(), {
  height: '14px',
  width: '100%',
  radius: '4px',
});
</script>

<template>
  <div class="skeleton" :style="{ height, width, borderRadius: radius }" />
</template>
