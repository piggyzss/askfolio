# 手机桌面小组件（以后做）

> 状态：⬜ 没做。2026-11-25 讨论移动端还缺什么时提的，作者说「暂时不做，记下来以后做」。

## 是什么

iPhone / 安卓桌面上的一个小方块，不用打开 App 就能看到「接下来练哪一节」：

```
+---------------------------+
|  Folio   Next up          |
|  Light reactions          |
|  Biology notes · 2/9 known|
|              [ Practice ] |
+---------------------------+
```

点一下直接进那一节的练习（`askfolio://practice?...`，App 里已经有做题页 `app/practice.tsx`）。

## 为什么先不做

- 我们的定位不是「每天打卡」（同一次讨论里，每日提醒和连续天数也决定不做），小组件的价值主要在「提醒你回来」，和定位有点冲突，先放着。
- 工作量大：iOS 小组件是一个单独的原生扩展（WidgetKit，用 SwiftUI 写），不能用 React Native 画；要和 App 共享数据（App Group），还要单独的打包配置。安卓也是另一套（Glance / RemoteViews）。

## 以后做的话

- 数据：App 每次拉到学习总览（`features/libraries/store.ts`）时，把「下一节」写进 App Group 共享的存储，小组件只读它，不自己联网。
- 有现成的 Expo 社区方案可以先调研（比如用 config plugin 加 WidgetKit 扩展），到时候再确认和当时的 Expo SDK 兼容。
- 设计：沿用手机端「彩色方块 + Folio」的样子（样式规范 12.5），小组件里不放会变的动画。
