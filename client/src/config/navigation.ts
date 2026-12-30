import type { IconName } from '@/components/icons';

export interface NavItem {
  /** 与路由 meta.tabKey 一致 */
  key: string;
  titleKey: string;
  icon: IconName;
  /** 叶子节点必填；分组节点留空 */
  path?: string;
  /** 需要的操作权限码（L3-BPC-SPEC-004 附录 A）；缺省表示登录即可见 */
  permission?: string;
  children?: NavItem[];
}

/**
 * 侧边栏导航（工作台 + 5 个占位模块 + 系统管理分组）
 * 页签由路由驱动，点击菜单 = 打开/激活对应页签。
 */
export const NAV_ITEMS: NavItem[] = [
  { key: 'dashboard', titleKey: 'dashboard.sidebar.dashboard', icon: 'dashboard', path: '/dashboard' },
  { key: 'budget', titleKey: 'dashboard.sidebar.budget', icon: 'edit', path: '/placeholder/budget' },
  {
    key: 'approval',
    titleKey: 'dashboard.sidebar.approvalCenter',
    icon: 'check',
    path: '/placeholder/approval-center',
  },
  {
    key: 'actual',
    titleKey: 'dashboard.sidebar.budgetVsActual',
    icon: 'trend',
    path: '/placeholder/budget-vs-actual',
  },
  {
    key: 'consolidation',
    titleKey: 'dashboard.sidebar.consolidation',
    icon: 'grid',
    path: '/placeholder/consolidation',
  },
  {
    key: 'masterdata',
    titleKey: 'dashboard.sidebar.masterData',
    icon: 'settings',
    children: [
      {
        key: 'master-line-templates',
        titleKey: 'master.nav.lineTemplates',
        icon: 'settings',
        path: '/master/line-templates',
        permission: 'lineTemplate:read',
      },
      {
        key: 'master-sub-items',
        titleKey: 'master.nav.subItems',
        icon: 'settings',
        path: '/master/sub-items',
        permission: 'subItem:read',
      },
      {
        key: 'master-dimensions',
        titleKey: 'master.nav.dimensions',
        icon: 'settings',
        path: '/master/dimensions',
        permission: 'dimension:read',
      },
    ],
  },
  {
    key: 'system',
    titleKey: 'system.nav.group',
    icon: 'shield',
    children: [
      {
        key: 'system-users',
        titleKey: 'system.nav.users',
        icon: 'users',
        path: '/system/users',
        permission: 'user:read',
      },
      {
        key: 'system-roles',
        titleKey: 'system.nav.roles',
        icon: 'key',
        path: '/system/roles',
        permission: 'role:read',
      },
      {
        key: 'system-orgs',
        titleKey: 'system.nav.organizations',
        icon: 'org',
        path: '/system/organizations',
        permission: 'org:read',
      },
      {
        key: 'system-cycles',
        titleKey: 'system.nav.cycles',
        icon: 'calendar',
        path: '/system/budget-cycles',
        permission: 'cycle:read',
      },
    ],
  },
];

/** 按权限过滤导航，分组无可见子项时整体隐藏 */
export function visibleNavItems(
  items: NavItem[],
  hasPermission: (code: string) => boolean,
): NavItem[] {
  return items.reduce<NavItem[]>((acc, item) => {
    if (item.children) {
      const children = visibleNavItems(item.children, hasPermission);
      if (children.length > 0) acc.push({ ...item, children });
      return acc;
    }

    if (!item.permission || hasPermission(item.permission)) acc.push(item);

    return acc;
  }, []);
}

/** 展开所有叶子路径的父级 key */
export function groupKeysOf(items: NavItem[]): string[] {
  return items.filter((item) => item.children?.length).map((item) => item.key);
}
