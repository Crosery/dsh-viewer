<div align="center">

<img src="assets/logo.png" alt="dsh-viewer" width="132">

# @crosery/dsh-viewer

**万物皆可渲染。** 一个 `display_file` 工具，把图片、视频、音频、PDF、Office 文档和本地网页直接渲染进 DeepSeek Harness 的对话流——是真的能看、能播、能拖进度条，不是一个文件名加一个字节数。

[English](README.md) · [中文](README.zh.md) · MIT

[![npm 版本](https://img.shields.io/npm/v/@crosery/dsh-viewer)](https://www.npmjs.com/package/@crosery/dsh-viewer)
[![npm 月下载量](https://img.shields.io/npm/dm/@crosery/dsh-viewer)](https://www.npmjs.com/package/@crosery/dsh-viewer)
[![Harness 兼容性](https://github.com/Crosery/dsh-viewer/actions/workflows/harness-compat.yml/badge.svg)](https://github.com/Crosery/dsh-viewer/actions/workflows/harness-compat.yml)

</div>

---

## 支持的格式：6 类 36 种扩展名

| 类别 | 渲染元素 | 扩展名 |
| --- | --- | --- |
| 图片 | `<img>` + 点击开灯箱 | `png` `jpg` `jpeg` `webp` `gif` `svg` `avif` `bmp` `ico` `apng` |
| 视频 | `<video controls>`，可拖进度条 | `mp4` `m4v` `webm` `ogv` `mov` |
| 音频 | `<audio controls>` | `mp3` `m4a` `aac` `wav` `flac` `ogg` `oga` `opus` |
| PDF | 内嵌阅读器 | `pdf` |
| 文档 | Host 转 PDF 后内嵌 | `docx` `doc` `rtf` `odt` `xlsx` `xls` `ods` `pptx` `ppt` `odp` |
| 网页 | sandbox `<iframe>` | `html` `htm` |

其余格式仍然给一张带类型、大小和打开链接的卡片——**没有任何一种类别是渲染不出东西的**。

视觉路由上，`png`/`jpg`/`jpeg`/`webp`/`gif` **同时**进入模型上下文：一次调用既给你看，也让模型看见。其余只给你看，卡片会如实标注。

## 截图

图片、视频、音频，一个回合内全部渲染：

![图片、视频、音频](assets/screenshot-1-media.png)

Word / Excel / PowerPoint，Host 转换后内嵌：

![Office 文档](assets/screenshot-2-office.png)

PDF 与本地网页，实时渲染：

![PDF 与网页](assets/screenshot-3-pdf-html.png)

## 安装

```sh
dsh plugin --profile web add @crosery/dsh-viewer
```

然后把包名加进 profile `package.json` 的 `dsh.profile.bundles`，并**重启 profile**——bundle 成员变更不走热重载。

仓库里直接提交了构建产物，所以这条命令不需要任何构建步骤，也不需要你在 profile 的 `allowBuilds` 里批准任何脚本。想要锁定版本安装的话，每次 release 也附带了同样的 tarball：

```sh
dsh plugin --profile web add https://github.com/Crosery/dsh-viewer/releases/latest/download/dsh-viewer.tgz
```

**桌面版**：打开**插件 → 添加插件**，粘贴上面那条 release 压缩包地址。`dsh` 命令行拒绝操作桌面 profile（`profile "desktop" is managed exclusively by the Electron application`），所以这是唯一的入口。在那里升级已装插件需要重启应用。

**harness 0.3.0+（含新版桌面端与 Web 端）需要 0.5.0 或更新版本。** 当前构建通过 `engines.dsh: ">=0.1.0-0 <0.5.0-0"` 声明兼容范围（已验证至 `0.4.0-rc.1` 与 `0.3.0-rc.5`），适配了 0.3.0+ 模块化 React 19 前端、`ctx.officeKit` 转换器改名、桌面端回环媒体流鉴权（`auth: 'anonymous'`）、`preparing` 阶段流式路径展示、Web 与桌面端统一的右侧栏预览以及 0.3.0 语义主题令牌，同时向下兼容至 `0.1.0`。

Office 渲染需要一个转换器。从 harness 0.1.6-alpha.2 起（包括桌面版），harness 自带的内置转换器（0.3.0+ 为 `ctx.officeKit`，0.1.6–0.2.x 为 `ctx.officeToPdf`）就能处理 `doc` `docx` `xls` `xlsx` `ppt` `pptx`，什么都不用装。`rtf` 和三种 OpenDocument 格式，以及更早版本上的所有文档格式，仍需要 LibreOffice（`PATH` 上的 `soffice`，或 macOS 的应用包）：

```sh
brew install --cask libreoffice
```

没有转换器也不影响其余格式，文档卡片会明确说明缺什么。

转好的 PDF 缓存在 `$DSH_HOME/.dsh-viewer-cache/`，所有 profile 共用，所以一份文档每改一次只转一次，而不是每显示一次转一次。缓存有上限：30 天没用过的产物会被删掉，超过 256 份或 512 MiB 时先删最久没用的。卡片加载它的 PDF 也算一次使用。

---

## 它解决什么

dsh 出厂只有 `read_image`：它存在的目的是把图片塞进**模型上下文**，所以

- 路由模型不声明 `image` 输入时，它直接拒绝；
- 只认 PNG/JPEG/WebP/GIF；
- 视频、音频、PDF、网页完全没有入口；
- 而且在 harness 0.1.2 及以前，**内置 Web 客户端不给它画卡片**——`read_image` 落在通用工具行上，人在屏幕前看到的只有一行 `Read image /path/to/a.png`。（0.1.3 起 harness 自带了 `read_image` 视图，本插件在这个 key 上的卡片会主动让位。）

这个插件反过来：它存在的目的是把文件放到**用户屏幕上**。所以纯文本路由不是拒绝理由，非图片媒体也不是。

| | `read_image`（出厂） | `display_file`（本插件） |
| --- | --- | --- |
| 目的 | 进模型上下文 | 进用户视野 |
| 纯文本路由 | 拒绝 | 正常显示，只是模型看不见 |
| 图片 | PNG/JPEG/WebP/GIF | 上述 + SVG/AVIF/BMP/ICO/APNG |
| 视频 / 音频 | 无 | MP4/WebM/MOV/OGV，MP3/WAV/FLAC/OGG/M4A/Opus |
| PDF / 网页 | 无 | 内嵌 iframe |
| Office 全家桶 | 无 | docx/doc/rtf/odt、xlsx/xls/ods、pptx/ppt/odp（Host 转 PDF 后内嵌） |
| Web 卡片 | 0.1.2 及以前无（通用行）；0.1.3 起有 | 有（在 harness 没有 `read_image` 视图的版本上，本插件也给它画卡片） |

## 两条字节通道

一个卡片可能从两个地方拿到字节，优先级如下。

**签名资源路由**（`/crosery/dsh-viewer/asset`）——Host 直接流式吐字节。这是唯一能承载视频/音频/PDF/网页的通道，也是唯一支持 Range 请求的通道，而 Range 正是 `<video>` 能出现进度条、Safari 肯开始播放的前提。

**持久化附件**——`ctx.attachments` 那条老通道。只有图片，但它在两种情况下不可替代：文件系统后端不暴露本地路径（远程 workspace）时，以及渲染出厂 `read_image` 结果时（那份结果只有附件，没有 URL）。

两条通道不是冗余：视觉路由上的 PNG 仍然要走附件，因为那是它进入模型上下文的唯一方式。0.1.7 起持久化图片改由对话自带的加载器读取，同一会话里每张图只读一次。

桌面版里，视频和音频从 Host 的回环地址（`__DSH_TRANSPORT__.streamBaseUrl`）加载，而不是窗口的 `dsh-app:` 源：应用的协议转发会去掉 `Content-Length`，Chromium 于是把媒体 URL 的第一次加载当成不可拖动的流。在 `0.3.0` 中 Host 路由默认开启会话鉴权（`auth: 'required'`），而桌面端会话 Cookie 仅保留在 Electron 主进程中；因此 `/crosery/dsh-viewer/asset` 显式声明 `auth: 'anonymous'` 与 `Cross-Origin-Resource-Policy: cross-origin`，完全由 URL 内的 HMAC 签名完成鉴权。

## 资源路由的安全边界

路由**从不接受浏览器给的路径**。工具执行时用一个每 harness 一份的密钥对已解析的绝对路径做 HMAC，路径和 MAC 一起放进 URL；路由只在 MAC 验过之后才认那个路径。

- 密钥：32 字节随机数，`$DSH_HOME/.dsh-viewer-asset-key`，0600，首次使用时生成。**自包含的签名而不是进程内 token 表**，是因为卡片必须活过重启：从会话日志重放出来的卡片手上只有几个月前铸的那个 URL。唯一的例外是转换过的文档：它的 URL 指向缓存里的 PDF，那份 PDF 被淘汰之后，卡片里的 frame 会得到 `404`，直到 `display_file` 重新转换这个文件。
- 篡改路径、换密钥、去掉签名、改用 padded base64 拼写——全部 404，且「没签名」和「签了但文件不存在」返回同一个状态码，探测者无法从状态码学到文件是否存在。
- `text/html` 和 `image/svg+xml` 带 CSP 响应头下发（前者 `sandbox`，后者 `default-src 'none'`）。同源直接导航到资源 URL 时，这两种文档否则会以应用的 origin 执行脚本。所有响应带 `nosniff`。
- 字节走 `createReadStream(processPath)` 而不是 `ctx.fs.readBytes`——后者会把整个文件读进内存，而两小时的视频正是这插件存在的理由。

## Office 全家桶怎么转

目标格式永远是 PDF。纯前端方案（`docx-preview` / `exceljs` + 表格网格）过不了本插件的约束：浏览器半边是 lazy-CJS bundle，模块表只答应 shell 基线，所有依赖都得内联，而 PPTX 根本没有可内联的免费渲染器。一个转换器产出一种格式，也意味着卡片只有一条文档代码路径。

- **转换器**：LibreOffice headless。PATH 上的 `soffice`/`libreoffice`，或 macOS 的 `/Applications/LibreOffice.app/...`；都没有时卡片如实说「需要安装 LibreOffice」并给出 `brew install --cask libreoffice`，**不失败整个调用**。
- **每次调用私有 profile**（`-env:UserInstallation=file://…`）。LibreOffice 多个实例共用用户 profile 目录会互相破坏；更要命的是**桌面上已经开着 LibreOffice 时，headless 调用会立刻退出且不产出任何文件**——这是「明明成功了却没有 PDF」最常见的原因。
- **串行队列**。私有 profile 解决了互相破坏，但没解决成本：几个 LibreOffice 冷启动同时跑会拖垮笔记本。重复由缓存吸收。
- **缓存键含 LibreOffice 版本** + 源文件 path/mtime/size。同样的字节经过新版 LibreOffice 是不同的产物，键里不带版本，升级后就会命中陈旧渲染而且看不出来。不对文件内容做摘要：几百 MB 的演示文稿不该为了「查一下转过没有」被读两遍。
- **harness 内置转换器的缓存键是它的配置**（字体、回退字体、图片分辨率等）加源文件的 path/版本/大小，而不是它的 `generation`：上游每个转换器实例都用 `randomUUID()` 生成 `generation`，拿它做键等于每次重启都是冷缓存，缓存永远命中不了、只会越长越大。配置变了就是新产物，重启不是。它看不到的是配置不变、随 harness 升级换了引擎的情况；这时的产物仍是同一份字节的忠实渲染，会像其他产物一样按时淘汰。
- 产物写在 `$DSH_HOME/.dsh-viewer-cache/`，**先以临时名写在缓存目录里，再 rename 就位**——读者要么看不到产物，要么看到完整的，不会拿到半个 PDF 喂给阅读器。临时文件必须和产物在同一目录：`rename` 不能跨文件系统，LibreOffice 的输出目录在系统临时目录下，而 Linux 上 `/tmp` 常是单独挂载的 tmpfs，直接从那里 rename 会报 `EXDEV`。所以 LibreOffice 的 PDF 是先复制进缓存目录再 rename。
- **缓存有界，按最近使用淘汰**：30 天没用、超过 256 份或超过 512 MiB 时，从最久没用的开始删；`display_file` 命中和资源路由下发 PDF 都算使用。插件启动时和每次写入后各在后台修剪一次，只动缓存目录里本插件写出的文件名的普通文件——别的文件、符号链接、子目录一概不碰。

实测冷启动 2.6–3.6 秒，之后命中缓存。

## 为什么把出厂 `read_image` 藏起来

`read_image` 和 `display_file` 只在一件事上重叠——把 raster 送进模型上下文——而同时看到这两个工具的模型会**两个都用**：先 `read_image`「我看一眼」，再 `display_file`「给你看」。真实会话里实测过：一张 1672×941 / 2.2 MB 的 PNG 在一个回合内**被吃进上下文两次**，对话流里出现两张长得一模一样的卡片。这不是提示词能可靠解决的问题，因为两个工具确实各自都在做模型以为它在做的事。

所以其中一个不再对模型可见。`display_file` 是严格超集：它处理所有媒体、在纯文本路由上照常工作（`read_image` 在那里直接拒绝），并且在视觉路由上仍然把可接纳的 raster 送进上下文。藏掉它是**纯粹去重，不是去能力**。

机制由注册表决定：`tools.restrict()` 明确拒绝 context-global 调用（「a context-global restriction would mask every agent」），所以限制是在**每个 agent 的 `agent.ctx`** 上施加的。

两个触发点，缺一不可：

- `agent/created` —— 覆盖在工具已存在之后创建的 agent。这里的 `restrict` 必须被 try 包住：`read_image` 只在挂了附件服务时存在，`restrict` 对未知名字会抛错，而**一个抛错的 `agent/created` 监听器会否决整个 agent 的发布**。
- `tools/change` —— 覆盖反过来的竞态。`read_image` 注册在 `dsh-tool-fs` 的异步 `attachments` 注入里，先创建的 agent 会**终生**看得见它。已经加上限制的 agent 会跳过，所以重试是幂等的；等待列表用 `WeakRef` 持有，不会把 agent 留活。

**这条改动需要重启 profile 才生效**——它在 Host 半边的 bundle 里，不走热重载。

卡片表头也不再一律叫「图片」：`read_image` 的卡片叫「读入图片」，这样万一有人关掉这个开关，两种来源在对话流里仍然一眼能分开。

## `read` 打到媒体上：不报错，也不返回垃圾

出厂 `read` 是 UTF-8 解码。更关键的是：**出厂的 `dsh-fs-local` 会采样文件头，遇到 NUL 字节直接抛 `FS_NOT_TEXT`（`cannot read "…": binary file`）**。所以 `read` 指向 PNG 时，**无论有没有这个插件，都会在对话流里画一条红色失败行**——而那个文件明明存在、可读、离上屏只差一次工具调用。

两种「显而易见」的纠正都去不掉那条红行：`tools/pre-execute` 拒绝会自己造一个 `isError`；`tools/post-execute` 也不行——替换 value 在失败结果上被明确拒绝，替换 content 又保留 `isError`。

所以纠正放在 **`tools/execute`（around-dispatch）**，并且**不调用 `next()`**：注定失败的读取根本不发生，一次文件 I/O 都没有。返回的自造结果会经过 `normalizeDispatchResult`，对成功结果它会**用本插件给的 value 重跑该工具自己的 `output.render` 和 `output.presentationMeta`**——于是持久化的 read 元数据也被替换掉，出厂 read 卡片照常渲染，只不过内容是一行指向 `display_file` 的说明，而且是一次**普通的成功读取**。

配套还有一段系统提示词，紧跟出厂 `tool:read` 的指引：0.1.1 及以前是 order 101（出厂是 100），0.1.2 起取 `getSectionOrder('TOOL_READ') + 1`。当前 agent 调不到 `display_file` 时这段为空；只有 `redirectRead` 打开时它才提到 `read` 会被引回 `display_file`；在提供 `present` 的版本上，它把交付物让给 `present`、把答案里的配图让给 markdown 图片，避免同一个文件被展示、内嵌、交付三遍。`.html` **不在**纠正范围内：读 HTML 源码是正当的文本读取，显示它是另一个意图。

## 完成的轮次仍把展示过的文件留在屏幕上

从 0.1.6 起，对话会把一个已完成轮次的工具行（包括本插件的卡片）收进一条「用时 N 秒」的折叠行，0.1.7+ 起这是默认行为。一个存在的意义就是把文件摆到用户眼前的插件，答案一出来卡片就被收起来了。所以插件同时往对话的轮次尾部（turn tail）贡献一项——就是轮次收尾回复和操作行之间那一栏，harness 自己的交付文件卡片也放在那里——在轮次完成后把这一轮展示过的文件显示在那里。从 `run_code` 里展示的文件也算：这类调用记成 `tool/ptc-dispatch` 事件，不带轮次号，所以在轮次结束时按对话引擎自己给它们定的位置收集。凡是工具行本来就看得见的地方，尾部都不出现：`verbose` 对话视图，仍在运行、被中止、被打断（`interrupted`，0.3.0）或出错的轮次，以及用户在运行途中插话（steer）过的轮次。

## 配置

四个开关，默认值都是「插件该有的行为」：

| 字段 | 默认 | 关掉之后 |
| --- | --- | --- |
| `tool` | `true` | 不注册 `display_file`（它会从模型看到的 schema 列表里消失，而不是留在那里拒绝调用） |
| `redirectRead` | `true` | `read` 可以自由地把 raster 解码成替换字符 |
| `feedModel` | `true` | 图片只上屏，永不进模型上下文——图给人看而不是给模型看时更省 token |
| `supersedeReadImage` | `true` | 出厂 `read_image` 重新对模型可见（于是又可能出现同一张图进两次上下文） |

在哪里改取决于 harness 版本：

- **0.1.6 及以前**：改 `$DSH_HOME/settings.yaml` 的 `crosery-viewer` 段，热重载，不需要重启。
- **0.1.7 起**（web 与桌面版）：本插件**没有设置表单**。设置页只为插件标成 volatile 的字段生成表单，而这几个字段都不是。请在 profile 自己的 patch 文件 `$DSH_HOME/profiles/<profile>/cordis.patch.yml` 里给插件条目 `viewer` 写配置——`dsh --profile web` 用 `~/.dsh/profiles/web/cordis.patch.yml`，桌面版用 `~/.dsh/profiles/desktop/cordis.patch.yml`——然后重启该 profile 或桌面应用：

  ```yaml
  - id: viewer
    config:
      redirectRead: false
  ```

  这一行会**整体替换**条目的 `config`，而不是与之合并，所以没写的字段保持默认值。0.1.7 上 `settings.yaml` 已被移除，它的一次性导入把每一段写进同 id 的条目，所以 `crosery-viewer` 段**不会**被带过来——它只留在 `settings.yaml.imported` 里。

## 装到 profile

```sh
dsh plugin --profile web add github:crosery/dsh-viewer     # 或本地开发：link:
```

然后在 profile `package.json` 的 `dsh.profile.bundles` 里加上包名。**bundle 成员变更必须重启 profile**（`cordis.patch.yml` 的编辑才走热重载）。

本地开发时客户端半边有个坑：装的 `dsh-client-modules@0.1.1-rc.2` 用 `require.resolve(spec + "/package.json")` 解析清单，**只认包名不认文件绝对路径**。所以 `--patch` 里写 `name: /abs/path/lib/index.js` 只会加载 Host 半边，客户端 bundle 静默不进 boot 图。让包能按名字解析（`link:` 或 symlink 进 profile 的 `node_modules`），patch 行写包名。

## 架构与目录结构

```text
src/
  index.ts                   # Host 对外入口（re-export src/host/index.ts）
  shared/contract.ts         # 纯共享契约（零 Node、零 DOM、零 schemastery）
  host/
    index.ts, settings.ts    # Cordis Host 装配与配置桥接
    tool/                    # display_file 工具、read 重定向、read_image 屏蔽
    media/                   # 签名资源路由、HMAC 令牌、PDF 缓存与 officeKit/LibreOffice 转换
  client/
    index.ts, locales.ts, styles.ts
    runtime/                 # 桌面/Web 能力探测、插槽隔离注册、附件加载器
    model/                   # 卡片状态机（preparing/running/settled）与轮次尾部 Definition
    components/              # ViewerCard（媒体/PDF/HTML/灯箱/侧边栏）与 ViewerTail
scripts/
  build.mjs                  # 双 program 构建至 lib/
  verify/                    # check-dist.mjs、check-invariants.mjs（三层边界 + 纯度门）
  compat/                    # harness-target、smoke-boot、sweep-trains、release-notes
tests/
  shared/  host/  client/  compat/
```

## 验证

```sh
npm run typecheck     # 两个 program 分开检查
npm run build         # 两份 .d.ts + 两个 bundle（产物提交进仓库，改动后要一并提交）
npm run check         # 仓库不变式（README 计数、locale 键、三层边界、兼容范围、客户端纯度）
npm run check:dist    # 提交的 lib/ 与重新构建逐字节一致
npm test              # 184 个用例（shared / host / client / compat）
```

v0.1.1 时在真实环境跑通（`dsh 0.1.1-rc.2`，Node 26.7.0，claude-sonnet-5 路由，headless Chrome 驱动；0.2.0 在 0.1.7-rc.2 的 Web 与桌面版上的实测见 [docs/acceptance.zh.md](docs/acceptance.zh.md)）：

- **七种卡片全部渲染**：图片（`<img>` 原尺寸，点击开灯箱、Esc 关闭）、视频（`<video>` 有进度条，`currentTime = 4` 跳转成功，`seekable.end = 6`）、音频（`<audio>`，duration 5）、PDF、**文档（docx / xlsx / pptx）**、网页、通用文件。
- **Office 三件套真的转出来了**：三个 iframe 的 src 全部返回 `200 application/pdf` 且以 `%PDF-` 开头，frame 内部含 Chrome PDF 阅读器的 `<embed>`；pptx 显示为 1/3 页并带幻灯片缩略图侧栏，正文是真实的幻灯片内容。
- **全部默认展开**（`aria-expanded="true"`），不再有「只有标题、看不到内容」的卡片。
- **徽标正确**：视觉路由上的 PNG 显示「已进入模型上下文」，且模型确实描述出了「64×48 红色图片」；其余显示「仅在页面显示」。
- **重放安全**：整页 reload 之后卡片全部从持久化的 `tool/result` meta 重建。
- **一次调用只进一次上下文**：模型可见工具里已无 `read_image`（问它「你能调用 read_image 吗」答「不能」）；一次 `display_file` 的会话日志里恰好一个 image content block。
- **`已进入模型上下文` 是真的**：给模型一个名字毫无提示的 `asset-0417.png`（蓝底黄色大数字 7），它答出「数字 7、背景蓝色、图形黄色」——只有真看到才答得出。
- **`read` 打到图片上不再报错**：会话日志里那条 `tool/result` 的 `isError` 不存在（成功），`meta` 是本插件替换后的单行 `FsReadMeta`；页面上是一条普通的 `Read · /tmp/…/red.png` 行，整页搜不到 `Error:`。
- **嵌套 `run_code` 调用有内容**：`# Code · Display page.html via display_file tool` 的子行下面，iframe 内真的渲染出了页面正文，且该 frame 仍带 `sandbox="allow-scripts allow-forms allow-popups"`。
- **资源路由**：`Range: bytes=4-9` → 206 + 精确 6 字节；`bytes=-4` → 尾部；`bytes=999999-` → 416 + `bytes */25515`；伪造签名、把路径换到 `/etc/passwd`、无签名 → 全部 404；POST → 405。

`tests/host/asset-route.test.ts` 把 handler 挂在真的 `node:http` 上跑真的请求：Range 的正确性无法靠解析器单测证明，必须看响应到底带了哪些字节和头。`tests/host/convert.test.ts` 用 LibreOffice 自己造 DOCX 再转回 PDF，断言产物头四字节是 `%PDF-`，并验证二次调用命中缓存不重写产物。

**两份 tsconfig 是必需的，不是洁癖。** 两个半边都在增强同一个 `@deepseek-ai/cordis` 的 `Context`，而 `sessions` 在 Host 侧是 `SessionStore`、在浏览器侧是 `ISessions`。一个同时看见两份增强的 program 会静默解析到错的那个（`skipLibCheck` 把冲突盖掉了），表现为 `ctx.sessions.binding` 不存在。

**`inject` 里不要写 `webServer`。** 未激活的条目是**硬启动失败**（`dsh: 1 entry did not activate`），不是优雅跳过——写进 `inject` 会让这个 bundle 无法与 `dsh-headless`/`acp` 组合，而不只是在那里失效。路由挂在 `ctx.inject(['webServer'], …)` 的嵌套作用域里，没有 HTTP 服务时工具照常注册，只是不铸 assetUrl。

## 两个只有真跑才会发现的坑

**嵌套 `run_code` 调用拿不到 `presentationMeta`。** 注册表只为顶层调用投影（`exec.parent === undefined`），所以模型在 `run_code` 里调 `tools.display_file` 时，卡片手上什么元数据都没有，只剩一行光秃秃的表头。修法是让模型可见的信封多带三个结构化字段（`<media>` / `<bytes>` / `<asset>`），meta 缺失时从 content 里的信封恢复——content 对嵌套调用同样会持久化。这是卡片解析**自己写的结构化信封**，不是从散文里抠 id；恢复出来的值仍然走和重放路径完全相同的校验，包括「assetUrl 必须是本插件路由」那道门。

**PDF 的 iframe 不能加 `sandbox`。** 不带 `allow-same-origin` 的 sandbox 给 frame 一个不透明 origin，而 Chrome 内置 PDF 阅读器拒绝在那里运行——frame 里显示的是「此页面已被 Chrome 屏蔽」而不是文档。PDF 本来也不需要 sandbox：它以 `application/pdf` + `nosniff` 下发，浏览器交给自己隔离的阅读器，不会在本 origin 执行任何东西。本地 HTML 正相反——那是 agent 可能刚写出来的任意脚本——所以它保留不透明 origin，并由 Host 随响应下发的 `sandbox` CSP 兜底。

## Harness 版本兼容

| 在哪 | 版本 | 证据 |
| --- | --- | --- |
| Web（`dsh --profile web`） | `0.1.0-rc.2` 至 `0.4.x`（`engines.dsh: ">=0.1.0-0 <0.5.0-0"`），包含 `0.4.0-rc.1`（`latest` / `next`）、`0.4.0-alpha.1`、`0.3.0-rc.5`（`stable` 桌面端）、`0.3.0-rc.4`（钉住版本）、`0.2.2-rc.5`、`0.1.7-rc.2` 及 `0.1.1-rc.2` 最低线 | 两份类型检查 + 184/184 测试在 `0.1.1-rc.2`、`0.1.7-rc.2`、`0.2.2-rc.5`、`0.3.0-rc.4`、`0.3.0-rc.5`、`0.4.0-alpha.1` 与 `0.4.0-rc.1` 上均通过；`0.3.0-rc.4`、`0.3.0-rc.5` 与 `0.4.0-alpha.1` 均通过严格九阶段启动冒烟（含无头 Chrome 实际挂载），`0.4.0-rc.1` 在每日 `harness@latest`/`harness@next` CI 格中通过同一冒烟 |
| 桌面版 | `stable` 更新源（`0.3.0-rc.5`，2026-12-23 发布） | 已适配 0.3.0+ 桌面端回环鉴权（`auth: 'anonymous'` + CORP）、`dshDesktop`/`dshDesktopBoot` 能力探测、`data-html-preview`、`ctx.officeKit` 与 0.3.0 主题令牌；由 macOS `desktop-bytes` 发版门禁实测 |

对 `0.3.x` 与 `0.4.x` 的兼容直接通过 `engines.dsh: ">=0.1.0-0 <0.5.0-0"` 声明，不再随着上游每个 alpha/rc 由机器人刷空版本号提交。CI 在每次 PR 上验证 `pinned`（`0.3.0-rc.4`）、`floor`（`0.1.1-rc.2`）和 `desktop`，每天对 `desktop`、`latest`、`next`、`alpha` 以及 macOS `desktop-bytes` 跑兼容性检查，只在真正出现不兼容时打开 `upstream-drift` issue。详见 [docs/harness-compatibility.zh.md](docs/harness-compatibility.zh.md)。

## 已知限制

- **只接受本地文件路径**，不接受 URL。规范值的形状留了扩展位，但 v1 没做。
- **视频/音频的时长和分辨率不在卡片头部**——那需要 ffprobe。`<video>` 元素自己会显示。
- **插件自己读取只有附件的图片时（0.1.5 及以前），对象 URL 要到插件卸载才回收**。上界是这期间显示过的不同附件数量，与出厂对话图库按会话持有的上界同量级。0.1.7 起这些图片由对话自带的加载器持有。
- 远程 workspace（后端不提供 `processPath`）上，非图片媒体没有可用通道，卡片如实显示「此文件系统后端不提供可预览的本地路径」。
- 未做视频转码：浏览器放不了的编码（例如 `.mov` 里的 ProRes）会落到 `<video>` 的降级文案上。
- 在 Web（`0.3.0+`）与桌面端，只要格式支持侧边栏预览且宿主提供 `openFile`，卡片头部都会提供**「在侧边栏预览」**（harness 自带的预览，PDF 用 PDF.js）；Web 端同时保留「在新标签打开」，桌面端则只用侧边栏预览（桌面窗口会静默拒绝应用 URL 的新标签）。卡片里的内容——图片、播放器、PDF 与文档内嵌框——在 Web 与桌面端完全一致。
- **轮次尾部需要 0.1.6 起的列表形态。** 在 0.1.2–0.1.5 上，折叠（`compact`）后的已完成轮次会把卡片留在折叠区里；想让它们保持展开，把对话视图切到 `normal`。在 0.1.6 的 `normal` 视图下，卡片会同时出现在轮次里和尾部。
- 用户展开一个已折叠的轮次时，其中展示过的文件会出现两次——工具行里一次、尾部一次——与 harness 自己的交付文件卡片相同。
- 尾部靠对话自己的过程锚点（它的 `turn-process` 轮次数据）识别插话过的轮次。如果将来的对话不再发布这份数据，插话过的轮次会把卡片显示两次——展开的工具行里一次、尾部一次——而不是丢掉它们。
