// After bundle:dev: electron tests/queue-log-smoke.cjs (mock data only).
const { app, BrowserWindow } = require('electron');
const { once } = require('node:events');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
process.env.UI_HARNESS_PORT = '0';
const server = require('./ui-harness.cjs');
const ready = server.listening ? Promise.resolve() : once(server, 'listening');
const timeout = setTimeout(() => app.exit(1), 30000);
app.disableHardwareAcceleration();
app.whenReady().then(async () => {
  await ready;
  const base = `http://127.0.0.1:${server.address().port}`;
  const huge = 'WARNING: test output\n'.repeat(10000);
  await fetch(`${base}/queue-state`, { method: 'POST', body: JSON.stringify([{ id: 'stress', title: 'Log stress test',
    status: 'running', message: huge, log: Array(120).fill(huge), progress: 0.5,
    completedSegmentKeys: [], segmentsCount: 1, outputPath: null, outputPaths: [],
    presetName: 'test', speedLabel: 'test', payload: { downloadQuality: 'best' } }]) });
  const win = new BrowserWindow({ width: 1000, height: 650, webPreferences: { nodeIntegration: false, contextIsolation: true } });
  await win.loadURL(`${base}/?view=queue&platform=${process.platform}`);
  const result = await win.webContents.executeJavaScript(`new Promise((resolve, reject) => {
    const start = Date.now();
    function check() {
      const log = document.getElementById('logOutput');
      if (!log?.textContent) {
        if (Date.now() - start > 10000) return reject(new Error('Queue did not render'));
        return setTimeout(check, 50);
      }
      const rect = log.getBoundingClientRect();
      const button = document.getElementById('openOutputButton').getBoundingClientRect();
      document.querySelector('.queue-item-checkbox input, input[type="checkbox"]')?.click();
      resolve({ chars: log.textContent.length, logHeight: rect.height, bottom: rect.bottom,
        buttonBottom: button.bottom, height: innerHeight, top: document.querySelector('.window-title-bar').getBoundingClientRect().top,
        labelLength: document.getElementById('progressLabel').textContent.length });
    } check();
  })`);
  assert.ok(result.chars <= 32768, JSON.stringify(result));
  assert.ok(result.labelLength < 100);
  assert.ok(result.logHeight > 0 && result.bottom <= result.height);
  assert.ok(result.buttonBottom <= result.height);
  assert.equal(result.top, 0);
  fs.writeFileSync(path.join(__dirname, '../build/queue-log-stress.png'), (await win.webContents.capturePage()).toPNG());
  console.log(JSON.stringify(result));
  win.destroy(); server.close(); clearTimeout(timeout); app.exit(0);
}).catch(error => { console.error(error); server.close(); clearTimeout(timeout); app.exit(1); });
