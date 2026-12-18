# 发版

> [English](releasing.md) · **中文** · [文档索引](README.zh.md)

## 发一个版本

1. 改 `package.json` 的 `version`（以及 `package-lock.json`：`npm install --package-lock-only`）；若有格式变动，同步两份 README 的数字。
2. harness 主/次版本或 API 有变动时，先跑 `node scripts/compat/sweep-trains.mjs --versions <v>` 和 `node scripts/compat/smoke-boot.mjs --dsh <v>`，按需更新 `engines.dsh`、`peerDependencies`、`devDependencies` 与 [harness-compatibility.zh.md](harness-compatibility.zh.md)，再跑 `npm run check`。
3. CI 绿了之后合进 `main`。
4. 打 tag 并推：

```sh
git tag v0.5.0 && git push origin v0.5.0
```

剩下的交给 `.github/workflows/release.yml`，分三个任务，围绕**只打包一次的同一个 tarball**。

**`pack`** **在 tag 与 `package.json` 不一致时直接拒绝**，然后跑 typecheck、测试和不变量；在 `npm run build` 之前先跑 `npm run check:dist`，并要求构建不改动 `lib/`；最后打包出 `dsh-viewer.tgz`，记下它的 sha256。

**`gate`** 对 tag 自己的代码树调用 `harness-compat.yml`，其中每一次启动冒烟安装的都是 `pack` 打出的那个 tarball，而不是另行打包。以下全部通过之前，什么都不会附加：

- 在 `pinned` 版本（`0.3.0-rc.4`）、`0.1.1-rc.2` 最低线、`0.2.2-rc.5` 版本线以及桌面版当天分发的版本（`stable` 源）上跑四个阶段（types、tests、兼容接纳、启动冒烟）；
- 对桌面版压缩包本身跑启动冒烟（`desktop-bytes`，macOS）。

