<script setup lang="ts">
import { computed } from 'vue';
import { ICONS, type IconName } from './icons';

const props = defineProps<{ name: IconName }>();

const markup = computed(() => ICONS[props.name]);
</script>

<template>
  <!-- 图标内容来自本地静态注册表，不含外部输入 -->
  <span class="app-icon" v-html="markup" />
</template>
