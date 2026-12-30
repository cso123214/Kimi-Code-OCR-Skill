# Kimi-Code-OCR-Skill

Kimi Code 插件：调用 **PaddleOCR-VL-1.8** 云端 API，把本地 PDF / 图片识别成 Markdown，支持**公式、表格、手写体、中英文**。

- 默认使用飞桨星河 PaddleOCR API（`https://paddleocr.aistudio-app.com/api/v2/ocr/jobs`，模型 `PaddleOCR-VL-1.8`）
- 也可切换为通用 HTTP OCR API（自填 URL、Key、表单字段、返回 Markdown 的 JSON 路径）
- 结果默认落盘保存为 Markdown（可配置）
- 提供设置页内填写 AccessToken 的输入框（需执行一次 `ui-install.mjs`）
- 对话中提到「识别图中的文字 / 识别 PDF 中的表格 / 手写体识别」等意图时，自动强制调用 OCR 插件，而不是让模型用视觉直读

📦 发布包下载：[Releases](https://github.com/cso123214/Kimi-Code-OCR-Skill/releases)（zip 附件可直接粘贴到「安装自定义插件」）

## 环境要求

- Kimi Code 桌面版（Windows / macOS / Linux）
- Node.js 18+（终端里能执行 `node -v`）
- 飞桨星河 AccessToken（40 位十六进制字符串）

## 获取 AccessToken

1. 打开 <https://aistudio.baidu.com/paddleocr>
2. 登录后按页面提示申请 AccessToken
3. 复制保存好（40 位，只包含 0-9、a-f）

## 安装

### 方式一：在 Kimi Code 里贴仓库链接安装（推荐）

1. 打开 Kimi Code → **设置** → **插件** → **我的插件** → 右上角 **「安装自定义插件」**
2. 粘贴仓库地址并点击安装：

   ```
   https://github.com/cso123214/Kimi-Code-OCR-Skill
   ```

3. 安装完成后，打开终端（Windows 用 PowerShell / CMD / Git Bash 均可）执行下面命令，把 Token 输入框注入 Kimi Code 设置页：

   ```bash
   node "%USERPROFILE%\.kimi-code\plugins\managed\kimi-ocr\ui-install.mjs"
   ```

   - 看到输出里 `"ok": true` 即成功。
   - 如果你自定义了 `KIMI_CODE_HOME` 环境变量，把上面的 `%USERPROFILE%\.kimi-code` 换成你的 `KIMI_CODE_HOME` 路径。
   - 如果提示找不到 `boot.js`，用 `--boot` 手动指定，例如：
     `node "%USERPROFILE%\.kimi-code\plugins\managed\kimi-ocr\ui-install.mjs" --boot "D:\KimiCode\Kimi Code\resources\desktop-dist\boot.js"`

4. **完全退出并重启 Kimi Code**（注意托盘图标也要退出）
5. 打开 **设置 → 插件 → 我的插件 → 自定义 → Kimi OCR**，下方会出现「OCR AccessToken」输入框，粘贴 AccessToken → 点击 **保存**
6. 再**完全退出并重启 Kimi Code** 生效

> 说明：Kimi Code 的「安装自定义插件」只负责拉取插件文件并登记，不会自动执行插件目录里的安装脚本，所以第 3 步需要手动执行一次。
> 该步骤可重复执行；Kimi Code 自动更新覆盖 `boot.js` 后，重新执行一次第 3 步即可。

### 方式二：手动安装（开发者）

```bash
git clone https://github.com/cso123214/Kimi-Code-OCR-Skill.git
cd Kimi-Code-OCR-Skill
node install.mjs --token <你的 AccessToken>
node ui-install.mjs
```

然后完全退出并重启 Kimi Code。

### 方式三：不改设置页，直接写配置文件

完成方式一的第 1-2 步后，创建/编辑 `%USERPROFILE%\.kimi-code\kimi-ocr\config.json`（若自定义了 `KIMI_CODE_HOME` 则在其下 `kimi-ocr\config.json`）：

```json
{
  "provider": "aistudio",
  "aistudio": {
    "token": "<你的 AccessToken>"
  }
}
```

未写的字段会自动使用默认值。保存后重启 Kimi Code 即可。

## 使用

安装并配置好后，直接在对话里说：

- 「识别这张图片里的文字」+ 图片
- 「把 `D:\docs\a.pdf` 识别成 Markdown」
- 「识别 PDF 中的表格」
- 「手写体识别：`D:\notes\page1.jpg`」

插件会根据关键词自动强制调用 OCR 工具 `ocr_parse`；其他时候模型可以自主决定是否调用。

也可以在对话中直接查看配置：`ocr_config`。

## 配置说明

配置文件位置：`%KIMI_CODE_HOME%\kimi-ocr\config.json`（默认 `%USERPROFILE%\.kimi-code\kimi-ocr\config.json`），模板见 [`config.example.json`](config.example.json)。

```jsonc
{
  "provider": "aistudio",              // aistudio | generic
  "aistudio": {
    "baseUrl": "https://paddleocr.aistudio-app.com/api/v2/ocr/jobs",
    "token": "...",                    // 星河 AccessToken；也可用环境变量 PADDLEOCR_AISTUDIO_TOKEN
    "model": "PaddleOCR-VL-1.8",
    "optionalPayload": {
      "useDocOrientationClassify": false,
      "useDocUnwarping": false,
      "useChartRecognition": false
    },
    "pollIntervalMs": 3000,
    "timeoutMs": 600000
  },
  "generic": {
    "url": "https://example.com/ocr",
    "method": "POST",
    "apiKey": "",
    "apiKeyHeader": "Authorization",
    "apiKeyPrefix": "Bearer ",
    "fileField": "file",
    "fields": { "lang": "zh" },
    "responseType": "json",            // json | text
    "markdownPath": "data.markdown"    // 返回 JSON 中 Markdown 的点路径，支持 a.b[0].c
  },
  "output": {
    "saveToDisk": true,                // 默认落盘保存
    "dir": "",                         // 空 = <配置目录>/output
    "mergePages": false,               // 多页合并成一个 md
    "saveImages": false,
    "includeMeta": true                // 返回末尾附加 <kimi-ocr-meta> JSON
  },
  "bridge": {
    "port": 18897                      // 设置页保存 Token 用的本机配置桥端口
  }
}
```

## 工具

- `ocr_parse({ source, model?, save?, outputDir?, mergePages?, saveImages?, optionalPayload?, provider? })`
  - `source`：本地绝对路径或 http(s) URL
  - 返回：Markdown 正文 +（可选）`<kimi-ocr-meta>` 元数据（provider / model / pages / savedFiles）
- `ocr_config()`：查看脱敏后的当前配置

## 目录结构

```
kimi.plugin.json              官方插件清单（MCP server + skill + hooks）
server.mjs                    MCP stdio server（工具：ocr_parse / ocr_config；本机配置桥 127.0.0.1:18897）
lib/config.mjs                配置加载（KIMI_CODE_HOME/kimi-ocr/config.json，支持环境变量覆盖）
lib/providers/aistudio.mjs    星河异步任务 API（提交 → 轮询 → 下载 JSONL）
lib/providers/generic.mjs     通用 HTTP OCR
lib/output.mjs                结果落盘（md 分页/合并、可选图片）
hooks/ocr-intent.mjs          UserPromptSubmit：命中 OCR 意图时注入强制调用规则
hooks/ocr-guard-read-image.mjs PreToolUse：强制状态下拦截 ReadMediaFile
hooks/ocr-clear.mjs           Stop / Interrupt：清理强制状态
skills/ocr/SKILL.md           给 Kimi Code 的使用说明
ui/boot-patch.js              设置页 Token 输入框补丁
ui-install.mjs                注入补丁到 Kimi Code boot.js
ui-status.mjs / ui-restore.mjs 查看 / 还原注入状态
install.mjs / restore.mjs / status.mjs   手动安装 / 卸载 / 状态检查
test/                         测试脚本
config.example.json           配置模板
```

## 卸载

1. 还原 Kimi Code 界面补丁：`node ui-restore.mjs`
2. 在 Kimi Code **设置 → 插件 → 我的插件 → 自定义 → Kimi OCR** 点击卸载
3. （可选）删除配置目录 `%KIMI_CODE_HOME%\kimi-ocr`

## 常见问题

- **设置页没有出现「OCR AccessToken」输入框**：确认已执行 `ui-install.mjs`，并且**完全退出**（含托盘）后重启 Kimi Code；Kimi Code 自动更新后需重新执行一次 `ui-install.mjs`。
- **保存 Token 时提示「未检测到 OCR 配置服务（127.0.0.1:18897）」**：确认插件已启用并重启 Kimi Code，配置桥由插件的 MCP 服务提供。
- **`node` 不是内部或外部命令**：安装 Node.js 18+ 后重新打开终端。
- **`ui-install.mjs` 提示找不到 boot.js**：用 `--boot "<Kimi Code 安装目录>\resources\desktop-dist\boot.js"` 指定。
- **Token 校验失败**：AccessToken 为 40 位十六进制（0-9、a-f），注意不要少复制或多复制。
- **插件工具没生效**：`/plugins reload` 或重启 Kimi Code；新会话才会加载新的系统提示词。
- **更新插件时提示 `EBUSY: resource busy or locked`（Windows）**：插件正在运行会锁住插件目录。先完全退出 Kimi Code，再在界面里重装；或在源码目录执行 `git pull && node install.mjs` 后重启。

## 备注

- 官方另有 `paddleocr-mcp`（uvx 运行）可直接作为 MCP server；本插件用自带 Node 服务，无需 uvx。
- 插件清单声明 `license: MIT`。
