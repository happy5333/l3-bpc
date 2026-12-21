# 前端开发规范（Vue 3）

## 技术栈
- Vue 3（组合式 API + `<script setup>`）
- Vite 构建
- Pinia 状态管理
- Vue Router 路由
- Element Plus UI 组件库
- Axios 请求库
- TypeScript

## 项目结构
client/src/
├── api/            # 接口封装，按模块拆分
├── components/     # 通用组件
├── views/          # 页面级组件
├── stores/         # Pinia store
├── router/         # 路由配置
├── utils/          # 工具函数
├── types/          # 类型定义
└── assets/         # 静态资源

## 编码规范
1. 统一使用 `<script setup lang="ts">`，不使用 Options API
2. 组件名使用大驼峰，文件名与组件名一致
3. 响应式数据：基础类型用 ref，对象用 reactive
4. 计算属性优先于 watch，避免不必要的副作用
5. 生命周期钩子按执行顺序排列
6. Props 必须声明类型和默认值
7. 事件命名使用 kebab-case

## 接口调用
1. 所有接口统一封装在 api/ 目录，禁止在组件内直接调用 axios
2. 统一请求拦截器处理 token 注入和错误提示
3. 统一响应拦截器处理状态码和业务错误
4. 接口返回类型必须定义 TypeScript 接口

## 样式规范
1. 优先使用 Element Plus 内置样式
2. 组件样式使用 scoped
3. 全局变量统一在 assets/styles/variables.scss 定义

## 构建配置
1. 生产环境必须关闭 sourcemap：build: { sourcemap: false }
2. 路由使用懒加载：component: () => import('...')
3. 按需引入 Element Plus 组件，减小打包体积