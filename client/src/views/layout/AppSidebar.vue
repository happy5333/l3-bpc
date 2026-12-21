<script setup lang="ts">
import { computed, ref } from 'vue';
import { useRouter } from 'vue-router';
import { useI18n } from 'vue-i18n';
import AppIcon from '@/components/AppIcon.vue';
import { NAV_ITEMS, visibleNavItems, type NavItem } from '@/config/navigation';
import { useAppTabsStore } from '@/stores/app-tabs';
import { usePermissionStore } from '@/stores/permission';

const { t } = useI18n();
const router = useRouter();
const tabs = useAppTabsStore();
const permission = usePermissionStore();

const items = computed(() => visibleNavItems(NAV_ITEMS, (code) => permission.has(code)));

// 默认展开含当前页的分组
const expanded = ref<Record<string, boolean>>({ system: true });

function isGroup(item: NavItem): boolean {
  return Boolean(item.children?.length);
}

function groupActive(item: NavItem): boolean {
  return Boolean(item.children?.some((child) => child.key === tabs.activeKey));
}

function toggleGroup(item: NavItem) {
  expanded.value[item.key] = !isExpanded(item);
}

function isExpanded(item: NavItem): boolean {
  return expanded.value[item.key] ?? groupActive(item);
}

function go(path?: string) {
  if (path) router.push(path);
}
</script>

<template>
  <aside class="sidebar">
    <div class="sidebar-logo">
      <div class="sidebar-logo-icon">B</div>
      <div>
        <div class="sidebar-logo-text">BPC</div>
        <div class="sidebar-logo-sub">Budget &amp; Consolidation</div>
      </div>
    </div>

    <nav class="sidebar-nav">
      <template v-for="item in items" :key="item.key">
        <div
          v-if="isGroup(item)"
          class="nav-group"
          :class="{ 'group-active': groupActive(item) }"
        >
          <div class="nav-item nav-group-title" @click="toggleGroup(item)">
            <span class="nav-icon"><AppIcon :name="item.icon" /></span>
            <span class="nav-group-label">{{ t(item.titleKey) }}</span>
            <span class="nav-caret" :class="{ open: isExpanded(item) }">
              <AppIcon name="chevronDown" />
            </span>
          </div>
          <div v-show="isExpanded(item)" class="nav-children">
            <div
              v-for="child in item.children"
              :key="child.key"
              class="nav-item nav-child"
              :class="{ active: tabs.activeKey === child.key }"
              @click="go(child.path)"
            >
              <span class="nav-icon"><AppIcon :name="child.icon" /></span>
              <span>{{ t(child.titleKey) }}</span>
            </div>
          </div>
        </div>

        <div
          v-else
          class="nav-item"
          :class="{ active: tabs.activeKey === item.key }"
          @click="go(item.path)"
        >
          <span class="nav-icon"><AppIcon :name="item.icon" /></span>
          <span>{{ t(item.titleKey) }}</span>
        </div>
      </template>
    </nav>

    <div class="sidebar-footer">v1.0.0 · BPC</div>
  </aside>
</template>

<style scoped>
.nav-group-label {
  flex: 1;
}

.nav-caret {
  display: inline-flex;
  width: 14px;
  height: 14px;
  transition: transform 0.2s ease;
  /* 跟随标题颜色：侧边栏为深色底，不能用浅底用的 --text-secondary */
  color: inherit;
  opacity: 0.7;
}

.nav-caret.open {
  transform: rotate(180deg);
}

.nav-children .nav-child {
  padding-left: 34px;
  font-size: 13px;
}

/* 分组含激活子项时高亮标题：背景即 var(--primary)，文字绝不可再用同色 */
.nav-group.group-active > .nav-group-title {
  color: #fff;
  font-weight: 600;
}
</style>
