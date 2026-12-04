/**
 * Local Hardware Agent Service
 * Communicates with ZenMeter Local Hardware Agent running on the operator's PC (127.0.0.1:4199)
 * so System 2-7 can read exact Windows Device Manager COM ports & connect without Chrome's Web Serial popup.
 */

const AGENT_HTTP_URL = 'http://127.0.0.1:4199';
const AGENT_WS_URL = 'ws://127.0.0.1:4199';

class LocalHardwareAgentService {
  constructor() {
    this._available = null;
    this._lastCheckAt = 0;
    this._ws = null;
    this._wsConnecting = false;
    this._reconnectTimer = null;
    this._portsListeners = new Set();
    this._disconnectListeners = new Set();
    this._rxListeners = new Map(); // role -> Set<fn>
  }

  async checkAvailability(force = false) {
    if (typeof window === 'undefined') return false;
    const now = Date.now();
    if (!force && this._available !== null && now - this._lastCheckAt < 5000) {
      return this._available;
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 700);
    try {
      const res = await fetch(`${AGENT_HTTP_URL}/health`, {
        method: 'GET',
        signal: controller.signal
      });
      clearTimeout(timer);
      if (res.ok) {
        const data = await res.json();
        this._available = Boolean(data && data.ok);
        this._lastCheckAt = Date.now();
        if (this._available) {
          this.ensureWebSocket();
        }
        return this._available;
      }
    } catch (_) {
      clearTimeout(timer);
    }
    this._available = false;
    this._lastCheckAt = Date.now();
    return false;
  }

  isAvailableSync() {
    return Boolean(this._available);
  }

  ensureWebSocket() {
    if (typeof window === 'undefined') return;
    if (this._ws && (this._ws.readyState === WebSocket.OPEN || this._ws.readyState === WebSocket.CONNECTING)) {
      return;
    }
    if (this._wsConnecting) return;
    this._wsConnecting = true;

    try {
      const ws = new WebSocket(AGENT_WS_URL);
      this._ws = ws;

      ws.onopen = () => {
        this._wsConnecting = false;
        this._available = true;
      };

      ws.onmessage = (event) => {
        try {
          const msg = JSON.parse(event.data);
          if (!msg || !msg.event) return;

          if (msg.event === 'PORTS_CHANGED') {
            this._portsListeners.forEach((cb) => {
              try { cb(msg.ports || []); } catch (_) { }
            });
          } else if (msg.event === 'PORT_DISCONNECTED') {
            this._disconnectListeners.forEach((cb) => {
              try { cb(msg); } catch (_) { }
            });
          } else if (msg.event === 'SERIAL_RX') {
            const listeners = this._rxListeners.get(msg.role);
            if (listeners) {
              listeners.forEach((cb) => {
                try { cb(msg); } catch (_) { }
              });
            }
          }
        } catch (_) { }
      };

      ws.onclose = () => {
        this._wsConnecting = false;
        this._ws = null;
        if (this._available) {
          clearTimeout(this._reconnectTimer);
          this._reconnectTimer = setTimeout(() => {
            if (this._available) this.ensureWebSocket();
          }, 2000);
        }
      };

      ws.onerror = () => {
        this._wsConnecting = false;
      };
    } catch (_) {
      this._wsConnecting = false;
    }
  }

  async getPorts() {
    const ok = await this.checkAvailability();
    if (!ok) return [];
    const res = await fetch(`${AGENT_HTTP_URL}/ports`);
    const data = await res.json();
    if (!res.ok || !data.success) {
      throw new Error(data.message || 'Failed to list local COM ports');
    }
    return data.ports || [];
  }

  async getStatus() {
    const ok = await this.checkAvailability();
    if (!ok) return {};
    const res = await fetch(`${AGENT_HTTP_URL}/status`);
    const data = await res.json();
    if (!res.ok || !data.success) return {};
    return data.connections || {};
  }

  async connect({ role = 'optical', path, friendlyName, baudRate = 9600, dataBits = 8, parity = 'none', stopBits = 1, dtrRts = false }) {
    const res = await fetch(`${AGENT_HTTP_URL}/connect`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ role, path, friendlyName, baudRate, dataBits, parity, stopBits, dtrRts })
    });
    const data = await res.json();
    if (!res.ok || !data.success) {
      throw new Error(data.message || 'Failed to connect local COM port');
    }
    this.ensureWebSocket();
    return data;
  }

  async disconnect(role = 'optical') {
    if (!this._available) return;
    try {
      await fetch(`${AGENT_HTTP_URL}/disconnect`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ role })
      });
    } catch (_) { }
  }

  async writeHex(role, dataHex) {
    if (this._ws && this._ws.readyState === WebSocket.OPEN) {
      this._ws.send(JSON.stringify({ type: 'SERIAL_TX', role, dataHex }));
      return;
    }
    await fetch(`${AGENT_HTTP_URL}/write`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ role, dataHex })
    });
  }

  async writeText(role, dataText) {
    if (this._ws && this._ws.readyState === WebSocket.OPEN) {
      this._ws.send(JSON.stringify({ type: 'SERIAL_TX', role, dataText }));
      return;
    }
    await fetch(`${AGENT_HTTP_URL}/write`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ role, dataText })
    });
  }

  async setSignals(role, signals) {
    if (this._ws && this._ws.readyState === WebSocket.OPEN) {
      this._ws.send(JSON.stringify({ type: 'SERIAL_SIGNALS', role, signals }));
      return;
    }
    try {
      await fetch(`${AGENT_HTTP_URL}/signals`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ role, signals })
      });
    } catch (_) { }
  }

  onPortsChanged(cb) {
    this._portsListeners.add(cb);
    return () => this._portsListeners.delete(cb);
  }

  onDisconnected(cb) {
    this._disconnectListeners.add(cb);
    return () => this._disconnectListeners.delete(cb);
  }

  onRx(role, cb) {
    if (!this._rxListeners.has(role)) {
      this._rxListeners.set(role, new Set());
    }
    this._rxListeners.get(role).add(cb);
    return () => {
      const set = this._rxListeners.get(role);
      if (set) set.delete(cb);
    };
  }
}

const localHardwareAgentService = new LocalHardwareAgentService();
export default localHardwareAgentService;
