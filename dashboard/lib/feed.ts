import type { EventsPage, ReceiverEvent } from './types';

export interface Feed {
  field: string;
  events: ReceiverEvent[];
  exhausted: boolean;
  ready: boolean;
}

function merge(current: ReceiverEvent[], incoming: ReceiverEvent[]): ReceiverEvent[] {
  const bySeq = new Map(current.map((event) => [event.seq, event]));
  for (const event of incoming) bySeq.set(event.seq, event);
  return [...bySeq.values()].sort((a, b) => b.seq - a.seq);
}

export function withNewest(feed: Feed, page: EventsPage): Feed {
  const newest = feed.events[0]?.seq;
  // A full page whose oldest event is more than one seq newer than the newest
  // loaded event leaves a hole, so restart from this page and let loadMore fill it.
  if (newest !== undefined && page.nextBefore !== null && page.nextBefore > newest + 1) {
    return { ...feed, events: page.events, exhausted: false, ready: true };
  }
  const events = merge(feed.events, page.events);
  const oldest = events.at(-1)?.seq;
  const exhausted = !feed.ready ? page.nextBefore === null : page.nextBefore !== null && page.nextBefore === oldest ? false : feed.exhausted;
  return { ...feed, events, exhausted, ready: true };
}

export function withOlder(feed: Feed, page: EventsPage, before: number): Feed {
  if (feed.events.at(-1)?.seq !== before) return feed;
  return { ...feed, events: merge(feed.events, page.events), exhausted: page.nextBefore === null };
}
