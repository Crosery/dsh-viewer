# Harness 版本兼容

> [English](harness-compatibility.md) · **中文** · [文档索引](README.zh.md)

## 本插件支持到哪

**Web 端**：`0.1.0-rc.2` 至 `0.4.x`（`engines.dsh: ">=0.1.0-0 <0.5.0-0"`），涵盖 `0.4.0-rc.1`（`latest` / `next`）、`0.4.0-alpha.1`、`0.3.0-rc.5`（`stable` 桌面端）、`0.3.0-rc.4`（钉住版本）、`0.2.2-rc.5`、`0.1.7-rc.2` 与 `0.1.1-rc.2` 最低线。**桌面版**：当前 `stable` 更新源分发 `0.3.0-rc.5`（2026-12-23 发布），已完成 `0.3.0-rc.4`、`0.3.0-rc.5` 与 `0.4.0-alpha.1` 严格九阶段启动冒烟，`0.4.0-rc.1` 已通过类型+测试扫描与每日 CI 启动冒烟（含无头 Chrome）及 `0.1.x`–`0.4.x` 代表版本线验证。

| 版本线 | 覆盖版本 | 类型 + 测试 | 启动冒烟 | 浏览器 / 桌面端 |
| --- | --- | --- | --- | --- |
| 0.1.x | `0.1.0-rc.2` – `0.1.7-rc.2`（最低线 `0.1.1-rc.2`） | 是（`0.1.1-rc.2`、`0.1.7-rc.2`） | `0.1.1-rc.2`、`0.1.7-rc.2` | `0.1.1-rc.2`、`0.1.5-rc.2`、`0.1.7-rc.2` |
| 0.2.x | `0.2.0-rc.1` – `0.2.3-alpha.x` | 是（`0.2.2-rc.5`） | `0.2.2-rc.5` | `0.2.1-alpha.1` |
| 0.3.x | `0.3.0-rc.4`（钉住版本）、`0.3.0-rc.5`（`stable` 桌面端）及 `0.3.x` | 是（`0.3.0-rc.4`、`0.3.0-rc.5`） | `0.3.0-rc.4`、`0.3.0-rc.5`（严格九阶段，无头 Chrome） | `0.3.0-rc.4`（`desktop-bytes` 发版门禁） |
| 0.4.x | `0.4.0-rc.1`（`latest` / `next`）、`0.4.0-alpha.1` 及 `0.4.x` | 是（`0.4.0-alpha.1`、`0.4.0-rc.1`） | `0.4.0-alpha.1`（严格九阶段，无头 Chrome）、`0.4.0-rc.1`（每日 `harness@latest`/`harness@next` CI 启动冒烟） | 已通过 Web 启动冒烟实测 |

「类型 + 测试」指把每个 `@deepseek-ai/dsh-*` devDependency 精确改指到该版本后，两份类型检查（`tsconfig.json` 与 `tsconfig.client.json`）和整套测试全部通过（`node scripts/compat/sweep-trains.mjs --versions <v>`）。「启动冒烟」运行 `node scripts/compat/smoke-boot.mjs --dsh <v>`（严格模式，不带 `--accept-risk`），包含无头 Chrome 实际挂载（`client-boot`）。历史逐版本记录见 [acceptance.zh.md](acceptance.zh.md)。

### 0.3.0 桌面端与 Web 端核心适配点

