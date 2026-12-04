import test from 'node:test';
import assert from 'node:assert/strict';
import { createPickupClient, validatePickup, validateSupporter, pickupError, pickupShareUrl, normalizePhone } from '../public/community/pickup.js';

function fakeSupabase(responses) {
  const calls = [];
  return {
    calls,
    rpc: async (name, payload) => {
      calls.push([name, payload]);
      const answer = responses[name];
      return typeof answer === 'function' ? answer(payload) : answer;
    },
  };
}

test('a pickup is validated before sending', () => {
  assert.deepEqual(validatePickup({ ruleText: '가게를 열려는데 서류를 세 군데에 냈어요', field: '행정·민원', region: '경기', publish: true }), []);
  assert.equal(validatePickup({ ruleText: ' 짧음 ', publish: false })[0].field, 'rule_text');
  assert.equal(validatePickup({ ruleText: '가'.repeat(1001), publish: false })[0].field, 'rule_text');
  assert.equal(validatePickup({ ruleText: '충분히 긴 문장입니다 정말로', field: '우주', publish: false })[0].field, 'field');
  assert.equal(validatePickup({ ruleText: '충분히 긴 문장입니다 정말로', region: '뉴욕', publish: false })[0].field, 'region');
  assert.equal(validatePickup({ ruleText: '충분히 긴 문장입니다 정말로' })[0].field, 'publish');
});

test('news sign-up needs one contact and all three confirmations', () => {
  const consents = { privacy: true, sensitive: true, age14: true };
  assert.deepEqual(validateSupporter({ email: 'A@Example.com', ...consents }), []);
  assert.deepEqual(validateSupporter({ phone: '010-1234-5678', ...consents }), []);
  assert.equal(validateSupporter({ ...consents })[0].field, 'contact');
  assert.equal(validateSupporter({ email: 'nope', ...consents })[0].field, 'email');
  assert.equal(validateSupporter({ phone: '02-123-4567', ...consents })[0].field, 'phone');
  assert.equal(validateSupporter({ email: 'a@example.com', privacy: true, sensitive: false, age14: true })[0].field, 'consent');
  assert.equal(normalizePhone('010 1234-5678'), '01012345678');
});

test('submitting sends normalized values with this browser id', async () => {
  const supabase = fakeSupabase({ rule_pickup_submit: { data: { id: 'p1', total: 42 }, error: null } });
  const client = createPickupClient(supabase, { visitorId: () => 'visitor-1' });
  assert.deepEqual(await client.submitPickup({ ruleText: ' 줄바꿈\r\n있는 문장입니다 ', field: '', region: '서울', publish: false }), { id: 'p1', total: 42 });
  assert.deepEqual(supabase.calls[0], ['rule_pickup_submit', { p_rule_text: '줄바꿈\n있는 문장입니다', p_field: null, p_region: '서울', p_publish: false, p_visitor_id: 'visitor-1' }]);
});

test('subscribing sends contact, consents, source and the linked pickup', async () => {
  const supabase = fakeSupabase({ supporter_subscribe: { data: true, error: null } });
  const client = createPickupClient(supabase, { visitorId: () => 'visitor-1' });
  await client.subscribe({ email: ' A@Example.com ', phone: '', region: '', privacy: true, sensitive: true, age14: true, source: 'pick', pickupId: 'p1' });
  assert.deepEqual(supabase.calls[0][1], { p_email: 'a@example.com', p_phone: null, p_region: null, p_privacy: true, p_sensitive: true, p_age14: true, p_source: 'pick', p_pickup_id: 'p1', p_visitor_id: 'visitor-1' });
});

test('server errors become plain messages and are not swallowed', async () => {
  const supabase = fakeSupabase({ rule_pickup_submit: { data: null, error: { code: '22023', message: 'RATE_LIMITED' } } });
  const client = createPickupClient(supabase, { visitorId: () => 'visitor-1' });
  await assert.rejects(client.submitPickup({ ruleText: '충분히 긴 문장입니다 정말로', publish: false }), (error) => /한 시간에 다섯 번/.test(pickupError(error)));
  assert.match(pickupError(new TypeError('Failed to fetch')), /연결하지 못했습니다/);
});

test('statistics with the wrong shape are rejected instead of shown', async () => {
  const supabase = fakeSupabase({ rule_pickup_stats: { data: { total: '12', week: 1, fields: [] }, error: null } });
  await assert.rejects(createPickupClient(supabase, { visitorId: () => 'v' }).stats());
});

test('share link carries the member id only when signed in', () => {
  assert.equal(pickupShareUrl(null), 'https://aiparty.kr/pick');
  assert.equal(pickupShareUrl({ username: 'inviter' }), 'https://aiparty.kr/pick?ref=inviter');
});
