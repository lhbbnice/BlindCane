# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## 项目概述

BlindStick（导盲杖）— 面向视障用户的健康监测与导航辅助微信小程序。通过华为云 IoT 平台获取可穿戴设备传感器数据（体温、湿度、心率、血氧、GPS），结合腾讯地图实现校园导航，并提供 AI 健康分析功能。

## 开发环境

原生微信小程序，无 npm/Node.js 依赖，无 CLI 构建系统。

- **开发工具**：微信开发者工具（导入仓库根目录）
- **编译**：工具内"编译"按钮
- **真机测试**：工具内"预览"
- **发布**：工具内"上传"
- **基础库版本**：3.8.10

无自动化测试框架，变更后需在开发者工具中手动验证。

## 架构

```
pages/           → UI 层（WXML + WXSS + JS）
utils/           → 业务逻辑与服务层
components/      → 可复用组件（info-row, status-pill）
server/          → 后端网关（iotda-gateway）
```

### 核心服务模块（utils/）

| 模块 | 职责 |
|------|------|
| tokenService | 华为 IAM 认证（token 获取与缓存） |
| deviceShadowService | 查询 IoT 设备影子（实时传感器数据） |
| deviceCommandService | 向设备下发控制命令 |
| aiHealthService | AI 健康分析 |
| tencentMapService | 腾讯地图路线规划 |
| coordinateTranslator | 坐标系转换（WGS84 ↔ GCJ02） |
| currentLocationService | 微信 GPS 定位封装 |
| campusLocationService | 校园地标数据库 |
| deviceNavigation/ | 转弯提示与逐步导航 |
| constants/ | 各功能模块配置常量 |

### 页面

- `Huawei_IOT`：监护主页（设备数据展示）
- `navigation/`：GPS 导航与地图
- `health/`：健康追踪与 AI 分析
- `mine/`：个人中心（占位）

## 代码风格

- 缩进：4 空格
- 页面模式：`Page({ data: {} })` + `this.setData()`
- 网络请求：`wx.request()` 配合 `success/fail/complete` 回调
- 样式：`rpx` 单位 + `flex` 布局，卡片式设计
- 文件命名：保持现有风格（`Huawei_IOT.*` 不改名，目录名小写）

## 提交规范

- 格式：`feat: 增加 GPS 刷新重试逻辑`
- 每次提交聚焦一个功能点或修复点
- PR 包含：变更说明、影响页面、手动测试结果
- 大改完成后推送到 `AppletOfWeChat` 版本分支

## 安全注意

华为云凭证硬编码在 `utils/huaweiConfig.js`。不要在新文件中扩散敏感信息，修改凭证时在评审说明中标注。