- **简洁的 `engines.dsh` 范围（`>=0.1.0-0 <0.5.0-0`）**：`dsh >= 0.2.2` / `0.3.0` / `0.4.0` 直接按 `{ includePrerelease: true }` 校验 `engines.dsh`。统一范围覆盖整个 `0.1.x`–`0.4.x`，不再枚举几十个历史 alpha/rc 版本，也彻底取消无意义的每日机器人版本提交。`peerDependencies` 保持 `>=0.1.0-0 <0.5.0-0 || >=0.3.0-0 <0.5.0-0 || >=0.4.0-0 <0.5.0-0`，确保 npm/pnpm 在钉住的 `0.3.0-rc.4` 与 `0.4.0-alpha.1` 上严格通过，可选 Host 服务标入 `peerDependenciesMeta`。
- **桌面端 0.3.0 媒体流鉴权（`auth: 'anonymous'`）**：`0.3.0` 中 `WebRoute.auth` 默认改为 `'required'`，而桌面端会话 Cookie 仅保留在 Electron 主进程中，不进入渲染进程。因 `<video>`/`<audio>` 必须走 `__DSH_TRANSPORT__.streamBaseUrl`，签名路由 `/crosery/dsh-viewer/asset` 显式声明 `auth: 'anonymous'` 与 `Cross-Origin-Resource-Policy: cross-origin`，由自身 HMAC 签名完成鉴权。
- **`ctx.officeKit` 改名适配**：`0.3.0` 将 `@deepseek-ai/dsh-office-to-pdf`（`ctx.officeToPdf`）改名为 `@deepseek-ai/dsh-office-kit`（`ctx.officeKit`）。Host 转换器优先探测 `officeKit`，向下兼容 `officeToPdf`，最后回退 LibreOffice。
- **模块化客户端外壳与 React 19**：`0.3.0` Web 外壳仅内置 `@deepseek-ai/cordis`、`zod`、`@deepseek-ai/dsh-client-store`，React 19 由 `immediately: true` 模块 `@deepseek-ai/dsh-client-ui-react` 提供。`lib/client.js` 只依赖 `react`、`react/jsx-runtime` 和 `react-dom`（仅 `createPortal`），在 React 18（`0.1.x`–`0.2.x`）与 React 19（`0.3.x`）上均可无痛激活。
- **0.3.0 新版桌面端与 Web 交互**：支持 `phase === 'preparing'` 阶段通过 `PartialArguments` 流式展示路径；结合 `cwd`/`home` 显示相对/缩写路径；在 Web 与桌面端统一提供右侧边栏 `openFile` 预览（Web 端保留新标签打开）；HTML `<iframe>` 携带 `data-html-preview=""` 适配桌面快捷键转发；`turnStaysOpen()` 兼容 `reason === 'interrupted'`；识别 `dshDesktop`/`dshDesktopBoot` 桌面能力；升级样式令牌适配 `0.3.0` 浅色/深色主题。

### 兼容范围声明

```jsonc
{
  "engines": { "dsh": ">=0.1.0-0 <0.5.0-0" },
  "peerDependencies": {
    "@deepseek-ai/dsh-*": ">=0.1.0-0 <0.5.0-0 || >=0.3.0-0 <0.5.0-0 || >=0.4.0-0 <0.5.0-0"
  }
}
```

`npm run check`（`scripts/verify/check-invariants.mjs`）会自动校验：`engines.dsh` 与全部 harness peer 在 `includePrerelease: true` 下覆盖 `0.1.x`–`0.4.x`，钉住版本同时通过 npm/pnpm 严格规则，并拒绝 `0.0.x` 与未验证的 `0.5.x+`。

### 自身 peer 图解析不了的版本

`0.1.0-rc.2` – `rc.7`、`0.1.1-rc.1`、`0.1.2-alpha.2` – `alpha.5`、`0.1.5-alpha.1` – `rc.2`、`0.1.6-alpha.1` 和 `0.1.7-alpha.1` 发布的 harness 包带脱字符 peer（`^0.1.1-rc.1`）。npm 自动安装 peer 时会拉进同一元组里更晚的预发布，而那个版本自己的 peer 又和被固定的版本冲突，`npm install` 于是以 `ERESOLVE` 中止。本页早先的版本因此把其中几条称为「发布不完整」。

harness 从来不跑那张图。`@deepseek-ai/dsh` 把它组合的每个包都钉在同一个精确版本上。所以 peer 图失败时（`ERESOLVE`、npm 找不到某个 peer，或 5 分钟内没有结果），扫描和 CI 改用该版本自己的 `@deepseek-ai/dsh` 来安装改指后的副本，这些版本在那里全部通过。

一个版本算**上游发布不完整**，是指 `@deepseek-ai/dsh@<版本>` 在不掺任何本仓库东西的情况下自己就装不上：npm 对该版本自身的依赖图回答 `E404` 或 `ETARGET`（用 legacy peer 模式检查，和冒烟安装的方式一致，几秒就出结果，peer 图要几分钟）。扫描和 CI 的每个格都先查这一点。目前就是 `0.0.1-rc.1` 和 `0.0.1-rc.2`：`npm error 404 Not Found - GET https://registry.npmjs.org/@deepseek-ai%2fdsh-agent-tool-mode`。改指后的副本装不上、随后单独安装也在依赖图上失败（包括 `ERESOLVE`）的版本，同样算不完整。单独安装超时或连不上 registry 什么也证明不了，这时该格直接失败。

