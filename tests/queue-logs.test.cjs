const { test } = require('node:test');
const assert = require('node:assert/strict');
const { boundQueueLogs, QUEUE_LOG_CHAR_LIMIT, QUEUE_LOG_ENTRY_LIMIT } = require('../src/Shared/queueLogs.ts');
const { DownloadQueueService } = require('../src/Worker/DownloadQueueService.ts');

test('huge multiline messages and old histories are bounded, retaining the newest tail', () => {
  const input = Array.from({ length: 10000 }, (_, i) => 'line\n'.repeat(1000) + i);
  const result = boundQueueLogs(input);
  assert.ok(result.length <= 120);
  assert.ok(result.every(line => line.length <= QUEUE_LOG_ENTRY_LIMIT));
  assert.ok(result.join('\n').length <= QUEUE_LOG_CHAR_LIMIT);
  assert.ok(result.at(-1).endsWith('9999'));
  assert.deepEqual(boundQueueLogs(['first', 'last']), ['first', 'last']);
});

test('progress bursts publish at most once per interval; terminal state is immediate', async t => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const snapshots = [];
  const service = new DownloadQueueService({ load: async () => null, save: async () => {},
    notify: items => snapshots.push(items), releaseCache: async () => {}, cancel: () => ({ canceled: true }),
    execute: async () => { throw new Error('Paused fixture must not run'); } });
  service.items = [{ id: 'item', status: 'paused', log: [], progress: 0, completedSegmentKeys: [],
    currentAttemptKeys: [], payload: { segments: [{ start: 0, end: 1 }] } }];
  for (let i = 0; i < 10000; i++) service.handleProgress('item', { stage: 'downloading', message: `progress ${i}`, logMessage: 'x'.repeat(4096) });
  assert.equal(snapshots.length, 0);
  t.mock.timers.tick(200);
  assert.equal(snapshots.length, 1);
  assert.equal(snapshots[0][0].message, 'progress 9999');
  assert.ok(snapshots[0][0].log.join('\n').length <= QUEUE_LOG_CHAR_LIMIT);
  service.handleProgress('item', { message: 'last progress' });
  service.items[0].status = 'error';
  service.publish();
  assert.equal(snapshots.length, 2);
  assert.equal(snapshots[1][0].status, 'error');
  t.mock.timers.tick(200);
  assert.equal(snapshots.length, 2);
  await service.shutdown();
});
