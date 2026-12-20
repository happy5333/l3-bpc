<script setup lang="ts">
import { computed, onBeforeUnmount, reactive, ref } from 'vue';
import type { FormInstance, FormRules } from 'element-plus';
import { requestPasswordReset } from '@/api/auth';

// 与后端 PASSWORD_RESET_EMAIL_COOLDOWN_SECONDS 默认值对齐
const COOLDOWN_SECONDS = 60;

const formRef = ref<FormInstance>();
const loading = ref(false);
const submitted = ref(false);
const countdown = ref(0);
let timer: ReturnType<typeof setInterval> | undefined;

const form = reactive({ email: '' });

const rules: FormRules = {
  email: [
    { required: true, message: '请输入邮箱', trigger: 'blur' },
    { type: 'email', message: '邮箱格式不正确', trigger: 'blur' },
    { max: 320, message: '邮箱长度不能超过 320 个字符', trigger: 'blur' },
  ],
};

const submitText = computed(() => {
  if (!submitted.value) return '发送重置邮件';
  if (countdown.value > 0) return `重新发送（${countdown.value}s）`;
  return '重新发送';
});

function stopTimer() {
  if (timer) {
    clearInterval(timer);
    timer = undefined;
  }
}

function startCountdown() {
  stopTimer();
  countdown.value = COOLDOWN_SECONDS;

  timer = setInterval(() => {
    countdown.value -= 1;
    if (countdown.value <= 0) stopTimer();
  }, 1000);
}

async function onSubmit() {
  if (loading.value || countdown.value > 0) return;
  if (!formRef.value) return;

  // 与后端一致：先归一化再去校验，避免首尾空格被判为邮箱格式错误
  form.email = form.email.trim();

  const valid = await formRef.value.validate().catch(() => false);
  if (!valid) return;

  loading.value = true;

  try {
    await requestPasswordReset(form.email.trim().toLowerCase());
    // 无论邮箱是否注册都进入同一成功态，不暴露账号是否存在
    submitted.value = true;
    startCountdown();
  } catch {
    // 错误提示由 http 响应拦截器统一处理
  } finally {
    loading.value = false;
  }
}

onBeforeUnmount(stopTimer);
</script>

<template>
  <div class="page">
    <el-card class="card">
      <template #header>
        <h2 class="card-title">找回密码</h2>
      </template>

      <template v-if="submitted">
        <p class="tip">如果该邮箱已注册，我们已发送重置邮件，请在 30 分钟内完成重置。</p>

        <el-button
          type="primary"
          class="submit-button"
          :disabled="countdown > 0"
          :loading="loading"
          @click="onSubmit"
        >
          {{ submitText }}
        </el-button>
      </template>

      <el-form
        v-else
        ref="formRef"
        :model="form"
        :rules="rules"
        label-position="top"
        @submit.prevent="onSubmit"
      >
        <el-form-item label="邮箱" prop="email">
          <el-input
            v-model="form.email"
            placeholder="请输入注册邮箱"
            autocomplete="email"
            clearable
            @keyup.enter="onSubmit"
          />
        </el-form-item>

        <el-button type="primary" native-type="submit" :loading="loading" class="submit-button">
          {{ submitText }}
        </el-button>
      </el-form>

      <p class="footer-tip">
        <router-link to="/login">返回登录</router-link>
      </p>
    </el-card>
  </div>
</template>

<style scoped>
.page {
  min-height: 100%;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 24px;
}

.card {
  width: 100%;
  max-width: 400px;
  border-radius: 12px;
  box-shadow: 0 8px 24px rgba(0, 0, 0, 0.08);
}

.card-title {
  margin: 0;
  font-size: 20px;
  text-align: center;
}

.tip {
  margin: 0 0 16px;
  font-size: 14px;
  line-height: 1.6;
  color: #606266;
}

.submit-button {
  width: 100%;
}

.footer-tip {
  margin: 16px 0 0;
  font-size: 13px;
  color: #909399;
  text-align: center;
}

.footer-tip a {
  color: #409eff;
  text-decoration: none;
}
</style>