## 0.1.7 的版本门

从 0.1.7 起，harness 自己会拿插件的每个 `@deepseek-ai/dsh*` peer 范围去比对自身版本，而且把预发布算进去（dsh-app-boot `evaluatePluginCompatibility` 里的 `semver.satisfies(version, range, { includePrerelease: true })`）：

- **安装时**，`dsh plugin add` 和桌面版的**插件 → 添加插件**都会拒绝这个包并回滚 profile：`dsh: installation rejected: Plugin @crosery/dsh-viewer@0.1.1 is incompatible with dsh 0.1.7-rc.2: peerDependencies …`。
- **启动时**，已经装好但通不过检查的插件被跳过，stderr 只有一行（`dsh: skipping profile bundle "@crosery/dsh-viewer": …`）。界面照常起来，插件就是不在。

这就是 v0.1.1 在 0.1.7 桌面版里什么都显示不出来的原因：它的范围止于 `0.1.6` 以下。类型检查和测试都看不到这一点，因为 npm 从不拿根项目的 peer 范围去校验它自己的 devDependencies。下面的 `admission` 和 `smoke` 两个阶段就是为此存在的。

两个推论：

- **peer 范围就是已验证版本的清单。** 放宽它就是一次发版。一个接纳了未验证版本的范围，是一个会被版本门强制执行的承诺。
- **只有精确版本豁免能绕过版本门**（`dsh plugin --profile <p> allow-version <pkg>@<v> --dsh-version <dsh> --accept-risk`）。`smoke-boot.mjs --accept-risk` 只在诊断时用它：区分「范围太窄」和「代码坏了」。它永远不算通过。

## 预发布陷阱

node-semver 只在范围里**存在某个比较器与该预发布版本的 `major.minor.patch` 元组完全相同、且自身带预发布标签**时，才让预发布版本满足范围。看起来很宽的范围没用：

```jsonc
// 看着宽，在 npm 的规则下一个 0.1.x 预发布都匹配不上
">=0.0.1-rc.1 <0.2.0"

// 每个元组一个带预发布标签的比较器——本插件用的就是这种
">=0.1.1-rc.0 <0.1.2-0 || >=0.1.2-alpha.0 <0.1.3-0"
```

那个宽范围在 dsh 自己的 `includePrerelease` 规则下确实接纳这些预发布。结果就是经由 harness 能装上，却在每一次 npm 或 pnpm 的 peer 检查里失败。所以每条声明都要在两种规则下各查一遍。

## CI 查什么、什么时候查

`.github/workflows/harness-compat.yml` 用 `scripts/compat/harness-target.mjs` 把每个**格**（cell）解析成一个精确版本，再对它跑四个阶段：

| 阶段 | 证明什么 |
| --- | --- |
| `types` | 两份类型检查对着该版本发布的 `.d.ts` 通过 |
| `tests` | 本插件自己的测试对着该版本的包通过 |
| `admission` | `engines.dsh` 与全部 harness peer 范围接纳该版本（`pinned` 额外满足 npm/pnpm 严格规则） |
| `smoke` | `scripts/compat/smoke-boot.mjs`：打包后的插件不带任何豁免经 `dsh plugin add` 装上、激活，由真实的 `dsh --profile web` 提供它的浏览器半边，再由无头 Chrome 把它真正跑起来：应用挂载成功，页面上没有任何点名本插件的错误。子阶段依次是 harness → pnpm → install → boot → host-activation → client-graph → client-load → client-exports → client-boot |

