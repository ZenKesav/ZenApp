const http = require('http');
const os = require('os');

const DEFAULT_PORT = Number(process.env.LOCAL_AGENT_PORT || 4199);
const HOST = '127.0.0.1';
const NON_USB_PATTERN = /(bluetooth|blth|buds|airpods|incoming-port|rfcomm|debug-console|wlan|dialup)/i;

function extractComNumber(val) {
  const m = String(val || '').match(/COM(\d+)/i);
  return m ? Number(m[1]) : 9999;
}

function normalizePortInfo(p) {
  const path = String(p.path || '').trim();
  const friendlyName = String(p.friendlyName || '').trim()
    || (p.manufacturer ? `${p.manufacturer} (${path})` : `USB Serial Port (${path})`);
  return {
    path,
    friendlyName,
    manufacturer: p.manufacturer || null,
    serialNumber: p.serialNumber || null,
    vendorId: p.vendorId || null,
    productId: p.productId || null
  };
}

function setCorsHeaders(res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Private-Network', 'true');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, DELETE, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
  res.setHeader('Content-Type', 'application/json');
}

function readJsonBody(req) {
  return new Promise((resolve, reject) => {
    let body = '';
    req.on('data', (chunk) => {
      body += chunk.toString();
      if (body.length > 1024 * 1024) {
        reject(new Error('Request body too large'));
      }
    });
    req.on('end', () => {
      if (!body.trim()) return resolve({});
      try {
        resolve(JSON.parse(body));
      } catch (err) {
        reject(new Error('Invalid JSON payload'));
      }
    });
    req.on('error', reject);
  });
}

