import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildLogCsv,
  computeLogStats,
  computeRotationDaysRemaining,
  createEmptyEscalation,
  createEmptyLog,
  csvEscape,
  detectShiftFromHour,
  isValidDateString,
  isValidShift,
  validatePassword,
  validateUsername,
} from './logHelpers';
import { ALL_CHECKLIST_ITEMS } from '../data/checklistTemplate';

test('checklist template contains all 78 inspection points', () => {
  assert.equal(ALL_CHECKLIST_ITEMS.length, 78);
});

test('detectShiftFromHour maps 24-hour time to Morning, Afternoon, and Night shifts', () => {
  assert.equal(detectShiftFromHour(6), 'Morning');
  assert.equal(detectShiftFromHour(13), 'Morning');
  assert.equal(detectShiftFromHour(14), 'Afternoon');
  assert.equal(detectShiftFromHour(21), 'Afternoon');
  assert.equal(detectShiftFromHour(22), 'Night');
  assert.equal(detectShiftFromHour(2), 'Night');
  assert.equal(detectShiftFromHour(5), 'Night');
});

test('computeLogStats counts OK, Not OK, pending, readings, and escalations accurately', () => {
  const log = createEmptyLog({
    date: '2026-12-28',
    shift: 'Morning',
    staffName: 'Alex Carter',
    staffUsername: 'acarter',
  });

  log.items['1.1'] = { reading: '415 V', status: 'ok', remarks: 'Normal' };
  log.items['1.2'] = { reading: '412 V', status: 'ok', remarks: '' };
  log.items['2.2'] = { reading: '22%', status: 'not_ok', remarks: 'Low diesel' };
  log.dailyReadings.dcTemperature = '21.5 °C';
  log.escalations.push(createEmptyEscalation('Alex Carter'));

  const stats = computeLogStats(log);
  assert.equal(stats.totalItems, 78);
  assert.equal(stats.okCount, 2);
  assert.equal(stats.notOkCount, 1);
  assert.equal(stats.checkedCount, 3);
  assert.equal(stats.pendingCount, 75);
  assert.equal(stats.completionPct, 4);
  assert.equal(stats.filledReadingsCount, 1);
  assert.equal(stats.escalationCount, 1);
});

test('computeRotationDaysRemaining calculates future, due today, and overdue dates', () => {
  assert.equal(computeRotationDaysRemaining('2027-01-12', '2026-12-28'), 15);
  assert.equal(computeRotationDaysRemaining('2026-12-28', '2026-12-28'), 0);
  assert.equal(computeRotationDaysRemaining('2026-12-25', '2026-12-28'), -3);
  assert.equal(computeRotationDaysRemaining('invalid', '2026-12-28'), null);
});

test('validateUsername and validatePassword enforce safe rules', () => {
  assert.equal(validateUsername('operator_1'), null);
  assert.ok(validateUsername('ab'));
  assert.ok(validateUsername('bad user!'));
  assert.equal(validatePassword('secret123'), null);
  assert.ok(validatePassword('12345'));
  assert.ok(validatePassword('      '));
});

test('isValidDateString and isValidShift reject invalid inputs', () => {
  assert.equal(isValidDateString('2026-12-28'), true);
  assert.equal(isValidDateString('2026-02-30'), false);
  assert.equal(isValidDateString('28-12-2026'), false);
  assert.equal(isValidShift('Morning'), true);
  assert.equal(isValidShift('Afternoon'), true);
  assert.equal(isValidShift('Night'), true);
  assert.equal(isValidShift('Graveyard'), false);
});

test('csvEscape prevents formula injection and buildLogCsv includes header and items', () => {
  assert.equal(csvEscape('=SUM(A1:A2)'), `"'=SUM(A1:A2)"`);
  assert.equal(csvEscape('  =SUM(A1:A2)'), `"'  =SUM(A1:A2)"`);
  assert.equal(csvEscape('Normal "quote"'), `"Normal ""quote"""`);

  const log = createEmptyLog({
    date: '2026-12-28',
    shift: 'Night',
    staffName: 'Sam Lee',
    staffUsername: 'slee',
  });
  log.items['1.1'] = { reading: '415 V', status: 'ok', remarks: 'Stable' };
  const csv = buildLogCsv(log);
  assert.ok(csv.includes('500 kVA transformer'));
  assert.ok(csv.includes('415 V'));
  assert.ok(csv.includes('Night'));
});

