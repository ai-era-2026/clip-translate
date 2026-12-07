# ClipTranslate 剪贴板中英互译

一个常驻托盘的小工具，复制文字就自动翻译，帮你在日常阅读里学英文。Windows 和 macOS 共用一套代码（Tauri 2 + React/TypeScript）。

## 功能（MVP）

- **自动判断语种：** 中文字符占比超过 30% 就翻成英文，否则翻成中文。
- **剪贴板监听：** 每 500ms 检查一次剪贴板，文本有变化才翻译。网址、文件路径、邮箱、像密码的字符串和超过 2000 字的长文本会自动跳过。
- **两种触发方式：** 「复制后自动翻译」开关（托盘菜单和窗口右上角都能切换），关掉后只在按快捷键时翻译。默认快捷键是 `Ctrl+Shift+T`（Mac 上是 `⌘⇧T`），可以在设置里改。
- **学习卡片：** 用 LLM（DeepSeek 或 Claude）翻译时，除了译文，还会给出音标、词性释义、例句、常见搭配和学习提示；中文翻英文时会额外给出 2 到 3 种更地道的说法，并说明区别。
- **备用引擎：** 主引擎出错时自动改用 DeepL（需要填 DeepL Key，免费版即可），DeepL 只返回译文。
- **英文朗读：** 用系统自带语音（Mac 的系统语音、Windows 的 SAPI/OneCore 语音），可以选声音、调语速，也可以翻译后自动朗读。单词、整句、例句和搭配都能点 🔊 朗读。
- **托盘常驻：** 关闭窗口只是隐藏，程序继续在托盘运行；按 `Esc` 也能隐藏。支持开机自启。

接下来的阶段：生词本（SQLite）+ SM-2 间隔复习、每日复习提醒、CSV/Anki 导出、学习统计、macOS 签名公证。

## 使用前准备：API Key

第一次打开会直接进入设置页，至少填一个 Key：

| 引擎 | 在哪里申请 | 说明 |
| --- | --- | --- |
| DeepSeek（默认，推荐） | https://platform.deepseek.com | 国内直连，中英翻译质量好，费用很低。接口兼容 OpenAI，可以改成其他兼容服务的地址和模型名。 |
| Claude | https://platform.claude.com | 默认模型 `claude-haiku-5-5`，可在设置里修改。 |
| DeepL（备用） | https://www.deepl.com/pro-api | 免费版每月 50 万字符，Key 以 `:fx` 结尾。 |

