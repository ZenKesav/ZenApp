const test = require('node:test');
const assert = require('node:assert/strict');
const { EventEmitter } = require('node:events');
const path = require('node:path');
const { WebSocket, WebSocketServer } = require(path.resolve(__dirname, '../Backend/node_modules/ws'));
const { createAgentServer, extractComNumber, normalizePortInfo } = require('./server');

function createMockSerialPortClass(initialPorts) {
  let currentPorts = [...initialPorts];
  const createdInstances = [];

  class MockSerialPort extends EventEmitter {
    constructor(options) {
      super();
      this.options = options;
      this.path = options.path;
      this.isOpen = false;
      this.written = [];
      this.signals = null;
      this.openCount = 0;
      createdInstances.push(this);
    }

    open(cb) {
      this.isOpen = true;
      this.openCount += 1;
      cb(null);
    }

    set(sig, cb) {
      this.signals = sig;
      if (cb) cb(null);
    }

    write(buf) {
      this.written.push(Buffer.from(buf));
    }

    close(cb) {
      this.isOpen = false;
      if (cb) cb(null);
    }

    static async list() {
      return currentPorts;
    }
  }

  return {
    MockSerialPort,
    setPorts(next) {
      currentPorts = [...next];
    },
    getInstances() {
      return createdInstances;
    }
  };
}

async function startTestServer(mockPorts) {
  const mock = createMockSerialPortClass(mockPorts);
  const agent = createAgentServer({
    SerialPortClass: mock.MockSerialPort,
    WebSocketServerClass: WebSocketServer,
    pollIntervalMs: 0 // manual pollOnce() in tests for deterministic timing
  });

  await new Promise((resolve) => agent.server.listen(0, '127.0.0.1', resolve));
  const { port } = agent.server.address();
  const baseUrl = `http://127.0.0.1:${port}`;
  const wsUrl = `ws://127.0.0.1:${port}`;

  return { agent, mock, baseUrl, wsUrl };
}

test('helper utilities extract COM numbers and normalize Device Manager names', () => {
  assert.equal(extractComNumber('COM12'), 12);
  assert.equal(extractComNumber('USB Serial Port (COM4)'), 4);
  assert.equal(extractComNumber('invalid'), 9999);

  const normalized = normalizePortInfo({
    path: 'COM3',
    friendlyName: 'USB Serial Port (COM3)',
    manufacturer: 'FTDI'
  });
  assert.equal(normalized.path, 'COM3');
  assert.equal(normalized.friendlyName, 'USB Serial Port (COM3)');
});

test('GET /health returns ok with Private Network Access & CORS headers', async () => {
  const { agent, baseUrl } = await startTestServer([]);
  try {
    const res = await fetch(`${baseUrl}/health`);
    assert.equal(res.status, 200);
    assert.equal(res.headers.get('access-control-allow-origin'), '*');
    assert.equal(res.headers.get('access-control-allow-private-network'), 'true');
    const body = await res.json();
    assert.equal(body.ok, true);
    assert.equal(body.service, 'ZenMeter Local Hardware Agent');
  } finally {
    await agent.stop();
  }
});

test('GET /ports lists exact Device Manager names sorted by COM number and filters Bluetooth', async () => {
  const { agent, baseUrl } = await startTestServer([
    { path: 'COM10', friendlyName: 'Prolific USB-to-Serial Comm Port (COM10)', manufacturer: 'Prolific' },
    { path: 'COM3', friendlyName: 'USB Serial Port (COM3)', manufacturer: 'FTDI' },
    { path: 'COM1', friendlyName: 'Communications Port (COM1)', manufacturer: 'Microsoft' },
    { path: 'COM8', friendlyName: 'Standard Serial over Bluetooth link (COM8)', manufacturer: 'Microsoft' }
  ]);

  try {
    const res = await fetch(`${baseUrl}/ports`);
    const body = await res.json();
    assert.equal(body.success, true);
    assert.deepEqual(
      body.ports.map((p) => p.friendlyName),
      [
        'Communications Port (COM1)',
        'USB Serial Port (COM3)',
        'Prolific USB-to-Serial Comm Port (COM10)'
      ]
    );
  } finally {
    await agent.stop();
  }
});