test('paginateItems slices accurately and clamps out-of-range pages', async () => {
  const { paginateItems, getPageNumbers } = await import('./pagination');
  const sample = Array.from({ length: 23 }, (_, i) => i + 1);

  const p1 = paginateItems(sample, 1, 10);
  assert.equal(p1.totalPages, 3);
  assert.equal(p1.startIndex, 1);
  assert.equal(p1.endIndex, 10);
  assert.equal(p1.pageItems.length, 10);

  const clamped = paginateItems(sample, 99, 10);
  assert.equal(clamped.safePage, 3);
  assert.deepEqual(clamped.pageItems, [21, 22, 23]);
  assert.equal(clamped.startIndex, 21);
  assert.equal(clamped.endIndex, 23);

  const empty = paginateItems([], 1, 10);
  assert.equal(empty.totalPages, 1);
  assert.equal(empty.startIndex, 0);
  assert.equal(empty.endIndex, 0);

  const tokens = getPageNumbers(6, 12);
  assert.equal(tokens[0], 1);
  assert.equal(tokens[tokens.length - 1], 12);
  assert.ok(tokens.includes(6));
  assert.ok(tokens.includes('ellipsis'));
});

test('DAILY_LOG_STEPS covers all 78 checklist items across sections with no duplicates', async () => {
  const { DAILY_LOG_STEPS } = await import('./pagination');
  const { CHECKLIST_SECTIONS } = await import('../data/checklistTemplate');

  const sectionIdsInSteps = DAILY_LOG_STEPS.flatMap((s) => s.sectionIds);
  const templateSectionIds = CHECKLIST_SECTIONS.map((s) => s.id);
  assert.equal(new Set(sectionIdsInSteps).size, sectionIdsInSteps.length);
  assert.deepEqual([...sectionIdsInSteps].sort(), [...templateSectionIds].sort());

  const coveredItemCount = sectionIdsInSteps.reduce((sum, secId) => {
    const sec = CHECKLIST_SECTIONS.find((s) => s.id === secId);
    return sum + (sec ? sec.items.length : 0);
  }, 0);
  assert.equal(coveredItemCount, 78);
});

test('computeElasticOffset applies smooth asymptotic rubber-band resistance', async () => {
  const { computeElasticOffset } = await import('./motionMath');
  assert.equal(computeElasticOffset(0), 0);
  assert.equal(computeElasticOffset(-40), 0);
  const small = computeElasticOffset(30, 100);
  const large = computeElasticOffset(200, 100);
  const huge = computeElasticOffset(900, 100);
  assert.ok(small > 0 && small < 30);
  assert.ok(large > small && large < 100);
  assert.ok(huge <= 100);
});

test('computeHoldProgress clamps elapsed ratio cleanly between 0 and 1', async () => {
  const { computeHoldProgress } = await import('./motionMath');
  assert.equal(computeHoldProgress(-100, 1000), 0);
  assert.equal(computeHoldProgress(0, 1000), 0);
  assert.equal(computeHoldProgress(500, 1000), 0.5);
  assert.equal(computeHoldProgress(1200, 1000), 1);
  assert.equal(computeHoldProgress(100, 0), 1);
});

test('validateServerConfig and buildServerBaseUrl validate IP/hostname and port safely', async () => {
  const { validateServerConfig, buildServerBaseUrl } = await import('./serverConfig');

  assert.equal(validateServerConfig({ protocol: 'http', host: '', port: '' }), null);
  assert.equal(buildServerBaseUrl({ protocol: 'http', host: '', port: '' }), '');

  assert.ok(validateServerConfig({ protocol: 'http', host: '', port: '3000' }));
  assert.equal(validateServerConfig({ protocol: 'http', host: '192.168.1.50', port: '3000' }), null);
  assert.equal(buildServerBaseUrl({ protocol: 'http', host: '192.168.1.50', port: '3000' }), 'http://192.168.1.50:3000');
  assert.equal(buildServerBaseUrl({ protocol: 'https', host: 'dc.example.com', port: '' }), 'https://dc.example.com');

  assert.ok(validateServerConfig({ protocol: 'http', host: 'http://192.168.1.50', port: '3000' }));
  assert.ok(validateServerConfig({ protocol: 'http', host: 'user:pass@192.168.1.50', port: '3000' }));
  assert.ok(validateServerConfig({ protocol: 'http', host: '192.168.1.50/api', port: '3000' }));
  assert.ok(validateServerConfig({ protocol: 'http', host: '192.168.1.50', port: '70000' }));
  assert.ok(validateServerConfig({ protocol: 'http', host: '192.168.1.50', port: '0' }));
});

test('offlineQueue pure helpers build stable log keys and display attachments', async () => {
  const { makeLogKey, queuedAttachmentToDisplay } = await import('./offlineQueue');

  assert.equal(makeLogKey('2026-12-28', 'Morning'), '2026-12-28_morning');
  assert.equal(makeLogKey('2026-12-28', 'Night'), '2026-12-28_night');

  const display = queuedAttachmentToDisplay({
    tempId: 'local_123_abc',
    date: '2026-12-28',
    shift: 'Morning',
    logId: '2026-12-28_morning',
    targetType: 'item',
    targetId: '2.2',
    dataUrl: 'data:image/jpeg;base64,test',
    createdBy: 'operator1',
    queuedAt: '2026-12-28T08:00:00.000Z',
  });
  assert.equal(display.id, 'local_123_abc');
  assert.equal(display.targetType, 'item');
  assert.equal(display.targetId, '2.2');
  assert.equal(display.createdBy, 'operator1');
});