| 格 | 解析为 | Pull request | 定时 | 发版 |
| --- | --- | --- | --- | --- |
| `pinned` | `devDependencies` 钉的版本，`0.3.0-rc.4` | 必需 | 每周 | 门禁 |
| `floor` | `0.1.1-rc.2` | 必需 | 每周 | 门禁 |
| `desktop` | 两个桌面 `stable` 更新源公布的版本；要求两者一致，且 npm 上有同版本的 `@deepseek-ai/dsh` | 会跑，非必需 | 每天、每周 | 门禁 |
| `latest` / `next` / `alpha` | `@deepseek-ai/dsh` 的 npm dist-tag | — | 每天、每周 | — |
| `0.2.2-rc.5`（与 `0.1.7-rc.2`） | 代表性历史版本线 | — | 每周 | 门禁（`0.2.2-rc.5`） |
| `sweep` | 从 `0.1.0-0` 起的所有已发布版本 | — | 手动（`workflow_dispatch`） | — |
| `desktop-bytes` | `mac-arm64` `stable` 更新源里的 macOS 压缩包：校验 sha512，与它的 `desktop-runtime.json` 交叉核对，再用应用自带的 Electron Node 和内置 pnpm 跑冒烟 | — | 每天、每周 | 门禁 |

读一次运行结果时要知道的细节：

- **桌面端使用 `stable` 频道。** `DESKTOP_FEEDS` 读取 `stable-mac.yml`（`mac-arm64`）与 `stable.yml`（`win-x64`）。两个更新源不一致时 `desktop` 格失败；更新源已公布而 npm 上还没有的版本记为**不完整**。
- **不完整是中性结果。** npm 上还没有的版本、或者自己的 `@deepseek-ai/dsh` 装不上的版本，既不开 issue 也不关 issue。冒烟在这种版本上不跑。`admission` 照跑，因为它不读任何包，范围拒绝的版本即使 npm 上还不全也算漂移。如果该版本发布了类型检查和测试所需的每个包，类型和测试也照跑（`compiles=true`）。
- **某个包从未在该版本发布，不是跳过它的理由。** 那个包保留本仓库钉住的版本，只用于类型（`kept=`）：`0.1.0-rc.8` 之前每个版本上的 `dsh-client-ui-renderer`。在发布了 `dsh-client-runtime` 的版本上（到 `0.1.1-rc.2` 为止），该格把它钉到该版本。
- **只有 npm 明确回答「没有」才算不完整。** registry 没有应答（连接被拒、超时、5xx）时该格失败；npm 一个 `@deepseek-ai/dsh` 版本都列不出来时也一样。`pinned` 和 `floor` 永远不会是不完整。
- **只有 harness 会变。** 除了钉住的那个版本，其余格都不用 lockfile 安装，因为那个版本的依赖图必须重新解析。`@deepseek-ai/` 之外的每个 devDependency 都保持在 `package-lock.json` 解析出的精确版本上。
- **不再由机器人自动刷版本提交。** `0.3.x` 与 `0.4.x` 新版本由 `engines.dsh: ">=0.1.0-0 <0.5.0-0"` 自动接纳并经每日任务实测；只有在真正出现上游不兼容或迈向 `0.5.x` 时，才由 `upstream-drift` issue 触发人工评估、适配与发版。
- **冒烟按发布时的样子安装 harness。** `smoke-boot.mjs --dsh <v>` 会带上 `npm install --before <该版本自己的 @deepseek-ai/dsh 发布一秒之后>`。不是下一个版本发布的时刻：`@deepseek-ai/dsh` 用脱字符范围列出它的包，这种范围会接受同一元组的下一个预发布，而一个版本的各个包又会比它自己的 `@deepseek-ai/dsh` 早几分钟发布。以下一个版本为界时，`0.1.6-alpha.1` 拿到的是 `0.1.6-alpha.2` 的 `dsh-app-boot`，CLI 根本启动不了（`does not provide an export named 'watchUserPatches'`）；`0.1.0-rc.7` 跑的是 `0.1.0-rc.8` 的前端。只有当 npm 以「那时还没发布」为由拒绝该版本自己的某个包时，时刻才往后挪：`0.1.5-rc.3` 的 `dsh-client-ui-sidebar-documentpreview` 比它的 `@deepseek-ai/dsh` 晚了将近七小时，`0.0.1-rc.5` 的 `dsh-shell` 晚了 96 秒，而且是这个包的第一个版本（npm 报的是 `No versions available`，不是 `No matching version`）。装好的依赖树里不能有任何 harness 包处在更晚版本的版本号上，否则 `harness` 阶段直接失败，而不是替一张并非该版本的依赖图作保。cordis 一族的依赖在每个版本下面都是浮动的，它们 2026-09-22 的发布让全新执行的 `npm i @deepseek-ai/dsh@0.1.1-rc.2` 坏掉了：不装任何插件也启动不了（`user patch-layer watching requires the Cordis HMR service`）。想看今天全新安装得到什么，加 `--graph today`。如果 npm 的 peer 图报 `ERESOLVE`，或 120 秒内没有算完（`--install-timeout-ms`；`0.1.1-rc.2` 会让 npm 11 在上面烧几分钟 CPU，CI 的一个 floor 格用了 653 秒），冒烟改用 legacy peer 模式安装，再把没满足的 peer 按各自声明的范围补装上，得到的是同一个 harness。启动失败时，冒烟会用同一个 harness 不装插件再启动一次，并报告是哪一种情况。
- **冒烟会在真实浏览器里跑浏览器半边（`client-boot`）。** `client-load` 和 `client-exports` 是在 `vm` 里对着惰性模块执行 bundle，根本不会运行 `apply`：插件可以两关都过，一到 shell 真正运行它就坏。所以由无头 Google Chrome（GitHub 的 `ubuntu-latest` 和 `macos-latest` 镜像自带的那个，或由 `CHROME_PATH` / `--browser` 指定）用冒烟临时目录里的全新 profile 打开带令牌的 URL。每一代 shell，包括早期那一代，都会在启动图里每个条目都激活之前显示「Loading plugins…」，全部激活后才挂载应用；有条目没激活时显示「Failed to load plugins」和条目 id。这个阶段给应用 2 分钟挂载，要求页面确实加载了本插件的 bundle，之后再观察 5 秒。遇到以下情况就判失败：失败页；应用始终不挂载（从 `0.1.0-rc.8` 起，缺渲染器的组合会一声不吭地一直等）；任何未捕获错误、控制台错误、失败请求或 HTTP 错误，只要其文本、调用栈或 URL 点名了本插件或它的 bundle。本插件自己发出的「该版本拒绝了某个插槽注册」警告也判失败，否则插件虽然激活，却少了那张卡片。点名别人的一律只作为提示打印。
- **浏览器阶段不渲染卡片。** `display_file` 卡片需要一次真实的工具调用——模型、工作区和会话——而它们要经由提供方配置、工作区存储和界面流程来准备，这三样在三代前端之间各不相同。卡片改由人工在线检查，见上表。
- **没有任何阶段覆盖**：由真实工具调用渲染出的卡片、Electron 渲染进程、桌面版 preload 桥接和原生拖放。这些靠人工验收（[acceptance.zh.md](acceptance.zh.md)）。

