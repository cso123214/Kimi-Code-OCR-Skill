---
name: ocr
description: 调用 OCR 插件工具 ocr_parse 把本地 PDF、图片或 URL 识别成 Markdown（默认云端 PaddleOCR-VL-1.8 API，支持公式、表格、手写）。当用户要求读取 PDF/图片文字、转 Markdown、识别公式/表格/手写笔记时使用。
---

# OCR 流程

1. 拿到输入：本地文件绝对路径（PDF/PNG/JPG）或 http(s) URL。
2. 调用 `ocr_parse(source=<路径或URL>)`，返回内容为 Markdown 正文，末尾附带 `<kimi-ocr-meta>` JSON（provider、model、pages、savedFiles）。
3. 需要识别图表时传 `optionalPayload: {"useChartRecognition": true}`；版面矫正传 `useDocUnwarping: true`。
4. 需要多页合并保存为一个 md 传 `mergePages: true`；临时不想写文件传 `save: false`。
5. 查看配置（provider、输出目录、token 是否已填）调用 `ocr_config`。

## 配置

- 配置文件：`%KIMI_CODE_HOME%/kimi-ocr/config.json`（默认 `%USERPROFILE%\.kimi-code\kimi-ocr\config.json`），模板见源码目录 `config.example.json`。
- `provider: "aistudio"`：飞桨星河 PaddleOCR API，填 `aistudio.token`（https://aistudio.baidu.com/paddleocr 申请）。
- `provider: "generic"`：通用 HTTP OCR API，填 `generic.url`、`apiKey`、`fields` 和 `markdownPath`（点路径，如 `data.markdown`）。
- `output.saveToDisk` 默认 true，结果保存到 `output.dir`（默认 `<配置目录>/output`）。

## 失败处理

- 工具返回 `isError: true` 时，把错误信息如实告诉用户（常见：token 未配置/过期、文件不存在、任务超时）。

## OCR 意图强制调用（v0.2.2）

- 用户提问命中 OCR 关键词（识别图中/图片/PDF 的文字、英文、字母、表格、公式、手写体、OCR、转 Markdown 等）时，UserPromptSubmit 钩子向会话注入强制规则：必须调用 `ocr_parse`，禁止 `ReadMediaFile` 和视觉直读；`ReadMediaFile` 会被 PreToolUse 钩子拦截。
- 未命中关键词的提问不注入规则、不拦截，模型可自主决定是否调用 `ocr_parse`。
- 会话结束/中断自动清理强制状态。单测：`node test/hooks-test.mjs`。

## 设置界面

插件会在 Kimi Code 设置 → 插件 → 我的插件 → 自定义的 Kimi OCR 条目下注入「OCR AccessToken」输入框（由 `ui-install.mjs` 注入 boot.js）。保存后提示用户完全退出并重启 Kimi Code 生效。
