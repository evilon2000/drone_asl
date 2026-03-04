# ASL1 Demo

位置：`G:\CODEX\ASL\demo`

## 功能

- 默认 Dock SN：`8UUXN8C00A0K4A`
- 自动计算 DRC Topic：
  - 下行：`thing/product/{dockSn}/drc/down`
  - 上行：`thing/product/{dockSn}/drc/up`
- 提供 ASL 常用指令模板（可编辑 JSON）：
  - `drc_speaker_tts_set`
  - `drc_speaker_play_volume_set`
  - `drc_speaker_play_mode_set`
  - `drc_speaker_replay`
  - `drc_speaker_play_stop`
- 支持两种运行方式：
  - 模拟模式（无需 MQTT Broker）
  - 真实 MQTT Broker（WebSocket）

## 启动

在 PowerShell 执行：

```powershell
cd G:\CODEX\ASL\demo
python -m http.server 18890 --bind 127.0.0.1
```

浏览器打开：

- <http://127.0.0.1:18890>

## 使用建议

1. 先用模拟模式验证交互流程与消息结构。
2. 再关闭模拟模式，填入你实际 Broker 的 `ws://` 或 `wss://` 地址进行联调。
3. 若协议字段与固件版本不一致，可直接在 JSON 编辑器修改后发送。
