<script setup lang="ts">
import { onMounted, reactive, ref } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { ElMessage, type FormInstance, type FormRules } from 'element-plus';
import { resetPassword, verifyResetToken } from '@/api/auth';
import { validatePassword } from '@/utils/form-validation';

type PageState = 'checking' | 'invalid' | 'valid' | 'success';

const route = useRoute();
const router = useRouter();

// 令牌只从 URL 读取，不写入任何持久化存储
const token = ref(typeof route.query.token === 'string' ? route.query.token : '');
const state = ref<PageState>(token.value ? 'checking' : 'invalid');
const loading = ref(false);
const formRef = ref<FormInstance>();

const form = reactive({
  password: '',
  confirmPassword: '',
});

const withinBcryptLimit = (value: string) => new TextEncoder().encode(value).length <= 72;

const rules: FormRules = {
  password: [
    { required: true, message: '请输入新密码', trigger: 'blur' },
    {
      validator: (_rule, value: string, callback: (error?: string | Error) => void) => {
        if (!value) {
          callback();
          return;
        }
        if (!withinBcryptLimit(value)) {
          callback(new Error('密码 UTF-8 长度不能超过 72 字节'));
          return;
        }
        if (!validatePassword(value)) {
          callback(new Error('密码需为 8-64 位且包含字母和数字'));
          return;
        }
        callback();
      },
      trigger: 'blur',
    },
  ],
  confirmPassword: [
    { required: true, message: '请再次输入新密码', trigger: 'blur' },
    {
      validator: (_rule, value: string, callback: (error?: string | Error) => void) => {
        if (value !== form.password) {
          callback(new Error('两次输入的密码不一致'));
          return;
        }
        callback();
      },
      trigger: 'blur',
    },
  ],
};

function markInvalid() {
  state.value = 'invalid';
  token.value = '';
}

onMounted(async () => {
  if (!token.value) return;

  try {
    const result = await verifyResetToken(token.value);
    state.value = result.valid ? 'valid' : 'invalid';
    if (!result.valid) token.value = '';
  } catch {
    // 网络异常或令牌失效统一按失效处理，不弹全局提示
    markInvalid();
  }
});

async function onSubmit() {
  if (!formRef.value || loading.value) return;

  const valid = await formRef.value.validate().catch(() => false);
  if (!valid) return;

  loading.value = true;

  try {
    await resetPassword({ token: token.value, password: form.password });

    state.value = 'success';
    // 清空表单与令牌变量，地址栏中的 ?token= 由 replace 一并清除
    form.password = '';
    form.confirmPassword = '';
    token.value = '';

    ElMessage.success('密码已重置，请使用新密码登录');
    await router.replace({ name: 'login' });
  } catch (error) {
    const apiError = error as { code?: number };
    if (apiError.code === 1020) {
      markInvalid();
    }
  } finally {
    loading.value = false;
  }
}
</script>

<template>
  <div class="page">
    <el-card class="card">
      <template #header>
        <h2 class="card-title">重置密码</h2>
      </template>

      <p v-if="state === 'checking'" class="tip">正在校验重置链接…</p>

      <template v-else-if="state === 'invalid'">
        <p class="tip">重置链接无效或已过期，请重新申请。</p>

        <router-link to="/forgot-password" class="block-link">
          <el-button type="primary" class="submit-button">重新申请</el-button>
        </router-link>
      </template>

      <template v-else-if="state === 'success'">
        <p class="tip">密码已重置，请使用新密码登录。</p>

        <router-link to="/login" class="block-link">
          <el-button type="primary" class="submit-button">去登录</el-button>
        </router-link>
      </template>

      <el-form
        v-else
        ref="formRef"
        :model="form"
        :rules="rules"
        label-position="top"
        @submit.prevent="onSubmit"
      >
        <el-form-item label="新密码" prop="password">
          <el-input
            v-model="form.password"
            type="password"
            placeholder="8-64 位，包含字母和数字"
            autocomplete="new-password"
            show-password
          />
        </el-form-item>

        <el-form-item label="确认新密码" prop="confirmPassword">
          <el-input
            v-model="form.confirmPassword"
            type="password"
            placeholder="请再次输入新密码"
            autocomplete="new-password"
            show-password
            @keyup.enter="onSubmit"
          />
        </el-form-item>

        <el-button type="primary" native-type="submit" :loading="loading" class="submit-button">
          重置密码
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

.block-link {
  display: block;
  text-decoration: none;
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