test('POST /connect opens optical & laser separately, rejects duplicate port, and survives F5 reload via GET /status', async () => {
  const { agent, mock, baseUrl } = await startTestServer([
    { path: 'COM3', friendlyName: 'USB Serial Port (COM3)', manufacturer: 'FTDI' },
    { path: 'COM4', friendlyName: 'Prolific USB-to-Serial Comm Port (COM4)', manufacturer: 'Prolific' }
  ]);

  try {
    // Connect optical to COM3
    const optRes = await fetch(`${baseUrl}/connect`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ role: 'optical', path: 'COM3', friendlyName: 'USB Serial Port (COM3)', baudRate: 9600 })
    });
    assert.equal(optRes.status, 200);
    const optBody = await optRes.json();
    assert.equal(optBody.connected, true);
    assert.equal(optBody.friendlyName, 'USB Serial Port (COM3)');

    // Laser cannot steal COM3 while optical holds it
    const conflictRes = await fetch(`${baseUrl}/connect`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ role: 'laser', path: 'COM3', friendlyName: 'USB Serial Port (COM3)', baudRate: 9600 })
    });
    assert.equal(conflictRes.status, 400);

    // Connect laser to COM4
    const lasRes = await fetch(`${baseUrl}/connect`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ role: 'laser', path: 'COM4', friendlyName: 'Prolific USB-to-Serial Comm Port (COM4)', baudRate: 9600 })
    });
    assert.equal(lasRes.status, 200);

    // Simulate page reload (F5): GET /status still shows both open
    const statusRes = await fetch(`${baseUrl}/status`);
    const statusBody = await statusRes.json();
    assert.equal(statusBody.connections.optical.connected, true);
    assert.equal(statusBody.connections.optical.friendlyName, 'USB Serial Port (COM3)');
    assert.equal(statusBody.connections.laser.connected, true);
    assert.equal(statusBody.connections.laser.friendlyName, 'Prolific USB-to-Serial Comm Port (COM4)');

    // Re-calling /connect for the same port reuses existing SerialPort instance (does not reopen)
    const instanceCountBefore = mock.getInstances().length;
    await fetch(`${baseUrl}/connect`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ role: 'optical', path: 'COM3', friendlyName: 'USB Serial Port (COM3)', baudRate: 9600 })
    });
    assert.equal(mock.getInstances().length, instanceCountBefore);
  } finally {
    await agent.stop();
  }
});

test('Device Manager removal disconnects the port, broadcasts PORT_DISCONNECTED, and does NOT auto-connect', async () => {
  const { agent, mock, baseUrl, wsUrl } = await startTestServer([
    { path: 'COM3', friendlyName: 'USB Serial Port (COM3)', manufacturer: 'FTDI' },
    { path: 'COM4', friendlyName: 'Prolific USB-to-Serial Comm Port (COM4)', manufacturer: 'Prolific' }
  ]);

  const ws = new WebSocket(wsUrl);
  const events = [];
  await new Promise((resolve) => {
    ws.on('open', resolve);
    ws.on('message', (raw) => events.push(JSON.parse(raw.toString())));
  });

  try {
    await fetch(`${baseUrl}/connect`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ role: 'optical', path: 'COM3', friendlyName: 'USB Serial Port (COM3)', baudRate: 9600 })
    });

    // Unplug COM3 from Windows Device Manager (COM4 remains available)
    mock.setPorts([{ path: 'COM4', friendlyName: 'Prolific USB-to-Serial Comm Port (COM4)', manufacturer: 'Prolific' }]);
    await agent.pollOnce();

    // Wait briefly for WS delivery
    await new Promise((r) => setTimeout(r, 50));

    const discEvent = events.find((e) => e.event === 'PORT_DISCONNECTED' && e.role === 'optical');
    assert.ok(discEvent, 'Expected PORT_DISCONNECTED event');
    assert.equal(discEvent.reason, 'device_removed');
    assert.equal(discEvent.path, 'COM3');

    // Verify status is now empty (did NOT auto-connect to COM4)
    const statusRes = await fetch(`${baseUrl}/status`);
    const statusBody = await statusRes.json();
    assert.equal(statusBody.connections.optical, undefined);
  } finally {
    ws.close();
    await agent.stop();
  }
});

test('TX/RX works over HTTP POST /write and WebSocket SERIAL_RX', async () => {
  const { agent, mock, baseUrl, wsUrl } = await startTestServer([
    { path: 'COM4', friendlyName: 'Prolific USB-to-Serial Comm Port (COM4)', manufacturer: 'Prolific' }
  ]);

  const ws = new WebSocket(wsUrl);
  const events = [];
  await new Promise((resolve) => {
    ws.on('open', resolve);
    ws.on('message', (raw) => events.push(JSON.parse(raw.toString())));
  });

  try {
    await fetch(`${baseUrl}/connect`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ role: 'laser', path: 'COM4', friendlyName: 'Prolific USB-to-Serial Comm Port (COM4)', baudRate: 9600 })
    });

    // Write ASCII text via POST /write
    const writeRes = await fetch(`${baseUrl}/write`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ role: 'laser', dataText: '123456\r' })
    });
    assert.equal(writeRes.status, 200);
    const portInstance = mock.getInstances()[0];
    assert.equal(portInstance.written[0].toString('utf8'), '123456\r');

    // Simulate incoming bytes from Laser machine
    portInstance.emit('data', Buffer.from('F1', 'utf8'));
    await new Promise((r) => setTimeout(r, 50));

    const rxEvent = events.find((e) => e.event === 'SERIAL_RX' && e.role === 'laser');
    assert.ok(rxEvent, 'Expected SERIAL_RX event');
    assert.equal(rxEvent.dataText, 'F1');
    assert.equal(rxEvent.dataHex, '4631');
  } finally {
    ws.close();
    await agent.stop();
  }
});
