import { createApp } from 'vue';
import { createPinia } from 'pinia';
import { ElButton, ElCard, ElForm, ElFormItem, ElInput } from 'element-plus';
import 'element-plus/theme-chalk/base.css';
import 'element-plus/theme-chalk/el-card.css';
import 'element-plus/theme-chalk/el-form.css';
import 'element-plus/theme-chalk/el-form-item.css';
import 'element-plus/theme-chalk/el-input.css';
import 'element-plus/theme-chalk/el-button.css';
import 'element-plus/theme-chalk/el-message.css';
import './assets/styles/variables.scss';
import './assets/styles/dashboard.scss';
import './assets/styles/states.scss';
import './assets/styles/system.scss';
import App from './App.vue';
import router from './router';
import i18n from './i18n';
import { useAuthStore } from './stores/auth';

const app = createApp(App);
const pinia = createPinia();

app.use(pinia);
app.use(i18n);
app.use(ElButton);
app.use(ElCard);
app.use(ElForm);
app.use(ElFormItem);
app.use(ElInput);

// 先凭 Cookie 静默恢复登录态，再挂载路由，避免刷新页面被守卫误判为未登录
async function start() {
  await useAuthStore(pinia).bootstrap();

  app.use(router);
  app.mount('#app');
}

start();
