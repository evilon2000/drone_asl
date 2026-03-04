(() => {
  const DEFAULT_DOCK_SN = "8UUXN8C00A0K4A";

  const PRESETS = {
    drc_speaker_tts_set: {
      method: "drc_speaker_tts_set",
      data: {
        text: "注意安全，禁止靠近作业区域",
        repeat_times: 1
      }
    },
    drc_speaker_play_volume_set: {
      method: "drc_speaker_play_volume_set",
      data: {
        play_volume: 70
      }
    },
    drc_speaker_play_mode_set: {
      method: "drc_speaker_play_mode_set",
      data: {
        play_mode: 0
      }
    },
    drc_speaker_replay: {
      method: "drc_speaker_replay",
      data: {}
    },
    drc_speaker_play_stop: {
      method: "drc_speaker_play_stop",
      data: {}
    }
  };

  const state = {
    client: null,
    connected: false,
    logs: []
  };

  const el = {
    dockSnInput: document.getElementById("dockSnInput"),
    dockSnLabel: document.getElementById("dockSnLabel"),
    brokerUrl: document.getElementById("brokerUrl"),
    clientId: document.getElementById("clientId"),
    username: document.getElementById("username"),
    password: document.getElementById("password"),
    mockMode: document.getElementById("mockMode"),
    downTopic: document.getElementById("downTopic"),
    upTopic: document.getElementById("upTopic"),
    connStatus: document.getElementById("connStatus"),
    presetSelect: document.getElementById("presetSelect"),
    payloadEditor: document.getElementById("payloadEditor"),
    logBox: document.getElementById("logBox"),
    connectBtn: document.getElementById("connectBtn"),
    disconnectBtn: document.getElementById("disconnectBtn"),
    loadPresetBtn: document.getElementById("loadPresetBtn"),
    regenMetaBtn: document.getElementById("regenMetaBtn"),
    sendBtn: document.getElementById("sendBtn"),
    clearEditorBtn: document.getElementById("clearEditorBtn"),
    clearLogBtn: document.getElementById("clearLogBtn"),
    downloadLogBtn: document.getElementById("downloadLogBtn")
  };

  function uuid() {
    if (window.crypto && window.crypto.randomUUID) {
      return window.crypto.randomUUID();
    }
    const part = () => Math.random().toString(16).slice(2, 10);
    return `${part()}-${part()}-${part()}-${part()}-${part()}${part()}`;
  }

  function nowTag() {
    return new Date().toLocaleTimeString("zh-CN", { hour12: false });
  }

  function getDockSn() {
    return (el.dockSnInput.value || "").trim() || DEFAULT_DOCK_SN;
  }

  function updateTopics() {
    const dockSn = getDockSn();
    el.dockSnLabel.textContent = dockSn;
    el.downTopic.textContent = `thing/product/${dockSn}/drc/down`;
    el.upTopic.textContent = `thing/product/${dockSn}/drc/up`;
  }

  function setStatus(connected, label) {
    state.connected = connected;
    el.connStatus.textContent = label;
    el.connStatus.classList.toggle("badge-online", connected);
    el.connStatus.classList.toggle("badge-offline", !connected);
  }

  function writeLog(level, message, payload) {
    const line = {
      ts: nowTag(),
      level,
      message,
      payload: payload || null
    };
    state.logs.push(line);
    if (state.logs.length > 500) {
      state.logs.shift();
    }
    renderLogs();
  }

  function renderLogs() {
    const text = state.logs
      .map((item) => {
        let base = `[${item.ts}] [${item.level}] ${item.message}`;
        if (item.payload) {
          base += `\n${JSON.stringify(item.payload, null, 2)}`;
        }
        return base;
      })
      .join("\n\n");
    el.logBox.textContent = text;
    el.logBox.scrollTop = el.logBox.scrollHeight;
  }

  function buildEnvelope(method, data) {
    return {
      bid: uuid(),
      tid: uuid(),
      timestamp: Date.now(),
      method,
      data
    };
  }

  function loadPreset() {
    const presetKey = el.presetSelect.value;
    const preset = PRESETS[presetKey];
    if (!preset) {
      return;
    }
    const envelope = buildEnvelope(preset.method, preset.data);
    el.payloadEditor.value = JSON.stringify(envelope, null, 2);
  }

  function refreshMeta() {
    let payload;
    try {
      payload = JSON.parse(el.payloadEditor.value);
    } catch (err) {
      writeLog("ERROR", "JSON 解析失败，无法刷新元信息", { error: err.message });
      return;
    }
    payload.bid = uuid();
    payload.tid = uuid();
    payload.timestamp = Date.now();
    el.payloadEditor.value = JSON.stringify(payload, null, 2);
    writeLog("INFO", "已刷新 bid/tid/timestamp");
  }

  function handleIncoming(topic, rawPayload) {
    let parsed = rawPayload;
    try {
      parsed = JSON.parse(rawPayload);
    } catch (_) {
      // keep original string
    }
    writeLog("UP", `收到上行消息 @ ${topic}`, parsed);
  }

  function connectRealBroker() {
    if (!window.mqtt) {
      writeLog("ERROR", "mqtt.js 未加载，无法建立连接");
      return;
    }

    const url = el.brokerUrl.value.trim();
    if (!url) {
      writeLog("ERROR", "Broker URL 不能为空");
      return;
    }

    if (state.client) {
      try {
        state.client.end(true);
      } catch (_) {
        // ignore
      }
      state.client = null;
    }

    const opts = {
      clientId: el.clientId.value.trim() || `asl-demo-${Date.now().toString(36)}`,
      username: el.username.value.trim() || undefined,
      password: el.password.value || undefined,
      clean: true,
      connectTimeout: 5000,
      reconnectPeriod: 2000
    };

    writeLog("INFO", "正在连接 Broker...", { url, clientId: opts.clientId });
    const client = window.mqtt.connect(url, opts);
    state.client = client;

    client.on("connect", () => {
      setStatus(true, "已连接（真实 Broker）");
      const topic = el.upTopic.textContent;
      client.subscribe(topic, { qos: 0 }, (err) => {
        if (err) {
          writeLog("ERROR", "订阅上行 Topic 失败", { topic, error: err.message });
          return;
        }
        writeLog("INFO", "已订阅上行 Topic", { topic });
      });
    });

    client.on("message", (topic, message) => {
      handleIncoming(topic, message.toString());
    });

    client.on("error", (err) => {
      writeLog("ERROR", "MQTT 错误", { error: err.message });
    });

    client.on("close", () => {
      setStatus(false, "已断开");
      writeLog("INFO", "连接已关闭");
    });
  }

  function connect() {
    updateTopics();
    if (el.mockMode.checked) {
      setStatus(true, "已连接（模拟模式）");
      writeLog("INFO", "模拟模式已启用，不会连接真实 Broker");
      return;
    }
    connectRealBroker();
  }

  function disconnect() {
    if (state.client) {
      try {
        state.client.end(true);
      } catch (_) {
        // ignore
      }
      state.client = null;
    }
    setStatus(false, "已断开");
    writeLog("INFO", "连接已断开");
  }

  function simulateReply(sentPayload) {
    const topic = el.upTopic.textContent;
    const method = sentPayload && sentPayload.method ? sentPayload.method : "unknown";

    const reply = {
      tid: sentPayload.tid || uuid(),
      bid: sentPayload.bid || uuid(),
      timestamp: Date.now(),
      method,
      data: {
        result: 0,
        status: "ok",
        echo: sentPayload.data || null
      }
    };

    setTimeout(() => {
      writeLog("SIM", `模拟上行回包 @ ${topic}`, reply);
    }, 300);
  }

  function sendCommand() {
    let payload;
    try {
      payload = JSON.parse(el.payloadEditor.value);
    } catch (err) {
      writeLog("ERROR", "发送失败，JSON 非法", { error: err.message });
      return;
    }

    const topic = el.downTopic.textContent;
    const body = JSON.stringify(payload);

    if (!state.connected) {
      writeLog("ERROR", "当前未连接，请先点击连接");
      return;
    }

    if (el.mockMode.checked) {
      writeLog("DOWN", `模拟下发 @ ${topic}`, payload);
      simulateReply(payload);
      return;
    }

    if (!state.client) {
      writeLog("ERROR", "MQTT 客户端未初始化");
      return;
    }

    state.client.publish(topic, body, { qos: 0 }, (err) => {
      if (err) {
        writeLog("ERROR", "下发失败", { topic, error: err.message });
        return;
      }
      writeLog("DOWN", `已下发到 ${topic}`, payload);
    });
  }

  function clearEditor() {
    el.payloadEditor.value = "";
  }

  function clearLogs() {
    state.logs = [];
    renderLogs();
  }

  function downloadLogs() {
    const content = state.logs
      .map((item) => `${item.ts} [${item.level}] ${item.message}\n${item.payload ? JSON.stringify(item.payload) : ""}`)
      .join("\n\n");

    const blob = new Blob([content], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `asl-demo-log-${Date.now()}.txt`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  }

  function init() {
    el.clientId.value = `asl-demo-${Date.now().toString(36)}`;
    updateTopics();
    loadPreset();
    setStatus(false, "未连接");

    el.dockSnInput.addEventListener("input", updateTopics);
    el.connectBtn.addEventListener("click", connect);
    el.disconnectBtn.addEventListener("click", disconnect);
    el.loadPresetBtn.addEventListener("click", loadPreset);
    el.regenMetaBtn.addEventListener("click", refreshMeta);
    el.sendBtn.addEventListener("click", sendCommand);
    el.clearEditorBtn.addEventListener("click", clearEditor);
    el.clearLogBtn.addEventListener("click", clearLogs);
    el.downloadLogBtn.addEventListener("click", downloadLogs);

    writeLog("INFO", "Demo 已就绪。默认 Dock SN 已设置。", {
      dockSn: DEFAULT_DOCK_SN,
      downTopic: el.downTopic.textContent,
      upTopic: el.upTopic.textContent
    });
  }

  init();
})();