**`release`** 先核对要附加的 tarball 的 sha256 与 `pack` 记下的一致，再附加它。新 release 的说明开头是一张表，列出门禁冒烟过的确切 harness 版本，并写明这个 sha256；只要有一次冒烟记录的是别的字节，`scripts/compat/release-notes.mjs` 就让发版失败。完成 npm Trusted Publishing 的首次配置后，release 门禁会通过 GitHub OIDC 发布同一个 tarball，并记录 provenance（见 [npm](#npm)）。发布 release 本身从不依赖 npm 可达。

构建产物是**提交进仓库**的，所以 tag 本身就能用官方 git 命令装。`npm run build` 写出 `src/` 当前的含义，`npm run check:dist` 负责拒绝 `lib/` 与之**不一致**的提交。CI 先跑 `check:dist`，因为 `npm run build` 会原地重写 `lib/`，之后再比较，过期的提交也会显得一致；构建之后如果 `lib/` 有改动，CI 同样失败。

## 为什么资产名不带版本号

附加的资产叫 `dsh-viewer.tgz` 而不是 `dsh-viewer-0.2.0.tgz`，因为大家复制的安装链接是：

```
https://github.com/Crosery/dsh-viewer/releases/latest/download/dsh-viewer.tgz
```

`latest/download/` **只在请求时解析 `latest`，文件名是照字面取的**。资产名带版本号的话，这个链接发布当天有效，下一次发版就 404——而且不会有人察觉，包括作者自己。要么让名字不带版本，要么在 URL 里钉住 tag。

## 为什么构建产物进仓库、为什么还留 tarball

pnpm 默认拒绝执行 git 来源包的构建脚本，除非用户在 `allowBuilds` 里预先批准；而它判断「这个包需要构建」的依据就是 `prepare` 脚本本身。只要仓库在安装期构建，用户用官方安装命令就必然撞 `ERR_PNPM_GIT_DEP_PREPARE_NOT_ALLOWED`——而 harness 自带的安装器会把它归类成插件侧的分发问题。

所以本仓库的规矩是：**安装期不跑任何构建脚本，产物进仓库**。`scripts/verify/check-dist.mjs` 就是让这条规矩不烂掉的东西。

release tarball 带着同样的文件，另有两条理由：可锁定版本的安装 URL，以及插件市场的 `tarball:` 字段——市场会优先展示它而不是源码构建命令。

## 发版节奏（不再由机器人自动刷提交）

对上游 `0.3.x` 新版本的兼容直接通过清晰的 `engines.dsh: ">=0.1.0-0 <0.4.0-0"` 声明，不再逐个枚举每个 alpha/rc 版本号。每日 `harness-compat.yml` 任务仍会针对 `desktop`、`latest`、`next`、`alpha` 与 `desktop-bytes` 跑真实兼容性检查，只在真正出现不兼容时打开 `upstream-drift` issue。发版只在代码或支持的大/次版本范围发生实质变化时由人工打 tag 触发，不再由自动机器人往 `main` 刷版本号空提交。

## npm

release 门禁会发布经过兼容性检查、并且实际冒烟验证过的同一份 tarball，使用 npm Trusted Publishing。GitHub OIDC 提供短期发布凭据，npm 同时记录 provenance（来源证明）；仓库不保存长期 token 或 OTP。

首次配置在 GitHub 之外完成：创建 `@crosery` scope 或授予发布账号权限，然后让 release 工作流只对已有 tag 打包、跑门禁而不发布 npm。在 Actions 界面运行 `Release`，填写 `tag=vX.Y.Z`、`publish=false`；或执行：

```sh
gh workflow run release.yml -f tag=vX.Y.Z -f publish=false
```

从成功的这次运行下载 `release-tarball` artifact，其中就是通过门禁的确切 `dsh-viewer.tgz`。本地终端无法提供 GitHub OIDC 的 provenance 断言，所以首次发布用 npm 网页登录发布这份 tarball，不强制加 `--provenance`：

```sh
npm login --auth-type=web
npm publish ./dsh-viewer.tgz --access public --auth-type=web
```

包创建后，为 `release.yml` 配置 Trusted Publisher：

```sh
npm trust github @crosery/dsh-viewer --repo Crosery/dsh-viewer --file release.yml --allow-publish --auth-type=web
npm trust list @crosery/dsh-viewer
```

包尚未创建前不能绑定 Trusted Publisher，因此首发是一次人工认证的 bootstrap。绑定完成后，tag push 自动发布；`workflow_dispatch` 的 `publish` 默认 `true`。设置 `publish=false` 只跳过 npm，打包、兼容性门禁和 GitHub release 仍会运行。不要再次发布 bootstrap 的同一个版本：npm 版本不可覆盖，下一次 OIDC 发版使用新版本号。

`package.json` 的 `files` 已经把包限制在 `lib/`、清单、文档和 `assets/`；CI 会断言打包产物里有 `cordis.patch.yml`——缺了它 dsh 会装上包却不激活任何层。

## 插件市场

上架是给 [awesome-dsh-plugin](https://github.com/awesome-dsh-plugin/awesome-dsh-plugin) 提 PR，那是个精选列表，不是本仓库的日常。**只提一个文件** `data/plugins/Crosery__dsh-viewer.yml`，别的都不要动——改到别人条目的 PR 会被单独标出来问。

他们的[贡献指南](https://github.com/awesome-dsh-plugin/awesome-dsh-plugin/blob/main/contributing.md)说明了检查与评审规则：

- **`package.json` 要有 `dsh.bundle`。** 只声明 `dsh.client` 会失败，那样根本装不上。
- **仓库满 1 天。** 没有提交数门槛。这一项自动检查，暂未达到年龄线时，达标后可以重新提交。
- **描述会被当作声明，拿去对着代码核。** 写了 36 种扩展名就得真有 36 种。`npm run check` 存在的理由正是让两份 README 一直属实。

是否发布 npm 不影响收录。市场从 registry 自动发现 npm 映射；已发布包的 `repository` 必须指回 `https://github.com/Crosery/dsh-viewer`。不要在市场 YAML 条目里添加 `npm:`，schema 会拒绝这个字段。映射发现后，市场才能展示 npm 下载量和 npm 安装入口。市场的 format-1 索引从已发布包的 `engines.dsh` 读取支持范围，`npm run check` 会校验 `engines.dsh`、`peerDependencies` 与 `devDependencies` 的一致性。市场每天重新采集，合并条目后的即时构建只使用缓存。

市场条目可选的 `icon:` 指向一张 GitHub 托管的 HTTPS 位图（`png`、`jpg`、`jpeg` 或 `webp`）；卡片约 96px，方形图更清楚。SVG 与第三方图床会被拒绝。不声明图标时，市场回退到作者的 GitHub 头像。

DSH 原生「已安装插件」独立读取已安装包的顶层 `package.json.icon`，不读取市场 YAML 或 README。它必须指向包目录内的 SVG、PNG、JPEG 或 WebP，最多 256 KiB。本仓库声明 `assets/icon.png`（同款 logo 的 256×256 版本）；README 的 `assets/logo.png` 超过该限制，不能直接用作原生图标。`npm run check` 检查声明、文件存在和大小；`files` 中的 `assets/**` 负责随包发布。已安装旧版需要更新包，运行中的实例如何刷新由宿主决定。

截图声明在**本仓库**（`screenshots.json`），不在那边——所以换截图是往这里推一次，而不是再提一个 PR。
