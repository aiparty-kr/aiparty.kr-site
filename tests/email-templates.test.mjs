import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = name => readFileSync(new URL('../supabase/templates/' + name, import.meta.url), 'utf8');
const subjects = JSON.parse(read('subjects.json'));
const variables = {
  confirmation: ['ConfirmationURL'],
  invite: ['SiteURL', 'ConfirmationURL'],
  magic_link: ['ConfirmationURL'],
  email_change: ['Email', 'NewEmail', 'ConfirmationURL'],
  recovery: ['ConfirmationURL'],
  reauthentication: ['Token'],
  password_changed_notification: ['Email'],
  email_changed_notification: ['OldEmail', 'Email'],
  phone_changed_notification: ['Email', 'OldPhone', 'Phone'],
  identity_linked_notification: ['Email', 'Provider'],
  identity_unlinked_notification: ['Email', 'Provider'],
  mfa_factor_enrolled_notification: ['Email', 'FactorType'],
  mfa_factor_unenrolled_notification: ['Email', 'FactorType'],
};

for (const [name, expected] of Object.entries(variables)) {
  test(name + ' preserves auth placeholders and uses the 내일 brand', () => {
    const html = read(name + '.html');
    assert.deepEqual([...html.matchAll(/{{ \.(\w+) }}/g)].map(m => m[1]), expected);
    assert.match(subjects[name], /^\[내일\] /);
    assert.ok(html.includes('<title>' + subjects[name] + '</title>'));
    assert.doesNotMatch(html, /AIP|AI Party|에이아이당|내일당/i);
    assert.match(html, /src="https:\/\/naeil\.me\/naeil\.png" alt="내일"/);
    const links = [...html.matchAll(/href="([^"]+)"/g)].map(m => m[1]);
    const home = 'https://naeil.me';
    assert.deepEqual(links, expected.includes('ConfirmationURL')
      ? [home, '{{ .ConfirmationURL }}', home] : [home, home]);
    if (name.endsWith('_notification')) assert.match(html, /직접 변경하지 않았다면 즉시 내일 운영팀에 문의/);
  });
}
