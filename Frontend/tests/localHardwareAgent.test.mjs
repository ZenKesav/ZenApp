import test from 'node:test';
import assert from 'node:assert/strict';

// Minimal browser globals for Node test environment
const storageMap = new Map();
globalThis.localStorage = {
  getItem: (k) => (storageMap.has(k) ? storageMap.get(k) : null),
  setItem: (k, v) => storageMap.set(k, String(v)),
  removeItem: (k) => storageMap.delete(k)
};
globalThis.sessionStorage = {
  getItem: () => null,
  setItem: () => {},
  removeItem: () => {}
};

const wsInstances = [];
class MockWebSocket {
  static OPEN = 1;
  static CONNECTING = 0;
  constructor(url) {
    this.url = url;
    this.readyState = MockWebSocket.OPEN;
    this.sent = [];
    wsInstances.push(this);
    queueMicrotask(() => {
      if (this.onopen) this.onopen();
    });
  }
  send(data) {
    this.sent.push(JSON.parse(data));
  }
  close() {
    this.readyState = 3;
    if (this.onclose) this.onclose();
  }
}

globalThis.WebSocket = MockWebSocket;
globalThis.window = {
  location: { hostname: '192.168.20.17', port: '3030', protocol: 'http:' }
};

const { default: localHardwareAgentService } = await import('../src/services/common/localHardwareAgentService.js');

test('localHardwareAgentService detects agent availability and lists exact Device Manager ports', async () => {
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async (url) => {
    if (url.endsWith('/health')) {
      return { ok: true, json: async () => ({ ok: true, service: 'ZenMeter Local Hardware Agent' }) };
    }
    if (url.endsWith('/ports')) {
      return {
        ok: true,
        json: async () => ({
          success: true,
          ports: [
            { path: 'COM1', friendlyName: 'Communications Port (COM1)' },
            { path: 'COM3', friendlyName: 'USB Serial Port (COM3)' }
          ]
        })
      };
    }
    if (url.endsWith('/status')) {
      return {
        ok: true,
        json: async () => ({
          success: true,
          connections: {
            optical: { connected: true, path: 'COM3', friendlyName: 'USB Serial Port (COM3)' }
          }
        })
      };
    }
    throw new Error(`Unexpected fetch URL: ${url}`);
  };

  try {
    const available = await localHardwareAgentService.checkAvailability(true);
    assert.equal(available, true);

    const ports = await localHardwareAgentService.getPorts();
    assert.deepEqual(ports.map((p) => p.friendlyName), [
      'Communications Port (COM1)',
      'USB Serial Port (COM3)'
    ]);

    const status = await localHardwareAgentService.getStatus();
    assert.equal(status.optical.connected, true);
    assert.equal(status.optical.friendlyName, 'USB Serial Port (COM3)');
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('localHardwareAgentService dispatches WebSocket PORTS_CHANGED, PORT_DISCONNECTED, and SERIAL_RX events', async () => {
  localHardwareAgentService.ensureWebSocket();
  const ws = wsInstances[wsInstances.length - 1];
  assert.ok(ws, 'Expected WebSocket instance');

  let receivedPorts = null;
  let disconnectedMsg = null;
  let rxMsg = null;

  const unsubPorts = localHardwareAgentService.onPortsChanged((ports) => {
    receivedPorts = ports;
  });
  const unsubDisc = localHardwareAgentService.onDisconnected((msg) => {
    disconnectedMsg = msg;
  });
  const unsubRx = localHardwareAgentService.onRx('laser', (msg) => {
    rxMsg = msg;
  });

  try {
    ws.onmessage({
      data: JSON.stringify({
        event: 'PORTS_CHANGED',
        ports: [{ path: 'COM4', friendlyName: 'Prolific USB-to-Serial Comm Port (COM4)' }]
      })
    });
    assert.equal(receivedPorts[0].friendlyName, 'Prolific USB-to-Serial Comm Port (COM4)');

    ws.onmessage({
      data: JSON.stringify({
        event: 'SERIAL_RX',
        role: 'laser',
        path: 'COM4',
        dataHex: '4631',
        dataText: 'F1'
      })
    });
    assert.equal(rxMsg.dataText, 'F1');

    ws.onmessage({
      data: JSON.stringify({
        event: 'PORT_DISCONNECTED',
        role: 'laser',
        path: 'COM4',
        friendlyName: 'Prolific USB-to-Serial Comm Port (COM4)',
        reason: 'device_removed'
      })
    });
    assert.equal(disconnectedMsg.reason, 'device_removed');
    assert.equal(disconnectedMsg.role, 'laser');

    // Verify writeText sends SERIAL_TX over WebSocket
    await localHardwareAgentService.writeText('laser', '987654\r');
    const lastSent = ws.sent[ws.sent.length - 1];
    assert.deepEqual(lastSent, { type: 'SERIAL_TX', role: 'laser', dataText: '987654\r' });
  } finally {
    unsubPorts();
    unsubDisc();
    unsubRx();
    ws.close();
  }
});

test('localHardwareAgentService returns false when agent is not running on operator PC', async () => {
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async () => {
    throw new Error('ECONNREFUSED');
  };

  try {
    const available = await localHardwareAgentService.checkAvailability(true);
    assert.equal(available, false);
    const ports = await localHardwareAgentService.getPorts();
    assert.deepEqual(ports, []);
  } finally {
    globalThis.fetch = originalFetch;
  }
});
