# 启动初始化同步记录

同步日期：2026-12-21。目标仓库：`notesynchelper/obsidian-notehelper-v2`。本轮只做本地同步与门禁，不 push、不发版、不建 Release、不改版本号。

## 基点与分支

- 市场版基点：`485b665`（本地 `main`）。
- 本地实施分支：`sync/market-3.2.18-startup-20261221`。
- 主项目 T2 产品来源：`4c63a0753eed0f9e69762fa3e62f4f837325d9bc`。
- T2 复检后测试桩修复来源：`531754829a10152314f8c48a16ea90b68e2d48a3`。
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

G3 使用市场版自己的构建产物，待独占 QA 账号租约后运行：

- `run-market-settings-input-pull-screenshot.js --display=112`
- `run-market-update-reminder-screenshot.js --display=111`
- 逐张人工查看 `settings-page.png`、`settings-page-expanded.png`、`after-pull.png`

G4 代码静态自检已在本记录的合规边界核对中完成，真机相关的设置控件隐藏、真实键入、真实拉取和弱提醒跳转仍以 G3 结果为准。G5/G6 按本轮边界不执行。
