# 启动初始化同步记录

同步日期：2026-12-21。目标仓库：`notesynchelper/obsidian-notehelper-v2`。本轮只做本地同步与门禁，不 push、不发版、不建 Release、不改版本号。

## 基点与分支

- 市场版基点：`485b665`（本地 `main`）。
- 本地实施分支：`sync/market-3.2.18-startup-20261221`。
- 主项目本地 main 同步源：`531754829a10152314f8c48a16ea90b68e2d48a3`。
- 该提交包含 T2 产品改动 `4c63a0753eed0f9e69762fa3e62f4f837325d9bc` 与复检后的测试桩修复。
- 主项目 T2 的测量驱动目录 `tests/real-obsidian/startup-measurement/` 没有带入市场版。

## 同步范围

已手工同步以下市场版对应改动：

- `src/main.ts`
  - `onload()` 只注册 `workspace.onLayoutReady` 回调。
  - 布局完成后才开始读取配置、解析配置和注册核心组件。
  - 保留配置完成后的启动同步、定时同步、非关键功能初始化与卸载守卫。
- `tests/startupAutoSync.spec.ts`
  - 布局未就绪时缓存回调，布局就绪时统一 flush。
  - 增加断言确认布局前不会读取配置。
- `tests/redcase.localizationSyncBoundary.spec.ts`
  - `renameHandler()` 桩立即执行 `onLayoutReady`，并在 `onload()` 后 flush 微任务，覆盖 T2 复检发现的三条测试桩失败。
- `docs/market-sync-startup-20261221.md`
  - 保存本轮来源、取舍和门禁结果。

## 合规边界核对

- 未同步 `src/updater/`、自动更新设置或主项目自更新实现。
- 未同步 `src/imageUploadRelay/` 或 Templater 插值接力。
- `getSettingDefinitions()` 仍返回 `[]`。
- `manifest.json` 的 `id=wechat-note-helper`、`name=Bi Ji Tong Bu`、`version=3.2.18` 保持不变。
- `package.json`、`versions.json` 和 Obsidian typings 未改动。
- README 的账号、网络域名、收费、数据流向、无自更新、静态推广和跨插件披露内容与本轮行为一致，本轮没有新增域名或行为，因此不改 README。
- 构建生成的 `main.js` 只作门禁输入，不提交。

## G1 静态门

构建日志：`/tmp/market-t3-v2-build.log`。ESLint 日志：`/tmp/market-t3-v2-eslint.log`。

- [x] `npm run build` 通过，bundle 约 584.2 KB。
- [x] Node 20.20.2 `./node_modules/.bin/eslint .` 退出码 0，无问题输出。
- [x] 构建 bundle 禁词 `update-temp`、`performUpdate`、`app.commands`、`vault.trigger`、`layout-change`、`node:crypto`、`crypto-js`、`app.isMobile` 均为 0。
- [x] `src/` 中 `app.plugins` 和 `app.commands` 均为 0 命中。
- [x] `src/updater/` 不存在。
- [x] `src/settingsTab.ts` 中 `getSettingDefinitions(): []` 保持为空数组实现。
- [x] `styles.css` 中三类 VIP `is-hidden` 规则带元素限定。现有样式文件还保留历史重复的限定规则，未引入裸 `.is-hidden`。
- [x] bundle 中 `app.plugins` 共 5 处，均属于市场版已有 vendor 代码路径，源码本轮没有新增调用。

本机没有 Node 18 可执行文件，构建和 Jest 使用已安装的 Node 20.20.2。Node 18 专项门禁仍需在具备 Node 18 的环境补跑。

## G2 单测

日志：`/tmp/market-t3-v2-jest.log`。

- [x] Node 20.20.2、中文 locale、`--runInBand` 全量通过。
- [x] 153 suites / 1995 tests 全通过。
- [x] `tests/promoQrStrip.spec.ts` 通过。
- [x] `tests/updateReminder.spec.ts` 通过。
- [x] `tests/syncNoticeUpdateReminder.spec.ts` 通过。

## G3 / G4 状态

## 效果边界

Windows 125MB `data.json` 的合成复现中，面板行从 3444/1090ms 降到 56/58ms，小配置从 57/61ms 降到 54/58ms。用户已确认实际 `data.json` 小于 1MB，库在本地磁盘，因此本轮不能把这项改动写成解决用户约 4 秒问题。T2 的结论是异步初始化移出面板窗口的附带加固。

用户随后提供了 Windows Obsidian 1.15.1 的真实启动面板截图：总启动 16,670ms，Community plugins 14,997ms，其中「笔记同步助手 Test 3.2.18」11,813ms、「手机电脑同步 2.9.13」2,829ms，Excalidraw 139ms、BRAT 110ms、China BRAT 38ms，库 3,651 个文件、13 tabs。当前假说是「手机电脑同步」的后台启动重活占用 Windows 主线程或 IO 后，notehelper 行被面板记高。该假说仍待 t19 用占位重活插件和真实组合验证，不能写成已证实原因，也不能写成本轮已解决用户的 11.8 秒读数。用户 Windows 小配置约 4 秒的真实原因仍待分段诊断，本轮不做 bundle 或顶层求值优化。

G3 使用市场版自己的构建产物，两个真实账号用例由 t18 按租约串行执行，之后已归还账号租约：

- `run-market-settings-input-pull-screenshot.js --display=112` 通过。
  - Obsidian 1.13.4，输入控件 18 个。
  - VIP 无 key 时隐藏为 true。
  - base 审计 `items=32 controls=38 textProbed=12 failures=0`。
  - expanded 审计 `items=52 controls=69 textProbed=25 failures=0`。
  - API key 真实键入后配置值匹配，真实 seed 文章拉取成功并落盘，seed 已清理。
  - `pass=true`，`cleanupVerified=true`。
- `run-market-update-reminder-screenshot.js --display=111` 通过。
  - 提醒文案为“发现新版本 3.2.18，点击前往第三方插件页升级”。
  - 点击提醒行打开设置，激活 tab 为 `community-plugins`。
  - 线上版本端点 HTTP 200，版本为 `3.2.18`。
  - `artifactsUnchanged=true`，未下载或替换插件产物。
- 人工查看截图通过。设置页、键入后的设置页、拉取后的文章页、弱提醒状态和点击后的 Community plugins 页面均可辨认且与断言一致。`settings-page-typed.png` 截取在密钥提交后的异步加载瞬间，画面暂时显示“加载中”和二维码占位破图标，随后脚本拉取成功，`after-pull.png` 已显示实际落盘文章。
- 证据目录：
  - `/home/work/gate/obsidian-plug/tests/real-obsidian/runs/market-wechat-note-helper-settings-input-pull-1797832984768/`
  - `/home/work/gate/obsidian-plug/tests/real-obsidian/runs/market-wechat-note-helper-update-reminder-1797833028457/`

G4 代码静态自检已在本记录的合规边界核对中完成，G3 已补齐设置控件隐藏、真实键入、真实拉取、截图人工复核和弱提醒跳转。G5/G6 按本轮边界不执行。
