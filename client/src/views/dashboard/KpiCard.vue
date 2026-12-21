<script setup lang="ts">
withDefaults(
  defineProps<{
    title: string;
    desc?: string;
    value: string;
    subtitle?: string;
    accent?: boolean;
    numTone?: 'default' | 'accent' | 'danger';
    subTone?: 'default' | 'accent' | 'muted';
    progress?: number | null;
    progressColor?: string;
  }>(),
  {
    desc: '',
    subtitle: '',
    accent: false,
    numTone: 'default',
    subTone: 'default',
    progress: null,
    progressColor: 'var(--primary)',
  },
);
</script>

<template>
  <div class="kpi-card" :class="{ 'is-accent': accent }">
    <div>
      <div class="kpi-head">
        <div class="kpi-label">
          {{ title }}
          <small v-if="desc">{{ desc }}</small>
        </div>
        <div class="kpi-num" :class="numTone === 'default' ? '' : numTone">{{ value }}</div>
      </div>
      <div class="kpi-sub" :class="subTone === 'default' ? '' : subTone">{{ subtitle }}</div>
    </div>

    <div v-if="progress !== null" class="progress-track">
      <div
        class="progress-fill"
        :style="{ width: Math.max(0, Math.min(100, progress)) + '%', background: progressColor }"
      />
    </div>
  </div>
</template>