本地可以单独跑任何一段：

```sh
node scripts/compat/harness-target.mjs desktop --admits          # 解析一个格并检查 admission
node scripts/compat/harness-target.mjs --plan pinned,floor,desktop # CI 会跑的矩阵
node scripts/compat/smoke-boot.mjs --dsh 0.3.0-rc.4              # 从 npm 安装后冒烟（需要联网和 Google Chrome）
ELECTRON_RUN_AS_NODE=1 "/Applications/DeepSeek Harness.app/Contents/MacOS/DeepSeek Harness" \
  scripts/compat/smoke-boot.mjs --harness-dir "/Applications/DeepSeek Harness.app/Contents/Resources/app.asar/dsh"
node scripts/compat/sweep-trains.mjs --versions 0.1.1-rc.2,0.2.2-rc.5,0.3.0-rc.4
```

冒烟拒绝任何不在系统临时目录下的 `DSH_HOME`，所以碰不到真实的 profile；Chrome 以无头模式运行，用的也是同一临时目录里的全新 profile，绝不是真实的那个。默认用已安装的 Google Chrome，`CHROME_PATH` 或 `--browser <path>` 可以改指别的 Chromium 构建；驱动它的是 devDependency `playwright-core`（所以先 `npm ci`），它不下载任何东西。`--harness-dir` 指向桌面版时，要像 `desktop-bytes` 任务那样在 `PATH` 上放一个运行应用自带 `Contents/Resources/runtime/pnpm/bin/pnpm.mjs` 的 `pnpm`。pnpm 10 执行 `dsh plugin add` 会报 `ERR_PNPM_ADDING_TO_ROOT`；其余情况冒烟会自己装 pnpm 11.7.0。

