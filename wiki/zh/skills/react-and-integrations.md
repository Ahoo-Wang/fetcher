---
next: false
title: React 与集成
description: React 与集成 — Fetcher agent workflows
pageClass: skills-page
---

# React 与集成

从任务的输入和输出选择 Skill；同一应用可以组合多个包，但每次修改保持明确的职责边界。

| 任务           | Skill                                                                                                        | API 参考                             |
| -------------- | ------------------------------------------------------------------------------------------------------------ | ------------------------------------ |
| React 请求状态 | [`$fetcher-react-hooks`](https://github.com/Ahoo-Wang/fetcher/blob/main/skills/fetcher-react-hooks/SKILL.md) | [react](../reference/react/index.md) |

基于 Fetcher 构建的外部生态包在各自仓库维护：见 [Wow 集成](../guides/integrations/wow.md)（`@ahoo-wang/wow-client`、`@ahoo-wang/wow-react`、`@ahoo-wang/wow-generator`、`@ahoo-wang/wow-view-engine`）与 [CoSec 迁移](../guides/integrations/cosec.md)（`@ahoo-wang/cosec-fetcher`、`@ahoo-wang/cosec-react`）。

## 提供这些上下文

组件拥有的状态、受控查询触发条件、API 客户端、防抖与取消边界、存储与事件生命周期、认证/租户上下文以及失败界面。

## 验收结果

检查实际公开导入、完整示例、失败与清理路径。根据变更运行对应包测试与 Storybook 检查；涉及组件交互时在浏览器检查。不要将类型检查成功当作服务端协议兼容的证明。

[安装与完整目录](./index.md)
