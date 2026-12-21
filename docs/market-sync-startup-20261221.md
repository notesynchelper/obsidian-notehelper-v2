# 启动初始化同步记录

同步日期：2026-12-21。目标仓库：`notesynchelper/obsidian-notehelper-v2`。本轮只做本地同步与门禁，不 push、不发版、不建 Release、不改版本号。

## 基点与分支

- 市场版基点：`485b665`。
- 本地实施分支：`sync/market-3.2.18-startup-20261221`，已在本地快进合入 `main`，未 push。
- 主项目本地 main 同步源：`531754829a10152314f8c48a16ea90b68e2d48a3`。
- 同步提交包含 T2 产品改动和复检后的测试桩修复。
- 主项目 T2 的测量驱动目录没有带入市场版。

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
- 本同步记录。

## 合规边界

- 未同步 `src/updater/`、自动更新设置或主项目自更新实现。
- 未同步 `src/imageUploadRelay/` 或 Templater 插值接力。
- `getSettingDefinitions()` 仍返回 `[]`。
- manifest 的 id、name、author 和版本字段保持不变，版本仍为 `3.2.18`。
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
- [x] 三类 VIP `is-hidden` CSS 规则带元素限定。
- [x] bundle 中既有 vendor 路径的 `app.plugins` 命中未因本轮同步增加。

## G2 单测

日志：`/tmp/market-t3-v2-jest.log`。

- [x] Node 18.20.8、中文 locale、`--runInBand`：153 suites / 1995 tests 全通过。
- [x] Node 20.20.2、中文 locale、`--runInBand`：153 suites / 1995 tests 全通过。
- [x] `tests/promoQrStrip.spec.ts` 通过。
- [x] `tests/updateReminder.spec.ts` 通过。
- [x] `tests/syncNoticeUpdateReminder.spec.ts` 通过。

## G3 真机 E2E

使用市场版自己的构建产物、Obsidian 1.13.4 QA 环境和独占 QA 账号租约串行执行；测试完成后租约已归还。

- [x] 设置页可操作性、真实键入 API key、VIP 无 key 隐藏、真实 seed 拉取落盘：`pass=true`，`cleanupVerified=true`。
- [x] 弱升级提醒：提醒包含线上版本号，点击后打开 Community plugins，版本端点 HTTP 200，`artifactsUnchanged=true`。
- [x] 6 张设置页、键入页、拉取结果页和弱提醒截图已人工查看。
- [x] 主项目 `5317548` 构建上的 5 个线上账号真机用例均通过：`auto-sync-migration`、`auto-sync-trigger`、`first-sync-auto-open`、`first-sync-returning-user`、`basic-sync`。这些用例属于主项目补测，不改变市场版构建结论。

证据目录：

- `/home/work/gate/obsidian-plug/tests/real-obsidian/runs/market-wechat-note-helper-settings-input-pull-1797832984768/`
- `/home/work/gate/obsidian-plug/tests/real-obsidian/runs/market-wechat-note-helper-update-reminder-1797833028457/`

## G4 合规自检

- [x] 无自更新：无 `src/updater/`，bundle 禁词为 0，设置页没有下载更新按钮，弱提醒只跳转 Community plugins。
- [x] README 保持中英双语披露，包含账号/API key、网络域名、发送内容、VIP、无自更新、静态推广和无跨插件脚本。
- [x] 界面外零推广逻辑保持，正文写盘前剥除推广二维码，设置页 VIP 二维码使用打包内置资源。
- [x] 无跨插件调用，图床接力和 Templater 插值接力没有带入。
- [x] manifest、`minAppVersion=1.8.7`、版本文件关系和 Obsidian typings 均保持原合规状态。

## 启动专项与效果边界

- 市场版自己的构建产物在 Linux Obsidian 1.15.1 上完成小配置、125MB 配置和 3.5 秒慢同步替身测量：面板 notehelper 行分别约 14ms、26ms、14ms；慢同步仍只发起 1 次请求并正确落盘。
- Windows 125MB `data.json` 的合成复现中，面板行从 `3444/1090ms` 降到 `56/58ms`，小配置从 `57/61ms` 降到 `54/58ms`；用户机器上的长启动成因仍在排查。
- 本轮不做 bundle 或顶层求值优化。

G5 发版三步和 G6 上架后验证按本轮边界不执行。
