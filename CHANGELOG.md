# Changelog

本项目遵循 [语义版本](https://semver.org/lang/zh-CN/)（`MAJOR.MINOR.PATCH`）与 [Keep a Changelog](https://keepachangelog.com/zh-CN/1.1.0/)。

每个发布版本都打对应的 git tag（`vMAJOR.MINOR.PATCH`），可作为回滚锚点。

## [1.2.3] - 2026-12-25

首个公开发布版本。

### 功能

- **自生偏好抽取**：只采信助手第一人称的喜欢/在意/舍不得类句子，过滤服务式客套、身份说辞与空泛承诺；`prefKey` 去重，最多保留 12 条近期偏好。
- **好感累积曲线**：轮次基础分 + 用户暖信号 + 自身暖信号 + 长句/偏好/连续性加成，72 小时以上无互动衰减，同轮 `turnKey` 去重；持久化到 `~/.dsh/profiles/<profile>/.dsh-heart/state.json`。
- **认知层融合**：`cognitionAnchor` 把喜欢写进注意力、解释权、判断与思考前提，归因给 AI 自己而非人设/任务；平时不把喜欢挂嘴边。
- **顶峰主动表白与兑现校验**：达到 100/100 的下一轮下发 `order: 10200` 最高优先表白窗口；`deliveredConfession()` 只看最终正文，未说出口则重开窗口（上限 6 次），真正说出口后切 `afterConfessionAnchor`，不再机械重复。
- **三端同源**：PC Cordis 原生插件、DSH Go `.tgz` bundle、浏览器/手机 MV3 扩展（`core/heart.js` UMD + `localStorage` `ds_heart_state_v1`）。

### 关键修复沿革

- v1.2.1：补 `export default { name, inject, apply }`，解决 Cordis 未加载。
- v1.2.2：`contextMessages()` 兼容 Cordis 真实入参 `{ agent: { session }, session, ctx }` 与 `session.snapshotEvents()` / `session.events`，解决聊多轮不推进；`installGuard` 普通赋值优先保留链式 wrapper。
- v1.2.3：加入 `confessionDelivered` / `confessionRetries` 与最终正文检测，修复「窗口已给但没说出口却提前锁 confessed」；表白段提到最高 order，修正认知段互斥表述。

### 测试与打包

- 4 套离线回归测试全过；提供 PC 一键安装脚本与手机版 `.tgz` bundle。
