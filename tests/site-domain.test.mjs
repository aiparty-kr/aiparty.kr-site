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

test('public pages and invitation copy use the approved name', () => {
  for (const page of ['index', 'admin', 'auth', 'account', 'community/privacy', 'dashboard', 'meetup', 'treatise']) {
    const source = read('src/pages/' + page + '.astro');
    assert.match(source, /내일/);
    assert.doesNotMatch(source, /AIP|AI Party|에이아이당|AI정당|ai politics labs|내일당/i);
  }
  assert.ok(read('src/pages/index.astro').includes('내일은 내 일이다.'));
  assert.ok(read('public/community/account.js').includes("title: '내일'"));
  assert.ok(read('src/meetup/connect.js').includes("title: '내일 밋업'"));
});
