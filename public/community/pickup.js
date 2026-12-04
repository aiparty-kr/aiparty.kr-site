// 낡은 규제 줍기 and 소식 받기. The database repeats every check below; these
// exist so people see a clear message before anything is sent.
export const PICKUP_FIELDS = ['창업·사업', '일·노동', '교육', '의료·건강', '금융·세금', '집·부동산', '교통·이동', '데이터·AI', '문화·콘텐츠', '행정·민원', '기타'];
export const PICKUP_REGIONS = ['서울', '부산', '대구', '인천', '광주', '대전', '울산', '세종', '경기', '강원', '충북', '충남', '전북', '전남', '경북', '경남', '제주', '기타'];
export const RULE_MIN = 10;
export const RULE_MAX = 1000;
const EMAIL = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;
const MOBILE = /^01[016789][0-9]{7,8}$/;

export function normalizeRuleText(value) {
  return String(value ?? '').replace(/\r\n/g, '\n').trim();
}

export function normalizePhone(value) {
  return String(value ?? '').replace(/[^0-9]/g, '');
}

export function validatePickup({ ruleText, field, region, publish }) {
  const errors = [];
  const text = normalizeRuleText(ruleText);
  if (text.length < RULE_MIN) errors.push({ field: 'rule_text', message: `${RULE_MIN}자 이상 적어 주세요. 무엇을 하려다 어떤 규칙에 막혔는지 한두 문장이면 됩니다.` });
  if (text.length > RULE_MAX) errors.push({ field: 'rule_text', message: `${RULE_MAX}자 안으로 줄여 주세요.` });
  if (field && !PICKUP_FIELDS.includes(field)) errors.push({ field: 'field', message: '분야를 목록에서 골라 주세요.' });
  if (region && !PICKUP_REGIONS.includes(region)) errors.push({ field: 'region', message: '시·도를 목록에서 골라 주세요.' });
  if (typeof publish !== 'boolean') errors.push({ field: 'publish', message: '공개 여부를 확인해 주세요.' });
  return errors;
}

export function validateSupporter({ email, phone, region, privacy, sensitive, age14 }) {
  const errors = [];
  const mail = String(email ?? '').trim().toLowerCase();
  const mobile = normalizePhone(phone);
  if (!mail && !mobile) errors.push({ field: 'contact', message: '이메일이나 휴대폰 번호 중 하나를 적어 주세요.' });
  if (mail && (mail.length > 254 || !EMAIL.test(mail))) errors.push({ field: 'email', message: '이메일 주소를 확인해 주세요.' });
  if (mobile && !MOBILE.test(mobile)) errors.push({ field: 'phone', message: '휴대폰 번호를 확인해 주세요. 예: 010-1234-5678' });
  if (region && !PICKUP_REGIONS.includes(region)) errors.push({ field: 'region', message: '시·도를 목록에서 골라 주세요.' });
  if (privacy !== true || sensitive !== true || age14 !== true) errors.push({ field: 'consent', message: '세 가지 확인에 모두 체크해 주세요.' });
  return errors;
}

export function pickupError(error) {
  const details = `${error?.code || ''} ${error?.message || ''}`;
  if (/RATE_LIMITED|rate|too many/i.test(details)) return '잠시 뒤에 다시 보내 주세요. 한 브라우저에서 한 시간에 다섯 번까지 받습니다.';
  if (/INVALID_RULE_TEXT/.test(details)) return `${RULE_MIN}자 이상 ${RULE_MAX}자 이하로 적어 주세요.`;
  if (/INVALID_EMAIL/.test(details)) return '이메일 주소를 확인해 주세요.';
  if (/INVALID_PHONE/.test(details)) return '휴대폰 번호를 확인해 주세요.';
  if (/CONTACT_REQUIRED/.test(details)) return '이메일이나 휴대폰 번호 중 하나를 적어 주세요.';
  if (/CONSENT_REQUIRED/.test(details)) return '세 가지 확인에 모두 체크해 주세요.';
  if (/fetch|network|connection/i.test(details)) return '연결하지 못했습니다. 적은 내용은 그대로 있으니 인터넷 연결을 확인하고 다시 보내 주세요.';
  return '보내지 못했습니다. 적은 내용은 그대로 있으니 잠시 뒤에 다시 보내 주세요.';
}

export function createPickupClient(supabase, { visitorId }) {
  async function call(name, payload) {
    const { data, error } = await supabase.rpc(name, payload);
    if (error) throw error;
    return data;
  }
  return {
    async submitPickup({ ruleText, field = '', region = '', publish }) {
      const data = await call('rule_pickup_submit', {
        p_rule_text: normalizeRuleText(ruleText),
        p_field: field || null,
        p_region: region || null,
        p_publish: publish,
        p_visitor_id: visitorId(),
      });
      if (!data?.id || !Number.isSafeInteger(data.total)) throw new Error('submission_failed');
      return { id: data.id, total: data.total };
    },
    async subscribe({ email = '', phone = '', region = '', privacy, sensitive, age14, source, pickupId = null }) {
      const data = await call('supporter_subscribe', {
        p_email: String(email).trim().toLowerCase() || null,
        p_phone: normalizePhone(phone) || null,
        p_region: region || null,
        p_privacy: privacy === true,
        p_sensitive: sensitive === true,
        p_age14: age14 === true,
        p_source: source,
        p_pickup_id: pickupId,
        p_visitor_id: visitorId(),
      });
      if (data !== true) throw new Error('submission_failed');
      return true;
    },
    async unsubscribe({ email = '', phone = '' }) {
      return (await call('supporter_unsubscribe', {
        p_email: String(email).trim().toLowerCase() || null,
        p_phone: normalizePhone(phone) || null,
      })) === true;
    },
    async stats() {
      const data = await call('rule_pickup_stats', {});
      if (!data || !Number.isSafeInteger(data.total) || !Number.isSafeInteger(data.week) || !Array.isArray(data.fields)) throw new Error('Invalid statistics');
      return data;
    },
    async publicList(limit = 30) {
      const data = await call('rule_pickup_public_list', { p_limit: limit });
      return Array.isArray(data) ? data : [];
    },
  };
}

// Share link: the member's own invite link when signed in, otherwise the plain page.
export function pickupShareUrl(profile) {
  const url = new URL('https://aiparty.kr/pick');
  if (profile?.username) url.searchParams.set('ref', profile.username);
  return url.toString();
}
