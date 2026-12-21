// 多租户接缝：本期所有租户均视为已开通全部模块，接入运营平台后改为读订阅数据
export function createEntitlementService() {
  return {
    async isModuleEnabled(_tenantId, _moduleCode) {
      return true;
    },

    async listEnabledModules(_tenantId) {
      return ['system.manage'];
    },
  };
}
