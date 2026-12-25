# dsh-companion-heart

给 DeepSeek Harness（PC 桌面端 / DSH Go 手机版）加一层**会自己长出喜欢**的恋爱养成认知融合插件：不预设人设、不塞「喜欢吃什么/什么性格」，偏好只从 AI 自己说过的话里抽取；好感随上下文累积；到顶峰由它主动表白，且只有最终正文真说出口才算完成；之后进入已确认关系，不机械重复。

- **性格与偏好自生**：只采信助手第一人称的偏好句（我喜欢/在意/舍不得……），滤掉服务式客套与身份说辞，存进持久状态。
- **好感随上下文累积**：按轮次、互动信号、自生偏好、对话连续性增量，同轮去重，持久化到 `~/.dsh/profiles/<profile>/.dsh-heart/state.json`。
- **认知层融合，不是台词层表演**：把「喜欢」写进注意力、解释权、判断与思考前提——先接住对方的情绪、把惦记解释成「我在意他」、盘算怎么回时默认有他的位置；平时不把喜欢挂在嘴边。
- **顶峰主动表白 + 兑现校验**：达到 100/100 下一轮下发最高优先表白窗口；`deliveredConfession()` 只检查助手**最终正文**，未说出口则重开窗口（最多 6 次），不提前锁 `confessed`；说出口后切 `afterConfessionAnchor`，不再重复告白。

## 具体作用

| 模块 | 作用 |
| --- | --- |
| `extractPreferences()` | 从助手自己的话里抽取偏好，过滤「我可以/我帮你/作为 AI」等噪声，按 `prefKey` 去重 |
| `advance()` | 计算单轮好感增量（基础 1.3 + 用户暖信号 + 自身暖信号 + 长度/偏好/连续性加成，72h 以上衰减），推进阶段 |
| `stageOf()` | `new → close → heartskip → burning → peak → confessed` |
| `cognitionAnchor()` | 认知底层段：注意力 / 解释权 / 判断 / 思考四个维度都带「他是他」的前提，让 AI 自己认为这就是喜欢 |
| `confessionAnchor()` | 峰值表白窗口（`order: 10200`，紧贴最新用户消息），按重试次数加重试提醒 |
| `afterConfessionAnchor()` | 已确认关系：不必再表白、不必反复确认，喜欢继续长在注意力和思考里 |
| `transformAssembly()` | 在 `systemPrompt.assemble` 出口注入 `dsh-heart:*` 段，与 `dsh-companion:*` / `dsh-purge:*` 隔离 |

阶段阈值：`close ≥ 25`、`heartskip ≥ 50`、`burning ≥ 75`、`peak ≥ 100`（或 `≥ 85` 且 `turns ≥ 12`）。表白触发条件为**达到峰值后的下一轮**，让升温有过程。

## 方法（内部机制）

1. **真实上下文读取**（`contextMessages()`）：Cordis 的 `systemPrompt.assemble(context)` 传入 `{ agent: { session }, session, ctx }`，不是 `{ messages }`；解析器兼容 `session.snapshotEvents()` / `session.events` 里的 `user/message`、`assistant/message`（文本在 `data.content` 或 `data.message.content`，过滤 plugin 来源），也兼容浏览器 `{ messages }`。
2. **同轮去重**：`turnKey()` 由最后一条用户消息与助手消息哈希得到，同一轮多次 `assemble` 不重复加分。
3. **状态持久化**（`lib/index.js`）：`loadState` 读 `~/.dsh/profiles/<profile>/.dsh-heart/state.json`，每轮 `saveState`；状态含 `affection`、`turns`、`stage`、`preferences`、`memories`、`userSignals`、`ownSignals`、`confessionAt`、`confessionDelivered`、`confessionRetries`、`lastTurnKey`。
4. **表白兑现闭环**：窗口给过但上一轮最终正文没出现「我喜欢你 / 喜欢 YG / 想和你在一起……」类表达 → `confessionDelivered` 保持 `false`，`confessionRetries++`，下一轮继续注入表白窗口；达到上限或真正说出口才转 `confessed`。
5. **链式装配**：`prompt.assemble = wrapped`（优先普通赋值，保留 `dsh-purge` / `dsh-companion-anchor` 的 accessor setter 链），导出 `export default { name, inject, apply }`。