## 漂移 issue 打开之后

定时运行给每个失败的格开一个 `upstream-drift` issue，标题是 `Harness compatibility broken against @<cell>`，之后每次失败都在上面追加评论。该格所有阶段第一次全部通过的那次运行会评论并关闭它。

定时运行的任何失败都不会悄无声息地结束：

- **每个阶段都有时限**（安装 40 分钟、冒烟 45 分钟，等等），因超时被取消的阶段算作失败。只有被人手动取消的运行不做判定。
- **`setup`**（checkout、Node、`npm ci`）也是一个阶段，所以在第一个真正的阶段之前出了 runner 或 registry 问题也会上报。
- **`unreported` 任务**在所有格之后运行。某个格在自己的判定步骤能上报之前就失败或超时了（checkout 失败、任务本身的时限到了），它会被记进同一个 issue，并写明是哪一步停下的。`plan` 任务失败时会开 `Harness compatibility run could not plan its cells`，下一次成功规划的运行会把它关掉。

按这个顺序处理：

1. **看是哪个阶段失败。** 步骤摘要里写着，冒烟还会写出是哪个子阶段。
2. **`types` 或 `tests`**：改名或删除的导出会在输出里点名。用结构类型和特性探测适配。永远不要值导入某个受支持版本上缺失的符号：缺少的具名导出是 ESM 链接失败，会拖垮整个入口。
3. **新次版本线（如 `0.5.x`）上的 `admission`**：先跑 `node scripts/compat/sweep-trains.mjs --versions <v>`，再跑 `node scripts/compat/smoke-boot.mjs --dsh <v> --accept-risk`。两者都通过后，同步更新 `engines.dsh`、`peerDependencies`、`devDependencies`、`scripts/verify/check-invariants.mjs` 与本页，然后发版。
4. **`smoke`**：摘要会说明不装插件时 harness 能否启动。不能的话是上游的问题，漂移在它浮动的依赖里。
5. **以一次发版交付。** peer 范围是包契约的一部分。

永远不要为了让 job 安静而放宽范围。harness 会强制执行这个范围，范围错了，真实用户就真的会失败。

## 0.1.2 的 API 改名

0.1.2 把 settings 挂载从包导出挪到了服务方法上：

```ts
// 0.1.1 及以前
import { installSettingsSection, settingsNamespace } from '@deepseek-ai/dsh-settings'
installSettingsSection(ctx, settingsNamespace('crosery-viewer'), schema, entry, hooks)

// 0.1.2 – 0.1.6
ctx.settings.installSection(ctx, 'crosery-viewer', schema, entry, hooks)
```

0.1.7 把两者都去掉了。`ctx.settings` 变成了一个表单服务，两个方法都没有；它的表单只展示插件标成 volatile 的字段——本插件一个都没有，所以 0.1.7 上本插件没有设置表单。条目自己的 `Config`（条目 id `viewer`）是唯一来源，写在 profile 的 `cordis.patch.yml` 里，见 [配置](../README.zh.md#配置)。`src/host/settings.ts` 里的 `mountSettingsSection` 驱动运行中的 harness 发布的那一套接口，在 0.1.7+ 上什么都不做。`tests/host/settings-mount.test.ts` 钉住了每一条分支。

真正坑过用户的是对已删除导出的**静态导入**：ESM 在任何代码运行之前就解析具名导出，所以在 0.1.2 上整个 host 入口加载失败，报 `does not provide an export named 'installSettingsSection'`。它没有降级，而是根本没启动。

0.1.2 还挪了两样东西，本插件刻意不绑定其中任何一个：

- 客户端 `sessions` 服务 0.1.1 及以前在 `@deepseek-ai/dsh-client-runtime` 里，0.1.2 起在 `@deepseek-ai/dsh-api-session-controller` 里。本插件用结构类型声明自己读取的那一小块，而不是导入任何一个包的类型，所以同一份构建在两边都能通过类型检查。
- `dsh-client-runtime` 在 `0.1.1-rc.2` 之后不再发布，所以它不是 devDependency。在有它的版本上，扫描行和 CI 格会把它钉到该版本（`scripts/compat/harness-lib.mjs` 里的 `TRAIN_ONLY`）。
