export function createPermissionCatalogService({ permissionCatalogRepository }) {
  return {
    // 目录只返回启用项，按模块 → 菜单 → 操作/字段三级组装（L3-BPC-SPEC-005 §7.2）
    async getCatalog(tenantId) {
      const [modules, menus, actions, fields] = await Promise.all([
        permissionCatalogRepository.listModules(tenantId),
        permissionCatalogRepository.listMenus(tenantId),
        permissionCatalogRepository.listActions(tenantId),
        permissionCatalogRepository.listFields(tenantId),
      ]);

      const actionsByMenu = new Map();
      for (const action of actions.filter((item) => item.isEnabled)) {
        const list = actionsByMenu.get(action.menuId) ?? [];
        list.push({ code: action.code, nameKey: action.nameKey, sortOrder: action.sortOrder });
        actionsByMenu.set(action.menuId, list);
      }

      const fieldsByMenu = new Map();
      for (const field of fields.filter((item) => item.isEnabled)) {
        const list = fieldsByMenu.get(field.menuId) ?? [];
        list.push({ code: field.code, nameKey: field.nameKey, sortOrder: field.sortOrder });
        fieldsByMenu.set(field.menuId, list);
      }

      const menusByModule = new Map();
      for (const menu of menus.filter((item) => item.isEnabled)) {
        const list = menusByModule.get(menu.moduleId) ?? [];
        list.push({
          code: menu.code,
          nameKey: menu.nameKey,
          sortOrder: menu.sortOrder,
          actions: actionsByMenu.get(menu.id) ?? [],
          fields: fieldsByMenu.get(menu.id) ?? [],
        });
        menusByModule.set(menu.moduleId, list);
      }

      return {
        modules: modules
          .filter((module) => module.isEnabled)
          .map((module) => ({
            code: module.code,
            nameKey: module.nameKey,
            menus: sortByOrder(menusByModule.get(module.id) ?? []).map((menu) => ({
              code: menu.code,
              nameKey: menu.nameKey,
              actions: sortByOrder(menu.actions).map(toCodeNameKey),
              fields: sortByOrder(menu.fields).map(toCodeNameKey),
            })),
          })),
      };
    },
  };
}

function toCodeNameKey({ code, nameKey }) {
  return { code, nameKey };
}

function sortByOrder(list) {
  return [...list].sort((a, b) => a.sortOrder - b.sortOrder || a.code.localeCompare(b.code));
}