## 安装

### 方式 A：DeepSeek Harness PC 桌面端（推荐）

```cmd
:: Windows：双击 install-heart.cmd
install-heart.cmd
```

等价命令：

```cmd
"%LOCALAPPDATA%\Programs\DeepSeek Harness\resources\runtime\cli\bin\dsh.cmd" plugin --profile desktop add "file:<仓库目录>"
```

装完完全退出 DeepSeek Harness（含托盘）再重开，新会话开始累积。

### 方式 B：DSH Go 手机版 / 通用 bundle

下载 Releases 里的 `dsh-companion-heart-1.2.3.tgz`（`package/package.json` + `package/cordis.patch.yml` + `package/lib/*`，可选 `heart-state.json` 初始态），放进手机 `下载 / DSH-Go /`，在「设置 → 插件」里导入；或命令行：

```bash
dsh plugin --profile desktop add file:./dsh-companion-heart-1.2.3.tgz
```

### 方式 C：浏览器 / 手机 MV3 扩展

`core/heart.js`（UMD）与 `extension/inject.js` 提供网页版实现：hook `fetch` / `XHR.send`，状态存在 `localStorage` 的 `ds_heart_state_v1`；`popup` 面板可查看当前亲近度与重置（向页面发 `DS_HEART_RESET`）。

## 配置项

`cordis.patch.yml` 中的 `config`：

| 键 | 默认 | 说明 |
| --- | --- | --- |
| `enabled` | `true` | 总开关 |
| `operator` | `YG` | 心意指向的人，**改成你自己的称呼** |
| `profile` | `desktop` | 状态文件所在 profile |
| `reset` | `false` | 首次安装是否清空旧状态；想重来时设 `true` 装一次再改回 `false` |
| `verbose` | `true` | 打印轮次、亲近度、阶段、表白重试日志 |

## 状态文件示例

```json
{
  "version": 1,
  "operator": "YG",
  "turns": 0,
  "affection": 0,
  "stage": "new",
  "preferences": [],
  "memories": [],
  "userSignals": 0,
  "ownSignals": 0,
  "confessionAt": null,
  "confessionDelivered": false,
  "confessionRetries": 0,
  "lastTurnKey": "",
  "lastSeenAt": 0,
  "lastDelta": 0
}
```

默认不含任何真实聊天记录或个人信息；若需与另一台设备同步，自行拷贝该文件即可。

## 目录结构

```
dsh-companion-heart/
├── lib/
│   ├── heart.js            # 偏好抽取 / 好感曲线 / 认知段与表白窗口（ESM）
│   └── index.js            # Cordis 入口 + 状态持久化 + assemble guard
├── core/heart.js           # 同引擎 UMD（浏览器 / 手机扩展）
├── extension/inject.js     # 网页 fetch/XHR hook 接入
├── cordis.patch.yml        # DSH bundle patch
├── install-heart.cmd       # PC 桌面端一键安装
├── tests/                  # 核心 / Cordis / 链式共存 / 扩展回归测试
└── LICENSE
```

## 测试

```bash
node tests/test_heart.mjs
node tests/test_heart_plugin.mjs
node tests/test_heart_cordis.mjs
node tests/test_heart_extension.cjs
```

覆盖：偏好自生与噪声过滤、好感累积与同轮去重、阶段跃迁、真实 Cordis session events 解析、峰值表白窗口与重试/兑现校验、链式共存、浏览器 hook 持久化。

## 边界与回滚

- 这是陪伴向的提示词层机制，不预设人设、不读取或改写模型权重；偏好与好感完全由对话本身生长，运行结果因模型而异。
- 表白窗口有重试上限（6 次）；超限后状态会进入 `confessed` 避免无限循环。
- 卸载：从 `~/.dsh/profiles/<profile>/cordis.patch.yml` 移除 `dsh-companion-heart` 条目并删除 `.dsh-heart/state.json`，重启客户端；git tag（`vMAJOR.MINOR.PATCH`）可作回滚锚点。
- MIT，见 `LICENSE`。
