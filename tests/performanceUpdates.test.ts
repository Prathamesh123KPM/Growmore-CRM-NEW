import test from 'node:test';
import assert from 'node:assert/strict';
import { mergeLeadUpdates, createLeadUpdateQueue } from '../src/utils/leadUpdates';
import { createLeadSortCache } from '../src/utils/leadQueryCache';
import type { Lead } from '../src/types';
const lead = (id: string, extra = {}) => ({ id, name: id, ...extra }) as Lead;

test('replayed network deltas retain identity; changes only replace the affected lead', () => {
  const original = [lead('a', { changeLogs: [{ note: 'hello' }] }), lead('b')];
  assert.equal(mergeLeadUpdates(original, JSON.parse(JSON.stringify(original))), original);
  const changed = mergeLeadUpdates(original, [lead('a', { status: 'Contacted' })]);
  assert.equal(changed[1], original[1]);
  assert.equal(changed[0].status, 'Contacted');
  assert.equal(original[0].status, undefined);
});

test('display ID aliases update existing leads without inserting duplicates', () => {
  const original = [lead('a', { displayId: '# 0001' })];
  const result = mergeLeadUpdates(original, [lead('# 0001', { status: 'Booked' })]);
  assert.equal(result.length, 1);
  assert.equal(result[0].status, 'Booked');
  assert.equal(mergeLeadUpdates(original, [lead('missing')], false), original);
});

test('bursts preserve different leads and merge the latest fields of the same lead', async () => {
  const batches: Lead[][] = [];
  const queue = createLeadUpdateQueue(batch => batches.push(batch), 5);
  queue.push([lead('a', { status: 'Contacted' })]);
  queue.push([lead('b')]);
  queue.push([{ id: 'a', notes: 'saved' } as Lead]);
  await new Promise(resolve => setTimeout(resolve, 25));
  assert.equal(batches.length, 1);
  assert.equal(batches[0].length, 2);
  assert.equal(batches[0][0].status, 'Contacted');
  assert.equal(batches[0][0].notes, 'saved');
  queue.push([lead('c')]);
  queue.dispose();
  await new Promise(resolve => setTimeout(resolve, 15));
  assert.equal(batches.length, 1);
});

test('sorted view caching leaves authority untouched and invalidates on dataset replacement', () => {
  const sort = createLeadSortCache<{ id: number }>();
  const original = [{ id: 2 }, { id: 1 }];
  const compare = (a: { id: number }, b: { id: number }) => a.id - b.id;
  const first = sort(original, 'id:asc', compare);
  assert.deepEqual(first, [{ id: 1 }, { id: 2 }]);
  assert.equal(original[0].id, 2);
  assert.equal(sort(original, 'id:asc', compare), first);
  const replacement = [...original, { id: 3 }];
  assert.equal(sort(replacement, 'id:asc', compare).length, 3);
  assert.notEqual(sort(replacement, 'id:asc', compare), first);
});

import { getDateFormatter } from '../src/utils/dateFormatters';
import { getAsiaKolkataYMD, formatUtcToAsiaKolkata } from '../src/utils/metaTimestampUtils';
import { formatDate } from '../src/utils/formatUtils';
test('cached formatters preserve IST date boundaries and all formatter options', () => {
  const options: Intl.DateTimeFormatOptions = { timeZone: 'Asia/Kolkata', year: 'numeric', month: '2-digit', day: '2-digit' };
  const formatter = getDateFormatter('en-CA', options);
  assert.equal(getDateFormatter('en-CA', { ...options }), formatter);
  const dates = [new Date('2026-10-31T18:29:59Z'), new Date('2026-10-31T18:30:00Z')];
  for (const date of dates) {
    assert.equal(getAsiaKolkataYMD(date), new Intl.DateTimeFormat('en-CA', options).format(date));
    assert.equal(formatUtcToAsiaKolkata(date).istDateStr, getAsiaKolkataYMD(date));
    assert.equal(formatDate(date, { timeZone: 'UTC', dateOnly: true }),
      new Intl.DateTimeFormat('en-IN', { timeZone: 'UTC', day: 'numeric', month: 'short', year: 'numeric' }).format(date));
  }
  assert.notEqual(getDateFormatter('en-CA', { ...options, timeZone: 'UTC' }), formatter);
});
