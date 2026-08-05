import { test } from 'node:test';
import assert from 'node:assert/strict';
import { TOPIC_RESOURCES } from '../public/resources.js';
import { TOPICS } from '../public/problems.js';

test('every roadmap topic has a resources entry', () => {
  for (const t of TOPICS) assert.ok(TOPIC_RESOURCES[t], `missing entry for "${t}"`);
});

test('no resource key is outside the roadmap topic list', () => {
  const set = new Set(TOPICS);
  for (const k of Object.keys(TOPIC_RESOURCES)) assert.ok(set.has(k), `stray key "${k}"`);
});

test('every entry has a non-empty blurb and at least one https link', () => {
  for (const [t, e] of Object.entries(TOPIC_RESOURCES)) {
    assert.ok(typeof e.blurb === 'string' && e.blurb.length > 0, `blurb for "${t}"`);
    const links = [e.video?.url, e.article?.url].filter(Boolean);
    assert.ok(links.length >= 1, `at least one link for "${t}"`);
    for (const u of links) assert.match(u, /^https:\/\//, `https url for "${t}": ${u}`);
    if (e.video) assert.match(e.video.videoId, /^[A-Za-z0-9_-]{11}$/, `videoId for "${t}"`);
  }
});
