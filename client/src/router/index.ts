import { createRouter, createWebHistory, type RouteRecordRaw } from 'vue-router';
import { useAuthStore } from '@/stores/auth';
import { useAppTabsStore } from '@/stores/app-tabs';
import { usePermissionStore } from '@/stores/permission';

/** 本期 5 个占位模块 + 系统公告（公告仅由快捷入口/动态进入，不占侧边栏） */
const placeholderRoutes: RouteRecordRaw[] = [
  {
    path: 'placeholder/budget',
    name: 'placeholder-budget',
    component: () => import('@/views/PlaceholderView.vue'),
    meta: { tabKey: 'budget', titleKey: 'dashboard.pages.budget', iconKey: 'edit' },
  },
  {
    path: 'placeholder/approval-center',
    name: 'placeholder-approval-center',
    component: () => import('@/views/PlaceholderView.vue'),
    meta: { tabKey: 'approval', titleKey: 'dashboard.pages.approval', iconKey: 'check' },
  },
  {
    path: 'placeholder/budget-vs-actual',
    name: 'placeholder-budget-vs-actual',
    component: () => import('@/views/PlaceholderView.vue'),
    meta: { tabKey: 'actual', titleKey: 'dashboard.pages.actual', iconKey: 'trend' },
  },
  {
    path: 'placeholder/consolidation',
    name: 'placeholder-consolidation',
    component: () => import('@/views/PlaceholderView.vue'),
    meta: { tabKey: 'consolidation', titleKey: 'dashboard.pages.consolidation', iconKey: 'grid' },
  },
  {
    path: 'placeholder/master-data',
    name: 'placeholder-master-data',
    component: () => import('@/views/PlaceholderView.vue'),
    meta: { tabKey: 'masterdata', titleKey: 'dashboard.pages.masterdata', iconKey: 'settings' },
  },
  {
    path: 'placeholder/announcement/:id?',
    name: 'placeholder-announcement',
    component: () => import('@/views/PlaceholderView.vue'),
    meta: { tabKey: 'announcement', titleKey: 'dashboard.pages.announcement', iconKey: 'bell' },
  },
  {
    path: 'placeholder/todo/:id',
    name: 'placeholder-todo',
    component: () => import('@/views/PlaceholderView.vue'),
    meta: { titleKey: 'dashboard.todo.title', iconKey: 'inbox', noTab: true },
  },
  {
    path: 'placeholder/todo-center',
    name: 'placeholder-todo-center',
    component: () => import('@/views/PlaceholderView.vue'),
    meta: { titleKey: 'dashboard.todo.title', iconKey: 'inbox', noTab: true },
  },
];

