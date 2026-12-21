import 'vue-router';

declare module 'vue-router' {
  interface RouteMeta {
    /** 需要登录（父级 Layout 路由统一设置，子路由继承） */
    requiresAuth?: boolean;
    /** 仅未登录可访问（登录/注册） */
    guestOnly?: boolean;
    /** 应用级页签标识，与 config/navigation.ts 的 key 对应 */
    tabKey?: string;
    /** 页签标题 / 面包屑末级文案的 i18n key */
    titleKey?: string;
    /** 占位页图标 */
    iconKey?: string;
    /** 不生成应用级页签（如详情页） */
    noTab?: boolean;
    /** 进入页面需要的操作权限码（L3-BPC-SPEC-004 附录 A） */
    permission?: string;
  }
}
