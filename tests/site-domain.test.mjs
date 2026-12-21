import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';

const read = file => readFileSync(new URL('../' + file, import.meta.url), 'utf8');

test('public site configuration and crawler links use the same host', () => {
  for (const file of ['CNAME', 'public/CNAME']) assert.equal(read(file).trim(), 'naeil.me');
  assert.ok(read('astro.config.mjs').includes("site: 'https://naeil.me'"));
  assert.ok(read('public/robots.txt').includes('Sitemap: https://naeil.me/sitemap.xml'));
  const urls = [...read('public/sitemap.xml').matchAll(/<loc>(.*?)<\/loc>/g)].map(m => m[1]);
  assert.deepEqual(urls.sort(), ['/', '/community/privacy/', '/dashboard/', '/meetup/', '/treatise/'].map(path => 'https://naeil.me' + path));
});

test('published meetup instructions identify the actual client', () => {
  const instructions = read('public/meetup/skill.md');
  const digest = createHash('sha256').update(read('public/meetup/agent.mjs')).digest('hex');
  assert.ok(instructions.includes(digest));
  assert.ok(instructions.includes('https://naeil.me/meetup/agent.mjs'));
});