function createAgentServer({
  SerialPortClass = null,
  WebSocketServerClass = null,
  pollIntervalMs = 1500
} = {}) {
  const SerialPortImpl = SerialPortClass || require('serialport').SerialPort;
  const WebSocketServerImpl = WebSocketServerClass || require('ws').WebSocketServer;

  // Active serial connections keyed by role: 'optical', 'laser', 'jig', etc.
  const activeConnections = new Map();
  let lastPortSignature = '';
  let lastPorts = [];
  let wss = null;
  let pollTimer = null;

  async function scanDeviceManagerPorts() {
    const raw = await SerialPortImpl.list();
    const seen = new Set();
    const ports = [];

    for (const p of raw) {
      const rawPath = String(p.path || '').trim();
      const rawFriendly = String(p.friendlyName || '').trim();
      if (!rawPath || seen.has(rawPath.toUpperCase())) continue;
      if (NON_USB_PATTERN.test(rawPath) || NON_USB_PATTERN.test(rawFriendly)) continue;

      seen.add(rawPath.toUpperCase());
      ports.push(normalizePortInfo(p));
    }

    ports.sort((a, b) => extractComNumber(a.path) - extractComNumber(b.path));
    return ports;
  }

  function getStatusSnapshot() {
    const connections = {};
    for (const [role, conn] of activeConnections.entries()) {
      connections[role] = {
        connected: Boolean(conn.port && conn.port.isOpen),
        path: conn.path,
        friendlyName: conn.friendlyName,
        config: conn.config,
        connectedAt: conn.connectedAt
      };
    }
    return connections;
  }

  function broadcast(payload) {
    if (!wss) return;
    const msg = JSON.stringify(payload);
    for (const client of wss.clients) {
      if (client.readyState === 1) {
        try {
          client.send(msg);
        } catch (_) { }
      }
    }
  }

  async function closeRoleConnection(role, reason = 'manual_disconnect') {
    const conn = activeConnections.get(role);
    if (!conn) return false;

    activeConnections.delete(role);
    const { port, path, friendlyName } = conn;

    if (port) {
      port.removeAllListeners('close');
      port.removeAllListeners('error');
      port.removeAllListeners('data');
      if (port.isOpen) {
        await new Promise((resolve) => {
          try {
            port.close(() => resolve());
          } catch (_) {
            resolve();
          }
        });
      }
    }

    broadcast({
      event: 'PORT_DISCONNECTED',
      role,
      path,
      friendlyName,
      reason
    });
    return true;
  }

  async function openRoleConnection({
    role = 'optical',
    path,
    friendlyName,
    baudRate = 9600,
    dataBits = 8,
    parity = 'none',
    stopBits = 1,
    dtrRts = false
  }) {
    if (!path) throw new Error('COM port path is required.');

    const targetPathUpper = String(path).trim().toUpperCase();

    // Check if another role already holds this COM port
    for (const [otherRole, conn] of activeConnections.entries()) {
      if (otherRole !== role && conn.path.toUpperCase() === targetPathUpper && conn.port && conn.port.isOpen) {
        throw new Error(`Port ${conn.friendlyName || conn.path} is already in use by ${otherRole} port.`);
      }
    }

    // If this role already has the exact same port open, reuse it
    const existing = activeConnections.get(role);
    if (existing && existing.path.toUpperCase() === targetPathUpper && existing.port && existing.port.isOpen) {
      return {
        connected: true,
        path: existing.path,
        friendlyName: existing.friendlyName,
        config: existing.config
      };
    }

    // Close any previous port on this role
    if (existing) {
      await closeRoleConnection(role, 'switched_port');
    }

    // Verify the port actually exists in Device Manager right now
    const currentPorts = await scanDeviceManagerPorts();
    const matchedPort = currentPorts.find((p) => p.path.toUpperCase() === targetPathUpper);
    if (!matchedPort) {
      throw new Error(`Port ${path} is not detected in Device Manager.`);
    }

    const normalizedParity = String(parity || 'none').toLowerCase();
    const validParity = ['none', 'even', 'odd', 'mark', 'space'].includes(normalizedParity)
      ? normalizedParity
      : 'none';

    const serialOptions = {
      path: matchedPort.path,
      baudRate: Number(baudRate) || 9600,
      dataBits: Number(dataBits) || 8,
      parity: validParity,
      stopBits: Number(stopBits) || 1,
      autoOpen: false
    };

    const port = new SerialPortImpl(serialOptions);

    await new Promise((resolve, reject) => {
      port.open((err) => {
        if (err) return reject(err);
        resolve();
      });
    });

    if (dtrRts || role === 'optical') {
      try {
        await new Promise((resolve) => {
          port.set({ dtr: true, rts: true }, () => resolve());
        });
      } catch (_) { }
    }

    const connRecord = {
      role,
      path: matchedPort.path,
      friendlyName: friendlyName || matchedPort.friendlyName,
      config: {
        baudRate: serialOptions.baudRate,
        dataBits: serialOptions.dataBits,
        parity: serialOptions.parity,
        stopBits: serialOptions.stopBits
      },
      connectedAt: new Date().toISOString(),
      port
    };

    activeConnections.set(role, connRecord);

    port.on('data', (chunk) => {
      if (!chunk || chunk.length === 0) return;
      broadcast({
        event: 'SERIAL_RX',
        role,
        path: connRecord.path,
        dataHex: chunk.toString('hex').toUpperCase(),
        dataText: chunk.toString('utf8')
      });
    });

    port.on('close', () => {
      if (activeConnections.get(role)?.port === port) {
        activeConnections.delete(role);
        broadcast({
          event: 'PORT_DISCONNECTED',
          role,
          path: connRecord.path,
          friendlyName: connRecord.friendlyName,
          reason: 'device_removed'
        });
      }
    });

    port.on('error', (err) => {
      console.warn(`[LocalAgent] Port error on ${role} (${connRecord.path}):`, err.message);
      if (activeConnections.get(role)?.port === port) {
        closeRoleConnection(role, 'device_error').catch(() => {});
      }
    });

    return {
      connected: true,
      path: connRecord.path,
      friendlyName: connRecord.friendlyName,
      config: connRecord.config
    };
  }

  function writeToRole(role, { dataHex, dataText }) {
    const conn = activeConnections.get(role);
    if (!conn || !conn.port || !conn.port.isOpen) {
      throw new Error(`No active ${role} port connected.`);
    }
    let buf;
    if (dataHex) {
      buf = Buffer.from(String(dataHex).replace(/[^0-9a-fA-F]/g, ''), 'hex');
    } else if (dataText !== undefined) {
      buf = Buffer.from(String(dataText), 'utf8');
    } else {
      return;
    }
    conn.port.write(buf);
  }

  function setSignalsForRole(role, signals = {}) {
    const conn = activeConnections.get(role);
    if (!conn || !conn.port || !conn.port.isOpen) return;
    const sig = {};
    if (signals.dataTerminalReady !== undefined) sig.dtr = Boolean(signals.dataTerminalReady);
    if (signals.dtr !== undefined) sig.dtr = Boolean(signals.dtr);
    if (signals.requestToSend !== undefined) sig.rts = Boolean(signals.requestToSend);
    if (signals.rts !== undefined) sig.rts = Boolean(signals.rts);
    if (Object.keys(sig).length > 0) {
      try {
        conn.port.set(sig, () => {});
      } catch (_) { }
    }
  }

  async function pollOnce() {
    const ports = await scanDeviceManagerPorts();
    const sig = ports.map((p) => `${p.path}:${p.friendlyName}`).join('|');

    const activePaths = new Set(ports.map((p) => p.path.toUpperCase()));
    for (const [role, conn] of activeConnections.entries()) {
      if (!activePaths.has(conn.path.toUpperCase())) {
        await closeRoleConnection(role, 'device_removed');
      }
    }

    if (sig !== lastPortSignature) {
      lastPortSignature = sig;
      lastPorts = ports;
      broadcast({
        event: 'PORTS_CHANGED',
        ports
      });
    }
  }

  const server = http.createServer(async (req, res) => {
    setCorsHeaders(res);

    if (req.method === 'OPTIONS') {
      res.writeHead(204);
      return res.end();
    }

    const url = (req.url || '/').split('?')[0];

    try {
      if (req.method === 'GET' && url === '/health') {
        res.writeHead(200);
        return res.end(JSON.stringify({
          ok: true,
          service: 'ZenMeter Local Hardware Agent',
          version: '1.0.0',
          hostname: os.hostname()
        }));
      }

      if (req.method === 'GET' && url === '/ports') {
        const ports = await scanDeviceManagerPorts();
        lastPorts = ports;
        res.writeHead(200);
        return res.end(JSON.stringify({
          success: true,
          hostname: os.hostname(),
          ports
        }));
      }

      if (req.method === 'GET' && url === '/status') {
        res.writeHead(200);
        return res.end(JSON.stringify({
          success: true,
          hostname: os.hostname(),
          connections: getStatusSnapshot()
        }));
      }

      if (req.method === 'POST' && url === '/connect') {
        const body = await readJsonBody(req);
        const result = await openRoleConnection(body);
        res.writeHead(200);
        return res.end(JSON.stringify({ success: true, ...result }));
      }

      if (req.method === 'POST' && url === '/disconnect') {
        const body = await readJsonBody(req);
        const role = body.role || 'optical';
        await closeRoleConnection(role, 'manual_disconnect');
        res.writeHead(200);
        return res.end(JSON.stringify({ success: true, role, disconnected: true }));
      }

      if (req.method === 'POST' && url === '/write') {
        const body = await readJsonBody(req);
        writeToRole(body.role || 'optical', body);
        res.writeHead(200);
        return res.end(JSON.stringify({ success: true }));
      }

      if (req.method === 'POST' && url === '/signals') {
        const body = await readJsonBody(req);
        setSignalsForRole(body.role || 'optical', body.signals || {});
        res.writeHead(200);
        return res.end(JSON.stringify({ success: true }));
      }

      res.writeHead(404);
      res.end(JSON.stringify({ success: false, message: 'Not found' }));
    } catch (err) {
      res.writeHead(400);
      res.end(JSON.stringify({ success: false, message: err.message || 'Request failed' }));
    }
  });

  wss = new WebSocketServerImpl({ server });

  wss.on('connection', (ws) => {
    ws.send(JSON.stringify({
      event: 'AGENT_CONNECTED',
      hostname: os.hostname(),
      ports: lastPorts,
      connections: getStatusSnapshot()
    }));

    ws.on('message', (raw) => {
      try {
        const msg = JSON.parse(raw.toString());
        if (msg.type === 'SERIAL_TX') {
          writeToRole(msg.role || 'optical', msg);
        } else if (msg.type === 'SERIAL_SIGNALS') {
          setSignalsForRole(msg.role || 'optical', msg.signals || {});
        }
      } catch (err) {
        console.warn('[LocalAgent] WS message error:', err.message);
      }
    });
  });

  if (pollIntervalMs > 0) {
    pollTimer = setInterval(() => {
      pollOnce().catch((err) => {
        console.warn('[LocalAgent] Port monitor error:', err.message);
      });
    }, pollIntervalMs);
  }

  async function stop() {
    if (pollTimer) {
      clearInterval(pollTimer);
      pollTimer = null;
    }
    for (const role of Array.from(activeConnections.keys())) {
      await closeRoleConnection(role, 'server_shutdown');
    }
    await new Promise((resolve) => {
      try {
        wss.close(() => resolve());
      } catch (_) {
        resolve();
      }
    });
    await new Promise((resolve) => {
      try {
        server.close(() => resolve());
      } catch (_) {
        resolve();
      }
    });
  }

  return { server, wss, pollOnce, stop, activeConnections };
}

if (require.main === module) {
  const { server } = createAgentServer();
  server.listen(DEFAULT_PORT, HOST, () => {
    console.log(`========================================================`);
    console.log(`  ZenMeter Local Hardware Agent running on ${HOST}:${DEFAULT_PORT}`);
    console.log(`  PC Hostname: ${os.hostname()}`);
    console.log(`  Keep this window open (or run in background) on this PC.`);
    console.log(`========================================================`);
  });
}

module.exports = { createAgentServer, extractComNumber, normalizePortInfo };
