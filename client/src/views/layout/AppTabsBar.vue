<script setup lang="ts">
import { useRouter } from 'vue-router';
import { useI18n } from 'vue-i18n';
import AppIcon from '@/components/AppIcon.vue';
import { useAppTabsStore, type AppTab } from '@/stores/app-tabs';

const { t } = useI18n();
const router = useRouter();
const tabs = useAppTabsStore();

function activate(tab: AppTab): void {
  if (tabs.activeKey === tab.key) return;
  router.push(tab.path);
}

function close(tab: AppTab): void {
  const nextPath = tabs.closeTab(tab.key);
  if (nextPath) router.push(nextPath);
}
</script>

<template>
  <div class="page-tabs-bar">
    <div
      v-for="tab in tabs.tabs"
      :key="tab.key"
      class="page-tab"
      :class="{ active: tabs.activeKey === tab.key }"
      @click="activate(tab)"
    >
      <span>{{ t(tab.titleKey) }}</span>
      <span
        v-if="tab.closable"
        class="page-tab-close"
        role="button"
        tabindex="0"
        :title="t('app.tabs.close')"
        :aria-label="t('app.tabs.close')"
        @click.stop="close(tab)"
        @keydown.enter.stop="close(tab)"
      >
        <AppIcon name="close" />
      </span>
    </div>
  </div>
</template>