const routes: RouteRecordRaw[] = [
  {
    path: '/register',
    name: 'register',
    component: () => import('@/views/RegisterView.vue'),
    meta: { guestOnly: true },
  },
  {
    path: '/login',
    name: 'login',
    component: () => import('@/views/LoginView.vue'),
    meta: { guestOnly: true },
  },
  {
    path: '/forgot-password',
    name: 'forgot-password',
    component: () => import('@/views/ForgotPasswordView.vue'),
    meta: { guestOnly: true },
  },
  {
    path: '/reset-password',
    name: 'reset-password',
    component: () => import('@/views/ResetPasswordView.vue'),
    meta: { guestOnly: true },
  },
  {
    path: '/forbidden',
    name: 'forbidden',
    component: () => import('@/views/system/ForbiddenView.vue'),
    meta: { requiresAuth: true, noTab: true },
  },
  {
    path: '/profile',
    name: 'profile',
    component: () => import('@/views/ProfileView.vue'),
    meta: { requiresAuth: true },
  },
  {
    path: '/',
    component: () => import('@/views/layout/DashboardLayout.vue'),
    redirect: '/dashboard',
    meta: { requiresAuth: true },
    children: [
      {
        path: 'dashboard',
        name: 'dashboard',
        component: () => import('@/views/DashboardView.vue'),
        meta: { tabKey: 'dashboard', titleKey: 'dashboard.pages.dashboard' },
      },
      {
        path: 'system/users',
        name: 'system-users',
        component: () => import('@/views/system/UserListView.vue'),
        meta: {
          tabKey: 'system-users',
          titleKey: 'system.nav.users',
          iconKey: 'users',
          permission: 'user:read',
        },
      },
      {
        path: 'system/roles',
        name: 'system-roles',
        component: () => import('@/views/system/RoleListView.vue'),
        meta: {
          tabKey: 'system-roles',
          titleKey: 'system.nav.roles',
          iconKey: 'key',
          permission: 'role:read',
        },
      },
      {
        path: 'system/organizations',
        name: 'system-organizations',
        component: () => import('@/views/system/OrganizationView.vue'),
        meta: {
          tabKey: 'system-orgs',
          titleKey: 'system.nav.organizations',
          iconKey: 'org',
          permission: 'org:read',
        },
      },
      {
        path: 'system/budget-cycles',
        name: 'system-budget-cycles',
        component: () => import('@/views/system/BudgetCycleView.vue'),
        meta: {
          tabKey: 'system-cycles',
          titleKey: 'system.nav.cycles',
          iconKey: 'calendar',
          permission: 'cycle:read',
        },
      },
      {
        path: 'master/line-templates',
        name: 'master-line-templates',
        component: () => import('@/views/system/LineTemplatesView.vue'),
        meta: {
          tabKey: 'master-line-templates',
          titleKey: 'master.nav.lineTemplates',
          iconKey: 'settings',
          permission: 'lineTemplate:read',
        },
      },
      {
        path: 'master/sub-items',
        name: 'master-sub-items',
        component: () => import('@/views/system/SubItemsView.vue'),
        meta: {
          tabKey: 'master-sub-items',
          titleKey: 'master.nav.subItems',
          iconKey: 'settings',
          permission: 'subItem:read',
        },
      },
      {
        path: 'master/dimensions',
        name: 'master-dimensions',
        component: () => import('@/views/system/DimensionsView.vue'),
        meta: {
          tabKey: 'master-dimensions',
          titleKey: 'master.nav.dimensions',
          iconKey: 'settings',
          permission: 'dimension:read',
        },
      },
      ...placeholderRoutes,
    ],
  },
  { path: '/:pathMatch(.*)*', redirect: '/dashboard' },
];

const router = createRouter({
  history: createWebHistory(),
  routes,
});

router.beforeEach(async (to) => {
  const auth = useAuthStore();

  if (to.meta.requiresAuth && !auth.isAuthenticated) {
    return { name: 'login', query: { redirect: to.fullPath } };
  }

  if (to.meta.guestOnly && auth.isAuthenticated) {
    return { name: 'dashboard' };
  }

  // 登录后先加载个人资料与有效权限（有缓存只请求一次），侧边栏按权限显示菜单
  if (to.meta.requiresAuth && auth.isAuthenticated) {
    try {
      await auth.loadProfile();
    } catch {
      return { name: 'login', query: { redirect: to.fullPath } };
    }
  }

  // 需要操作权限的页面：权限已加载后再判定是否放行
  if (to.meta.permission && auth.isAuthenticated) {
    if (!usePermissionStore().has(to.meta.permission)) {
      return { name: 'forbidden' };
    }
  }

  return true;
});

// 路由驱动应用级页签：进入页面即新增（已存在则激活），详情页不生成页签
router.afterEach((to) => {
  const { tabKey, titleKey, noTab } = to.meta;
  if (noTab || !tabKey) return;

  useAppTabsStore().syncFromRoute({
    key: tabKey,
    path: to.path,
    titleKey: titleKey ?? tabKey,
    closable: tabKey !== 'dashboard',
  });
});

export default router;
