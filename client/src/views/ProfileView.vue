<script setup lang="ts">
import { computed, onMounted, ref } from 'vue';
import { useRouter } from 'vue-router';
import { ElMessage } from 'element-plus';
import { useAuthStore } from '@/stores/auth';

const auth = useAuthStore();
const router = useRouter();
const loading = ref(true);
const loggingOut = ref(false);

const createdAt = computed(() => {
  if (!auth.user) return '-';
  return new Date(auth.user.createdAt).toLocaleString('zh-CN');
});

onMounted(async () => {
  try {
    await auth.loadProfile();
  } catch {
    // 401 由 http 拦截器统一清理并跳转登录
  } finally {
    loading.value = false;
  }
});

async function onLogout() {
  loggingOut.value = true;

  try {
    await auth.logout();
    ElMessage.success('已退出登录');
  } finally {
    loggingOut.value = false;
    await router.push('/login');
  }
}
</script>

<template>
  <div class="profile-page">
    <el-card class="profile-card">
      <template #header>
        <h2 class="card-title">我的账号</h2>
      </template>

      <p v-if="loading" class="hint">加载中...</p>
      <template v-else-if="auth.user">
        <dl class="info-list">
          <div class="info-row">
            <dt>邮箱</dt>
            <dd>{{ auth.user.email }}</dd>
          </div>
          <div class="info-row">
            <dt>注册时间</dt>
            <dd>{{ createdAt }}</dd>
          </div>
        </dl>
        <el-button type="danger" plain :loading="loggingOut" class="logout-button" @click="onLogout">
          退出登录
        </el-button>
      </template>
      <p v-else class="hint">未获取到账号信息，请重新登录。</p>
    </el-card>
  </div>
</template>

<style scoped>
.profile-page {
  min-height: 100%;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 24px;
}

.profile-card {
  width: 100%;
  max-width: 480px;
  border-radius: 12px;
  box-shadow: 0 8px 24px rgba(0, 0, 0, 0.08);
}

.card-title {
  margin: 0;
  font-size: 20px;
  text-align: center;
}

.info-list {
  margin: 0 0 24px;
}

.info-row {
  display: flex;
  justify-content: space-between;
  gap: 16px;
  padding: 12px 0;
  border-bottom: 1px solid #ebeef5;
}

.info-row dt {
  color: #909399;
}

.info-row dd {
  margin: 0;
  word-break: break-all;
}

.logout-button {
  width: 100%;
}

.hint {
  margin: 0;
  color: #909399;
  text-align: center;
}
</style>
