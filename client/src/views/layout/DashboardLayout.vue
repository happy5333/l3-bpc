<script setup lang="ts">
import AppHeader from './AppHeader.vue';
import AppSidebar from './AppSidebar.vue';
import AppTabsBar from './AppTabsBar.vue';
</script>

<template>
  <div class="app-wrapper">
    <AppHeader />
    <div class="app-body">
      <AppSidebar />
      <div class="content-wrap">
        <AppTabsBar />
        <main class="main-content">
          <router-view />
        </main>
      </div>
    </div>
  </div>
</template>
