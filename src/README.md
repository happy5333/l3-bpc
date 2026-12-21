# 源码目录（src）

本项目采用前后端分离工程，实际业务代码位于：

- `server/src/`：后端源码，按 `routes → controllers → services → repositories → models` 分层
- `client/src/`：前端源码，按 `api / components / views / stores / router` 组织

本目录保留给**跨端共享代码与类型定义**（如接口 DTO、枚举常量），当前暂无共享内容。新增共享代码时，不得反向依赖 `server` 或 `client` 的业务模块。