Key 保存在本机配置目录的 `settings.json` 里（macOS：`~/Library/Application Support/com.aiera.cliptranslate/`，Windows：`%APPDATA%\com.aiera.cliptranslate\`），不会上传到别处，只会发给你选的翻译服务。

## 开发环境

两个系统都需要：

- [Node.js](https://nodejs.org) 20 或更新版本
- [Rust](https://rustup.rs)（stable）

### macOS

```bash
xcode-select --install          # Xcode 命令行工具
```

### Windows

- 安装 [Microsoft C++ Build Tools](https://visualstudio.microsoft.com/visual-cpp-build-tools/)，勾选「使用 C++ 的桌面开发」。
- WebView2：Windows 10/11 一般已经自带。

### 运行和打包

```bash
npm install
npm run tauri dev               # 开发模式，带热更新
npm run tauri build             # 打包安装程序
```

打包结果在 `src-tauri/target/release/bundle/` 下：macOS 是 `.dmg` / `.app`，Windows 是 `.msi` 和 NSIS `.exe` 安装包。

在 Mac 上打通用包（同时支持 Apple 芯片和 Intel）：

```bash
rustup target add aarch64-apple-darwin x86_64-apple-darwin
npm run tauri build -- --target universal-apple-darwin
```

### 测试

```bash
cargo test --manifest-path src-tauri/Cargo.toml   # 语种判断、剪贴板过滤、结果解析
npm run typecheck
```

## 自动构建（GitHub Actions）

`.github/workflows/build.yml` 在每次推送到 `main` 和每个 PR 上运行：先在 Linux 上跑测试，再分别在 macOS 和 Windows 上打包，安装包在 Actions 运行页面底部的 Artifacts 里下载（`ClipTranslate-macos`、`ClipTranslate-windows`）。

## 未签名安装包的提示

默认构建出来的安装包没有代码签名：

- **macOS：** 第一次打开时右键点 App 选「打开」，或者运行 `xattr -cr /Applications/ClipTranslate.app`。
- **Windows：** SmartScreen 弹出提示时点「更多信息」→「仍要运行」。
- **Windows 11 开了「智能应用控制」（Smart App Control）时：** 未签名的程序会被直接拦截，没有「仍要运行」。要么给程序签名（见下一节），要么在「设置 → 隐私和安全性 → Windows 安全中心 → 应用和浏览器控制 → 智能应用控制设置」里把它关掉。

## Windows 代码签名（可选）

CI 已经内置了 [Azure Artifact Signing](https://learn.microsoft.com/azure/artifact-signing/quickstart)（原名 Trusted Signing）的签名步骤。仓库里配好下面的 Secrets 和 Variables 后，Windows 构建会自动给 `clip-translate.exe`、`.msi` 和 NSIS `.exe` 签名，并检查签名是否有效；没配就照常构建未签名的包。

> **先确认能不能申请：** 公共信任证书只对以下申请人开放：个人开发者需要在**美国或加拿大**；公司需要注册在美国、加拿大、欧盟、英国、澳大利亚、新西兰、日本、韩国、新加坡、瑞士、挪威或以色列。中国大陆的个人和公司目前都不在名单里，这种情况需要改用传统 CA（如 Certum、Sectigo、DigiCert）的代码签名证书，CI 要另外接入。

### 1. 在 Azure 里准备

1. 注册 Azure 订阅，在「订阅 → 资源提供程序」里注册 `Microsoft.CodeSigning`。
2. 创建 **Artifact Signing 帐户**，选一个区域（记下它的 Endpoint，例如 East US 是 `https://eus.codesigning.azure.net`），价格层选 Basic 就够。
3. 在帐户的「Identity validations」里提交身份验证（个人选 Individual Developer，公司选 Organization，类型选 Public），一般需要 1 到 30 个工作日。
4. 验证通过后，在「Certificate profiles」里创建一个 **Public Trust** 类型的证书配置，记下名字。
5. 在 Microsoft Entra ID 里新建一个「应用注册」，给它创建一个客户端密码；然后在 Artifact Signing 帐户（或证书配置）的「访问控制 (IAM)」里，把签名角色（Artifact Signing Certificate Profile Signer）分配给这个应用。

### 2. 在 GitHub 仓库里配置

在仓库的 **Settings → Secrets and variables → Actions** 里添加：

| 类型 | 名称 | 内容 |
| --- | --- | --- |
| Secret | `AZURE_CLIENT_ID` | 应用注册的「应用程序(客户端) ID」 |
| Secret | `AZURE_CLIENT_SECRET` | 应用注册的客户端密码 |
| Secret | `AZURE_TENANT_ID` | 「目录(租户) ID」 |
| Variable | `AZURE_SIGNING_ENDPOINT` | 帐户的 Endpoint，例如 `https://eus.codesigning.azure.net` |
| Variable | `AZURE_SIGNING_ACCOUNT` | Artifact Signing 帐户名 |
| Variable | `AZURE_SIGNING_PROFILE` | 证书配置名 |

配好后重新运行一次 Build 工作流即可。在 Windows 上右键安装包 →「属性 →数字签名」能看到签名者。

### 本地签名

在 Windows 上本地打包时，安装 `cargo install artifact-signing-cli`，设置上面三个 `AZURE_*` 环境变量，再新建 `src-tauri/tauri.windows.conf.json`（已加入 .gitignore）：

```json
{
  "bundle": {
    "windows": {
      "signCommand": "artifact-signing-cli -e https://eus.codesigning.azure.net -a 帐户名 -c 证书配置名 -d ClipTranslate %1"
    }
  }
}
```

然后照常 `npm run tauri build`。

## 项目结构

```
src/                    前端（React）
  App.tsx               主窗口：输入框、翻译结果、标签切换
  ResultCard.tsx        学习卡片（译文、音标、释义、例句、搭配、地道说法）
  SettingsPanel.tsx     设置页
  tts.ts                英文朗读（Web Speech API → 系统语音）
src-tauri/src/          后端（Rust）
  lib.rs                托盘、剪贴板监听、全局快捷键、命令
  detect.rs             语种判断
  clip_filter.rs        哪些剪贴板内容值得自动翻译
  translate.rs          DeepSeek / Claude / DeepL 引擎和自动降级
  settings.rs           设置读写
```
