# ADR-0002 界面采用 Vue 3 + Naive UI，重新设计而非复刻

- 状态：已接受
- 日期：2026-11-24
- 决策者：项目所有者

## 背景

原网页端技术栈为 Vue 2.6、Element UI 2.15、vue-router 2（hash 模式）、Vuex 2，外观上套了一层 Minecraft 暗色皮肤（见 [信息架构 §1](../../ui/information-architecture.md#1-原站结构)）。项目所有者明确要求：**目标不是完全复刻原 UI，而是在原设计基础上重新设计。**

## 备选

1. **Vue 3 + Element Plus**：与原站组件语义最接近，复刻最快。
2. **Vue 3 + Naive UI**：TypeScript 原生，主题覆盖（`themeOverrides`）粒度细，暗色主题和桌面感更好。
3. **React 19 + shadcn/ui + Tailwind**：定制自由度最高，但工作量最大，且与原站业务逻辑映射最远。

## 决策

采用 Vue 3（`<script setup>` + Composition API）+ Naive UI + Pinia + Vue Router（hash 历史）。

- 原站的业务规则（字段、校验、状态与动作对应关系）照搬。
- 视觉和信息架构重新设计，方向经 UI 预览稿评审确定，见 [ADR-0007](0007-ui-direction-v2.md)。

## 后果

- 原站页面结构仍可按路由逐页对照，但组件需要重新映射，不能 1:1 搬运。
- 主题 token 统一收敛到 `apps/desktop/src/renderer/src/theme/`，禁止在组件里硬编码颜色。
