import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { type Feed, withNewest, withOlder } from '@/lib/feed';
import type { EventsPage, ReceiverEvent } from '@/lib/types';

const PAGE_SIZE = 50;

const event = (seq: number): ReceiverEvent => ({
  seq,
  id: `evt-${seq}`,
  field: 'message',
  event: 'message.queued',
  messageId: null,
  timestamp: '2026-01-15T17:30:05.000Z',
  receivedAt: '2026-01-15T17:30:06.000Z',
  signatureVersion: 2,
  payload: {},
});

// Answers like GET /api/events for a receiver that stores events 1 to total.
function eventsPage(total: number, before?: number): EventsPage {
  const newest = before === undefined ? total : Math.min(total, before - 1);
  const events: ReceiverEvent[] = [];
  for (let seq = newest; seq >= 1 && events.length < PAGE_SIZE; seq -= 1) events.push(event(seq));
  return { events, nextBefore: events.length === PAGE_SIZE ? events.at(-1)!.seq : null };
}

const initialFeed = (page: EventsPage): Feed => ({
  field: '',
  events: page.events,
  exhausted: page.nextBefore === null,
  ready: true,
});

const seqs = (feed: Feed) => feed.events.map((item) => item.seq);
const range = (newest: number, oldest: number) => Array.from({ length: newest - oldest + 1 }, (_, index) => newest - index);

function loadOlder(feed: Feed, total: number): Feed {
  let current = feed;
  while (!current.exhausted) {
    const before = current.events.at(-1)!.seq;
    current = withOlder(current, eventsPage(total, before), before);
  }
  return current;
}

describe('event feed', () => {
  test('refresh after more than a page arrives keeps every event reachable', () => {
    const start = initialFeed(eventsPage(10));
    const feed = withNewest(start, eventsPage(130));
    assert.equal(feed.exhausted, false);
    assert.deepEqual(seqs(loadOlder(feed, 130)), range(130, 1));
  });

  test('refresh keeps loaded older events when the new page touches them', () => {
    const start = loadOlder(initialFeed(eventsPage(100)), 100);
    const feed = withNewest(start, eventsPage(150));
    assert.deepEqual(seqs(feed), range(150, 1));
    assert.equal(feed.exhausted, true);
  });

  test('load older ignores a page requested before the feed restarted', () => {
    const restarted = withNewest(initialFeed(eventsPage(60)), eventsPage(180));
    const stale = withOlder(restarted, eventsPage(180, 11), 11);
    assert.deepEqual(seqs(loadOlder(stale, 180)), range(180, 1));
  });
});
