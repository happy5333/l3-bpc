export const LIFECYCLE_EVENT = {
  USER_CREATED: 'user.created',
  USER_DISABLED: 'user.disabled',
  USER_ROLES_CHANGED: 'user.roles.changed',
  ROLE_CONFIG_CHANGED: 'role.config.changed',
  ROLE_DISABLED: 'role.disabled',
  CYCLES_CHANGED: 'budget-cycle.changed',
};

// 多租户接缝：本期只记录结构化日志，接入运营平台后替换为消息投递
export function createLifecycleEventService({ logger }) {
  return {
    publish(name, payload) {
      logger.info({ event: name, ...payload }, '生命周期事件');
    },
  };
}
