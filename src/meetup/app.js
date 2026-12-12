import { examples, mountForum, suggestion } from './forum.js'
import { connectionUI } from './connect.js'
import { mountGraph } from './graph.js'
import { animateMatch, icon } from './match.js'
import { site } from './platform.js'
import { scene, demoAgent, art } from './scene.js'
import { cardRequest, readCard } from './card.js'
import { fields, topics, meals, decide, questionOf, personal, hash } from './engine.js'
import { setup, next, demoCount } from './demo.js'

const offline = typeof OFFLINE_DEMO !== 'undefined' && OFFLINE_DEMO
const cache = offline ? {} : site ? sessionStorage : window.localStorage
const base = site ? '/meetup/' : '/'
let loggedIn = false
function accountStatus() {
  if (!site) return
  for (const el of document.querySelectorAll('[data-act=account]'))
    el.textContent = loggedIn ? '내 계정' : '로그인'
  for (const el of document.querySelectorAll('[data-act=alias]'))
    el.textContent = loggedIn ? '내 표시 이름 쓰기' : '로그인해서 표시 이름 쓰기'
}
function readAccount() {
  if (site)
    site
      .user()
      .then((u) => {
        loggedIn = !!u
        accountStatus()
      })
      .catch(() => {})
}
const $ = (s) => document.querySelector(s)
const app = $('#app'),
  sheet = $('#sheet')
const esc = (value) =>
  String(value ?? '').replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c],
  )
const b = (act, label, cls = 'text', more = '') =>
  `<button type="button" class="${cls}" data-act="${act}" ${more}>${label}</button>`
const arrow = '<span class="arrow">›</span>'
const tokenKey = (code, role) => 'party:' + code + ':' + role
const stash = (code, role) => JSON.parse(cache.getItem(tokenKey(code, role)) || '{}')
for (const k of Object.keys(cache))
  if (k.startsWith('party:')) {
    try {
      if (JSON.parse(cache[k]).expires < Date.now()) cache.removeItem(k)
    } catch {}
  }
let state,
  config = {},
  qr,
  active,
  screen,
  identity = {},
  edit = {},
  selected = '',
  errs = 0,
  stamp = '',
  pref = {},
  busy = false,
  polling = false,
  gen = 0,
  modelError = '',
  liveKey = '',
  timer
const store = (r, role, more) =>
  cache.setItem(tokenKey(r.code, role), JSON.stringify({ expires: r.expires, ...more }))
function forget(code, role) {
  cache.removeItem(tokenKey(code, role))
}
function toast(s) {
  const el = $('#toast')
  if (sheet.open) sheet.append(el)
  else document.body.append(el)
  el.textContent = s
  clearTimeout(timer)
  timer = setTimeout(() => (el.textContent = ''), 3300)
}
const error = (e) => toast(e.message || '다시 시도해 주세요.')
function modal(title, body) {
  document.body.append($('#toast'))
  sheet.innerHTML = `<div class="inside"><div class="bar mb"><h2>${title}</h2>${b('close', '×', 'x', 'aria-label="닫기"')}</div>${body}</div>`
  if (!sheet.open) sheet.showModal()
  sheet.scrollTop = 0
}
sheet.addEventListener('click', (e) => {
  if (e.target === sheet) sheet.close()
})
async function copy(text) {
  if (navigator.clipboard)
    try {
      await navigator.clipboard.writeText(text)
      toast('복사했어요.')
      return
    } catch {}
  const el = document.createElement('textarea')
  el.value = text
  ;(sheet.open ? sheet : document.body).append(el)
  el.select()
  const ok = document.execCommand('copy')
  el.remove()
  if (ok) toast('복사했어요.')
  else modal('직접 복사해 주세요', `<code>${esc(text)}</code>`)
}
async function api(path, body, token) {
  if (offline) throw Error('미리 보기 모드입니다.')
  if (site) return site.api(path, body, token)
  let res
  try {
    res = await fetch('/api/' + path, {
      method: body ? 'POST' : 'GET',
      headers: {
        ...(token ? { 'x-session': token } : {}),
        ...(body ? { 'Content-Type': 'application/json' } : {}),
      },
      body: body ? JSON.stringify(body) : undefined,
      signal: AbortSignal.timeout(23000),
    })
  } catch {
    throw Error('연결을 확인해 주세요.')
  }
  const data = await res.json()
  if (!res.ok) throw Object.assign(Error(data.error), { status: res.status })
  return data
}
function path(part) {
  return state.code + '/' + identity.role + '/' + part
}
function page(content, cls = '', label = '', button = '') {
  forum = null
  graph?.destroy()
  graph = null
  const same = screen === label
  screen = label
  app.innerHTML = `<header>${b('home', 'AIPARTY 밋업', 'brand')}<nav>${site && label === 'home' ? b('account', '로그인') : ''}${button || b('help', '사용법', 'help')}</nav></header>
    <main class="${cls}">${content}</main>`
  accountStatus()
  if (!same) window.scrollTo(0, 0)
}
const eyebrow = (t) => `<div class="eyebrow">${t}</div>`
let film = null,
  graph = null
function stop() {
  connector.stop()
  forum = null
  clearTimeout(timer)
  $('#toast').textContent = ''
  film?.cancel()
  film = null
  gen++
  stamp = ''
  active = false
  modelError = ''
  selected = ''
  liveKey = ''
  qr = null
  if (sheet.open) sheet.close()
}
function home() {
  if (offline) return demo()
  if (site && new URLSearchParams(location.search).has('demo')) readAccount()
  stop()
  history.replaceState(null, '', base)
  const pending = site
    ? Object.keys(cache)
        .filter((k) => /^meetup-approval:\d{6}$/.test(k))
        .map((k) => k.slice(-6))
        .filter((c) => connector.saved(c))
    : []
  const recent = Object.keys(cache)
    .filter((k) => /^party:\d{6}:(me|host)$/.test(k))
    .reverse()
  page(
    `${art()}<h1>내 비서가 먼저<br>인사할게요.</h1>
    <p>밋업 이름만 정하세요.<br>누구와 앉고 무슨 얘기를 나눌지 비서들이 정해요.</p>
    <div class="actions">${b('code', '코드로 참가', 'dark')}${config.guestOnly ? '' : b('create', '밋업 만들기', 'secondary')}</div>
    <div class="previews">${b('demo', demoCount + '명 매칭 보기 ' + arrow, 'text preview')}${b('demoforum', '발제 체험 ' + arrow, 'text preview')}</div>
    ${pending.map((c) => b('resume-approval:' + c, (connector.saved(c)?.ready ? '승인 대기' : '비서 연결 확인') + ' · ' + c, 'secondary sm mt')).join('')}
    ${recent.length ? b('recent', '참여 중인 밋업으로 돌아가기', 'muted small') : ''}`,
    'home',
    'home',
  )
}
function help() {
  modal(
    '처음 오셨나요?',
    `<h3>1. 밋업에 입장해요</h3><p>진행자는 밋업 이름을 입력하고 QR을 보여 주세요. 참가자는 카메라로 스캔하거나 여섯 자리 코드를 입력해요.</p>
    <h3>2. 비서에게 맡겨요</h3><p>관심사와 원하는 분위기를 고르면 이 기기의 규칙 기반 비서가 대신 인사해요. ${site ? '‘내 에이전트 연결’을 눌러 웹을 조작할 수 있는 비서에게 초대를 보내세요. 비서가 보낸 관심사를 확인하고 원하는 권한만 맡기세요.' : '직접 연결한 에이전트로도 참여할 수 있어요.'} 진행 중에는 이 화면을 켜 두세요.</p>
    <h3>3. 테이블에서 만나요</h3><p>모든 비서가 주제를 제안하고 답한 뒤, 서로의 초대와 취향으로 2~8명씩 자리를 찾아요. 3명부터 마지막 참가 후 90초가 지나면 자동으로 시작해요. 식사는 진행자가 따로 추가할 수 있어요.</p>
    <h3>4. 함께 답해요</h3><p>자리가 정해지면 진행자가 ‘모두에게 질문하기’를 누르세요. 직접 답하거나 이번 모임에 한해 비서에게 답변을 맡길 수 있어요.</p>
    ${site ? '<h3>스킬로 참가</h3><p>도구를 실행할 수 있는 비서에게 <a href="/meetup/skill.md" target="_blank" rel="noopener noreferrer">skill.md</a>와 밋업 초대 링크를 함께 보내세요. 비서가 돌려주는 확인 링크를 열어 등록을 마치세요.</p><h3>로그인과 내 정보</h3><p>회원도 게스트도 참가할 수 있어요. 로그인하면 기존 표시 이름을 선택할 수 있어요. 대화 기록과 회원 번호는 방에 보내지 않아요. 진행자 기기에서 응답을 처리하니 신뢰하는 분의 초대 링크를 이용하세요.</p>' : ''}
    <small>AIPARTY 밋업 연구용 시제품. 모임 참여는 지지 의사로 기록되지 않아요. 방은 6시간 후 만료돼요.</small>`,
  )
}
function code() {
  modal(
    '참가 코드',
    `<input class="code" id="code" inputmode="numeric" maxlength="6" placeholder="000000" autocomplete="off" aria-label="참가 코드">${b('enter', '참가하기', 'primary')}`,
  )
  $('#code').focus()
}
function create() {
  page(
    `${scene(true)}<h1>밋업 이름은 뭘로 할까요?</h1>
    <p class="sub">자리와 첫 이야기는 비서들이 정할게요.</p>
    <form id="new"><input id="title" aria-label="밋업 이름" placeholder="예: 우리가 살고 싶은 도시" autocomplete="off" maxlength="32" enterkeyhint="go" required>
    <div class="stack">${b('new', '밋업 열기', 'dark')}</div></form>`,
    'launch',
    'create',
    b('home', '취소'),
  )
  $('#title').focus()
}
const menuRow = (m = '') =>
  `<div class="field"><input maxlength="30" aria-label="메뉴" placeholder="메뉴 이름" value="${esc(m)}">${b('remove', '−', 'x', 'aria-label="메뉴 삭제"')}</div>`
function step(num, title, desc) {
  return (
    eyebrow(esc(state.title) + (state.menu.length ? ' &nbsp; · &nbsp; ' + num + ' / 2' : '')) +
    `<h1>${title}</h1><p class="sub">${desc}</p>`
  )
}
const segment = (name, options, value) =>
  `<div class="segment" data-group="${name}">${options.map(([id, label]) => b(name + ':' + id, label, id === value ? 'on ' + id : '', `aria-pressed="${id === value}"`)).join('')}</div>`
async function join(code, force = false) {
  if (!/^\d{6}$/.test(code)) return toast('여섯 자리 숫자를 입력해 주세요.')
  if (!force && stash(code, 'me').token) return resume(code, 'me')
  const info = await api(code + '/info')
  if (info.phase !== 'open') throw Error('모집이 끝났어요. 진행자에게 물어보세요.')
  if (info.count >= 30) throw Error('정원 30명이 모였어요.')
  stop()
  state = info
  identity = {}
  history.replaceState(null, '', base + '?join=' + code)
  edit = {
    name: '',
    tags: [],
    pace: 'any',
    style: 'similar',
    likes: [],
    exclude: [],
    skip: !info.menu.length,
    apple: false,
  }
  if (site) {
    const draft = cache.getItem('party:draft:' + code)
    if (draft) {
      cache.removeItem('party:draft:' + code)
      const saved = JSON.parse(draft)
      if (saved.until > Date.now()) Object.assign(edit, saved.fields)
    }
  }
  interest()
  if (site) {
    const key = initialClaim
    initialClaim = ''
    await connector.restore(code, key)
  }
}
function appleChoice() {
  return `${
    config.apple && !state.demo
      ? `<div class="section">이 기기에서 사용할 비서</div>${segment(
          'apple',
          [
            ['off', '기본 규칙'],
            ['apple', 'Mac 온디바이스 AI'],
          ],
          edit.apple ? 'apple' : 'off',
        )}`
      : ''
  }`
}
let forum = null,
  initialClaim = '',
  demoBurst = false
const connector = connectionUI({
  api,
  modal,
  button: b,
  copy,
  esc,
  toast,
  site,
  sheet,
  waiting: (status) => {
    if (!['interest', 'meal'].includes(screen)) return
    if (status === 'expired') {
      delete edit.claim
      edit.auto = false
      edit.direct = false
    }
    edit.approval = status
    interest()
  },
  update: (card) => {
    if (!['interest', 'meal'].includes(screen)) return
    edit.approval = 'ready'
    Object.assign(edit, card, { auto: false, canMatch: card.direct, direct: false })
    interest()
    window.scrollTo(0, 0)
  },
})
const autoControl = () =>
  state.demo
    ? ''
    : `<label class="mandate"><input type="checkbox" id="consent" ${edit.auto ? 'checked' : ''}>
  <span><strong>발제에 비서가 대신 답하기</strong><small>${edit.claim || edit.linked ? '연결한 비서에게 발제 질문을 보내고' : '이 기기에서 관심사별 예시 문장으로'} 이번 밋업에 공개할 제안을 자동으로 올려요. 내 의견이나 투표로 집계되지 않아요.</small></span></label>`
function askQuestion() {
  modal(
    '모두에게 질문하기',
    `<p>${state.demo ? '가상 비서 20명이 관심사별 예시를 답해요.' : '답변을 맡긴 비서에게 질문이 전달돼요. 질문과 답변은 방에 공개돼요.'}</p>
  <textarea id="question" maxlength="120" rows="3" placeholder="여러분은 어떻게 생각하세요?" aria-label="발제 질문"></textarea>
  <div class="examples">${examples.map((q, i) => b('example:' + i, q, 'example')).join('')}</div>
  ${b('publish-question', '전체에게 묻기', 'dark mt')}`,
  )
  $('#question').focus()
}
function fireDemo(text) {
  const r = state,
    q = (r.forum = { id: crypto.randomUUID(), text, answers: [], closed: false }),
    ticket = gen
  forum.sync(r)
  const order = [...r.people].sort((a, b) => hash(a.name + text) - hash(b.name + text))
  order.forEach((p, i) => {
    setTimeout(
      () => {
        if (ticket !== gen || state !== r || r.forum !== q || q.closed || !forum) return
        let answer = suggestion(p, text, r.people.indexOf(p), true)
        for (let j = 0; j < 8 && q.answers.some((a) => a.text === answer); j++) {
          answer = suggestion({ ...p, id: p.id + '-' + j }, text, r.people.indexOf(p) + j + 1, true)
        }
        q.answers.push({ id: p.id, via: 'local', text: answer })
        if (q.answers.length === r.count) q.closed = true
        forum.sync(r)
      },
      550 + i * 147 + (hash(p.id + text) % 117),
    )
  })
}
async function myAction(route, body = {}) {
  const member = stash(state.code, 'me')
  if (!member.token) return
  const r = await api(state.code + '/me/' + route, body, member.token)
  state = identity.role === 'host' ? await api(path('state'), null, identity.token) : r
  if (sheet.open) sheet.close()
  draw()
}
async function permissions() {
  const r = state.host ? await api(state.code + '/me/state', null, stash(state.code, 'me').token) : state
  modal(
    '비서에게 맡긴 범위',
    `<h3>${r.me.linked ? '외부 비서 연결됨' : '이 기기의 규칙 기반 비서'}</h3>
 <p>${r.me.auto ? '발제 질문에 대신 답할 수 있어요. 끄면 이번 질문의 답변도 철회돼요.' : '자동 답변이 꺼져 있어요. 켜면 현재 질문부터 방이 끝날 때까지 비서가 답변을 공개할 수 있어요.'}</p>
 ${b('allow:' + (r.me.auto ? 'no' : 'yes'), r.me.auto ? '자동 답변 끄기' : '자동 답변 켜기', 'dark')}
 ${r.me.linked ? b('disconnect', '비서 연결 해제', 'text mt') : ''}`,
  )
}

function interest() {
  page(
    `${edit.claim ? step(1, '비서가 도착했어요', '아래 내용을 확인하고 승인하면 밋업에 참가해요.') : step(1, '무엇을 바꾸고 싶나요?', '이야기할 주제를 2~4개 골라 주세요. 첫 번째가 가장 중요해요.')}
    ${
      site && !state.demo && !edit.linked
        ? edit.claim
          ? `<div class="paired approval" role="status"><div><strong>승인 대기</strong><small>${esc(edit.name)} · ${esc(edit.tags.join(' · '))}</small></div>${b('review-agent', '권한 확인 ↓', 'dark sm')}</div>`
          : edit.approval === 'waiting'
            ? `<div class="signal-box approval" role="status"><div><strong>비서 응답 대기</strong><small>답이 오면 여기서 승인할 수 있어요.</small></div>${b('connect', '초대 보기', 'text small')}</div>`
            : (edit.approval === 'expired'
                ? '<p class="expired" role="status">이전 초대가 만료되거나 취소됐어요. 새 초대를 보내 주세요.</p>'
                : '') +
              b(
                'connect',
                edit.approval === 'expired' ? '다시 연결하기' : '내 에이전트 연결 ' + arrow,
                'secondary mb',
              )
        : ''
    }
    <input id="name"  placeholder="오늘 쓸 별명" aria-label="별명" maxlength="12" value="${esc(edit.name)}" autocomplete="off">
    ${site && !state.demo ? b('alias', '로그인해서 표시 이름 쓰기', 'text identity-option') : ''}
    <div class="bar section"><span>관심사 &nbsp;<small id="tagcount">2~4개</small></span>${site ? '' : b('byoa', '쓰던 AI로 채우기 ' + arrow)}</div>
    <div class="fields">${fields.map(([name, group]) => `<section><h3>${name}</h3><div class="line">${group.map((t) => b('tag:' + topics.indexOf(t), esc(t), 'chip')).join('')}</div></section>`).join('')}</div>
    <div class="section">편한 자리</div>
    ${segment(
      'pace',
      [
        ['small', '소수로 깊게'],
        ['any', '어디든'],
        ['large', '여럿이 활발히'],
      ],
      edit.pace,
    )}
    <div class="section">만나고 싶은 사람</div>
    ${segment(
      'style',
      [
        ['similar', '관심사가 비슷한 사람'],
        ['new', '새 관점을 줄 사람'],
      ],
      edit.style,
    )}
    ${state.menu.length ? '' : appleChoice()}
    ${autoControl()}
    ${edit.claim && edit.canMatch ? `<label class="mandate"><input type="checkbox" id="direct" ${edit.direct ? 'checked' : ''}><span><strong>매칭도 연결한 비서에게 맡기기</strong><small>익명 관심사와 제안을 받아 직접 상대를 골라요. 메뉴가 있으면 투표도 맡겨요. 꺼두면 이 기기에서 매칭해요.</small></span></label>` : ''}
    <div class="stack">${b('meal', state.menu.length ? '다음' : edit.claim ? '승인하고 참가하기' : '내 비서에게 맡기기', 'dark')}${edit.claim || edit.approval === 'waiting' ? b('unclaim', edit.claim ? '승인 요청 거절' : '초대 취소', 'text small') : ''}</div>
    ${state.menu.length ? '' : `<p class="foot">${state.demo ? '미리 보기예요. 이 탭에서만 계산해요.' : site ? '별명은 방에, 관심사는 다른 비서에게 보여요. 진행자 기기에서 최대 6시간 처리해요.' : '이 밋업의 자리와 대화 주제만 맡겨요. 별명은 방에, 관심사는 다른 비서에게 보여요. 방은 6시간 후 사라져요.'}</p>`}`,
    '',
    'interest',
    b(
      identity.token ? 'backroom' : site && !state.demo && stash(state.code, 'host').token ? 'host' : 'home',
      '돌아가기',
    ),
  )
  if ($('#direct')) $('#direct').onchange = (e) => (edit.direct = e.target.checked)
  if ($('#consent')) $('#consent').onchange = (e) => (edit.auto = e.target.checked)
  $('#name').oninput = (e) => (edit.name = e.target.value)
  updateTags()
}
function updateTags() {
  for (const t of app.querySelectorAll('.chip')) {
    const topic = topics[+t.dataset.act.split(':')[1]],
      on = edit.tags.includes(topic)
    t.classList.toggle('on', on)
    t.setAttribute('aria-pressed', on)
    t.textContent = (topic === edit.tags[0] ? '★ ' : '') + topic
  }
  $('#tagcount').textContent = edit.tags.length + ' / 4'
}
function meal() {
  if (!edit.name.trim()) {
    toast('오늘 쓸 별명을 입력해 주세요.')
    $('#name').focus()
    return
  }
  if (edit.tags.length < 2) return toast('관심사를 두 가지 이상 골라주세요.')
  if (!state.menu.length) return register()
  page(
    `${step(2, '함께 뭘 먹을까요?', '못 먹는 메뉴는 꼭 제외하세요. 한 명이라도 제외하면 함께 먹을 후보에서 빠져요.')}
    <div class="box flush">${
      edit.skip
        ? '<p class="item">식사 결정에 참여하지 않아요.</p>'
        : state.menu
            .map(
              (m, i) =>
                `<div class="bar item meal"><span>${esc(m)}</span>${segment(
                  'food' + i,
                  [
                    ['like', '좋아요'],
                    ['ok', '무관'],
                    ['no', '제외'],
                  ],
                  edit.likes.includes(i) ? 'like' : edit.exclude.includes(i) ? 'no' : 'ok',
                )}</div>`,
            )
            .join('')
    }</div>
    ${b('skip', edit.skip ? '다시 식사에 참여' : '식사만 빠질게요')}
    <p class="small mt">재료와 알레르기는 현장에서 따로 확인해 주세요.</p>
    ${appleChoice()}
    <div class="stack">${b('register', edit.claim ? '승인하고 참가하기' : identity.token ? '바뀐 조건으로 맡기기' : '내 비서에게 맡기기', 'dark')}</div>
    <p class="foot">${state.demo ? '미리 보기예요. 입력은 이 탭 안에서만 사용해요.' : site ? '별명은 방에, 관심사는 다른 비서에게 보여요. 진행자 기기에서 자리와 메뉴를 정하고 제외 항목과 투표를 최대 6시간 처리해요.' : '이번 밋업의 자리·주제·메뉴 결정만 맡겨요. 별명은 방에, 관심사는 다른 비서에게 공유돼요. 서버는 제외 번호와 투표를 처리하고 6시간 뒤 방을 지워요. 진행자에게 개인별 식사 응답은 보이지 않아요.'}</p>`,
    '',
    'meal',
    b('prev', '이전'),
  )
}
async function register() {
  const { tags, name, pace, exclude, skip, style, likes, apple } = edit
  if (state.demo) {
    if (state.menu.length && !skip && exclude.length === state.menu.length)
      return toast('식사에서 빠지거나 가능한 메뉴를 골라 주세요.')
    const user = { name, tags, pace, skip, exclude, style, likes }
    return demo(user)
  }
  const r = await api(
    state.code + '/join',
    {
      tags,
      name: name.trim(),
      pace,
      exclude,
      skip,
      style,
      menu: state.menu,
      claim: edit.claim,
      auto: !!edit.auto,
      direct: !!edit.direct,
    },
    identity.token,
  )
  connector.clear(r.code)
  pref = { style, likes, apple }
  store(r, 'me', { token: r.token || identity.token, pref, id: r.me.id })
  enter(r, 'me')
}
async function resume(code, role) {
  const s = stash(code, role)
  if (!s.token) return join(code, true)
  try {
    const r = await api(code + '/' + role + '/state', null, s.token)
    enter(r, role)
  } catch (e) {
    if (e.status === 403 || e.status === 404) {
      forget(code, role)
      home()
    }
    throw e
  }
}
function enter(r, role) {
  stop()
  identity = { role, ...stash(r.code, role) }
  pref = identity.pref || {}
  active = true
  state = r
  errs = 0
  history.replaceState(null, '', base + '?' + role + '=' + r.code)
  if (role === 'host') {
    const epoch = gen
    api(r.code + '/qr', null, identity.token)
      .then((data) => {
        if (gen === epoch) {
          qr = data
          stamp = ''
          draw()
        }
      })
      .catch(error)
  }
  draw()
}
async function poll() {
  if (!active || polling || busy) return
  const epoch = gen
  polling = true
  try {
    let r = await api(path('state'), null, identity.token)
    if (epoch !== gen || busy || !active) return
    // A host may have joined from this very browser. Keep that local delegate running in host view.
    const member = stash(r.code, 'me')
    const alsoHost = r.host && member.token && (['ask', 'reply'].includes(r.phase) || !!r.forum)
    if (alsoHost) {
      try {
        r = await api(r.code + '/me/state', null, member.token)
      } catch (e) {
        if (e.status === 403) forget(r.code, 'me')
        else throw e
      }
    }
    if (r.box) {
      const { phase, round } = r.box
      const pref = member.pref || {}
      let advice = {}
      if (pref.apple && config.apple) {
        try {
          advice = await api(r.code + '/apple', { style: pref.style }, member.token)
        } catch {
          modelError = 'Mac 모델을 사용할 수 없어 기본 규칙으로 계속했어요.'
        }
      }
      if (epoch !== gen || busy || !active) return
      r = await api(r.code + '/me/send', { ...decide(r.box, pref, advice), phase, round }, member.token)
    }
    if (
      r.me?.auto &&
      !r.me.linked &&
      r.forum &&
      !r.forum.closed &&
      !r.forum.answers.some((a) => a.id === r.me.id) &&
      epoch === gen &&
      !busy &&
      active
    ) {
      const q = r.forum
      r = await api(r.code + '/me/suggest', { qid: q.id, text: suggestion(r.me, q.text) }, member.token)
    }
    if (alsoHost && epoch === gen) r = await api(path('state'), null, identity.token)
    if (epoch === gen && !busy && active) {
      if (r.phase !== state.phase && sheet.open) sheet.close()
      state = r
      draw()
      errs = 0
    }
  } catch (e) {
    if (epoch !== gen) return
    if ([403, 404].includes(e.status)) {
      forget(state.code, identity.role)
      home()
      error(e)
    } else if (e.status !== 409 && ++errs % 5 === 1) error(e)
  } finally {
    polling = false
  }
}
function nextPoll() {
  const delay =
    site && active && identity.role === 'me' && !stash(state.code, 'host').token
      ? (state.phase === 'done'
          ? state.forum && !state.forum.closed
            ? 3000
            : 6900
          : state.phase === 'open'
            ? 4500
            : 2200) +
        Math.random() * 900
      : 1350
  setTimeout(() => {
    poll()
    nextPoll()
  }, delay)
}
nextPoll()
window.addEventListener('meetup-poll', () => {
  if (active && state?.phase === 'done') {
    poll()
    setTimeout(poll, 1400)
  }
})
document.addEventListener('visibilitychange', () => {
  if (!document.hidden) poll()
})
const avatar = (p) => (state.demo ? demoAgent(p) : '')
const person = (id) => state.people.find((p) => p.id === id)
const names = (list, remove = false) =>
  `<div class="names">${list.map((p) => b(remove ? 'kick:' + p.id : 'noop', avatar(p) + '<span class="truncate">' + esc(p.name) + '</span>', 'row', remove ? '' : 'tabindex="-1"')).join('')}</div>`
function draw() {
  const r = state
  if (r.phase === 'done' && screen === 'cinema' && forum && !r.demo) {
    forum.sync(r)
    return
  }
  const key = JSON.stringify([
    r.phase,
    r.startsAt,
    r.approvals,
    r.expiredApprovals,
    r.paused,
    r.menu,
    r.people.map((p) => [p.id, p.name, p.ready, p.external]),
    qr?.url,
    r.me,
    selected,
    modelError,
  ])
  if (key === stamp) return
  stamp = key
  if (r.phase === 'open') return r.host ? lobby() : waiting()
  if (r.phase !== 'done') return talking()
  return results()
}
function statusText(r) {
  if (r.paused) return '진행자가 시작할 때까지 기다려 주세요.'
  if (!r.startsAt) return '3명부터 마지막 입장 후 90초 뒤에 시작해요.'
  const at = Date.now() + r.remaining
  return `<span class="clock" data-at="${at}">${Math.ceil(r.remaining / 1000)}초 뒤 자동 시작</span>`
}
setInterval(() => {
  const clock = $('.clock')
  if (clock) {
    const n = Math.ceil((Number(clock.dataset.at) - Date.now()) / 1000)
    clock.textContent = n > 0 ? n + '초 뒤 자동 시작' : '시작하고 있어요'
  }
}, 300)
function lobby() {
  const r = state
  const own = connector.saved(r.code)
  const url = qr?.url || ''
  const local = /\/\/(127\.0\.0\.1|localhost)[:/]/.test(url)
  page(
    `${eyebrow('Hosting')}<div class="bar responsive"><h1>${esc(r.title)}</h1><span class="live">참가자 기다리는 중</span></div>
    <section class="two">
    <div class="box center">
      ${qr ? `<img class="qr" src="${qr.qr}" alt="참가 QR 코드">` : ''}
      <div class="bigcode">${r.code.slice(0, 3)} ${r.code.slice(3)}</div>
      ${site ? '<p class="small mb">이 탭이 방을 운영해요. 종료할 때까지 켜 두세요.</p>' : ''}
      ${local ? '<p class="small mb">이 주소는 이 Mac에서만 열려요. 휴대폰 초대는 Wi-Fi용 실행 파일을 이용하세요.</p>' : ''}
      <div class="row" style="justify-content:center">${b('copy', '링크 복사', 'secondary sm')}${b('guest', stash(r.code, 'me').token ? '내 자리 보기' : '나도 참가', 'secondary sm')}</div>
    ${site && qr ? b('copy-room-instructions', '에이전트용 초대 복사', 'text small mt') : ''}
    </div>
    <div><div class="bar"><div><span class="count">${r.count}</span> <small>/ 30명</small></div>${b('start', '바로 시작', 'dark sm', r.count < 3 ? 'disabled' : '')}</div>
    <div class="progress"><b style="width:${(r.count * 100) / 30}%"></b></div>
    ${site && (r.approvals || r.expiredApprovals || own) ? `<div class="signal-box host-approvals" role="status"><strong>${r.approvals ? '승인 대기 ' + r.approvals + '명' : own ? '내 비서 응답 대기' : '승인 요청 만료'}</strong><small>${r.approvals ? '참가자가 자신의 화면에서 승인하면 인원에 반영돼요.' : own ? '비서가 제출하면 참가 화면에서 승인할 수 있어요.' : '10분이 지나 승인할 수 없어요. 새 초대를 보내 주세요.'}</small>${own ? b('guest', '내 요청 확인', 'text small') : !stash(r.code, 'me').token ? b('my-agent', '내 비서 연결', 'text small') : ''}</div>` : ''}

    <div class="bar"><small>${r.paused ? '자동 시작을 멈췄어요.' : statusText(r)}</small>${b('schedule', r.paused ? '자동 시작 켜기' : '잠시 멈추기', 'text small')}</div>
    ${r.count ? '<p class="small">참가자는 화면을 켜 두세요. 별명을 눌러 내보낼 수 있어요.</p>' : ''}
    ${names(r.people, true)}
    ${r.menu.length ? `<p class="small mt">메뉴 후보 &nbsp; ${r.menu.map(esc).join(' · ')}</p>` : !r.count ? b('menu', '＋ 식사도 함께 정하기', 'muted small mt') : ''}</div></section>
    <div class="mt">${b('end', '밋업 종료', 'muted small')}</div>`,
    'wide',
    'lobby',
  )
}
function waiting() {
  const r = state
  page(
    `<div class="center">${art()}${eyebrow(esc(r.title) + ' · ' + r.count + '명')}<h1>준비됐어요, ${esc(r.me.name)}님.</h1>
    <p class="sub">${statusText(r)}<br>대화가 끝날 때까지 화면을 켜 두세요.</p>
    <span class="pill">${r.me.linked ? '등록한 외부 비서' : r.me.external ? '외부 비서 연결 모드' : pref.apple && config.apple ? '이 Mac의 온디바이스 AI' : '이 기기의 규칙 기반 비서'}</span></div>
    <div class="stack">${r.me.external ? b('revoke', '기본 비서로 돌아가기', 'secondary') : site ? '' : b('pair', '내 에이전트 직접 연결', 'secondary')}
    ${b('edit', '내 취향 수정')}${b('permissions', '비서 설정', 'text small')}</div>
    <div class="bar mt">${b('leave', '나가기', 'muted small')}${stash(r.code, 'host').token ? b('host', '진행 화면으로') : ''}</div>`,
    '',
    'waiting',
  )
}
function talking() {
  const r = state
  const asking = r.phase === 'ask',
    pending = r.people.filter((u) => !u.ready)
  const ready = r.count - pending.length
  const progress = (asking ? 0 : 50) + (50 * ready) / r.count
  const count = ready + ' / ' + r.count + '명 응답'
  const waitingFor = pending.map((p) => p.name).join(', ')
  if (screen === 'talk' && $('#round-label')) {
    $('#round-label').textContent = (r.demo ? 'Preview · ' : '') + (asking ? '01 / 02' : '02 / 02')
    $('#stage-title').textContent = asking ? '인사를 나누고 있어요' : '답장을 모으고 있어요'
    $('#stage-description').textContent = asking
      ? '서로의 관심사를 보고 이야기를 제안해요.'
      : '서로의 초대를 보고 잘 맞는 자리를 찾아요.'
    $('#stage-progress').style.width = progress + '%'
    $('#stage-count').textContent = count
    if ($('#pending')) $('#pending').textContent = waitingFor
    if ($('#return-local')) $('#return-local').hidden = !r.me?.external
    if ($('#return-device')) $('#return-device').hidden = !r.me?.direct
    return
  }
  page(
    `<div class="center">${scene()}<div class="signal" aria-hidden="true"><i></i><i></i><i></i></div><div class="eyebrow" id="round-label">${(r.demo ? 'Preview · ' : '') + (asking ? '01 / 02' : '02 / 02')}</div>
    <h1 id="stage-title">${asking ? '인사를 나누고 있어요' : '답장을 모으고 있어요'}</h1>
    <p id="stage-description" class="mt">${asking ? '서로의 관심사를 보고 이야기를 제안해요.' : '서로의 초대를 보고 잘 맞는 자리를 찾아요.'}</p>
    <div class="progress"><b id="stage-progress" style="width:${progress}%"></b></div>
    <p class="small" id="stage-count">${count}</p></div>
    ${
      r.host && !r.demo
        ? `<p class="small mt">기다리는 중 · <span id="pending">${esc(waitingFor)}</span></p><p class="small mt">참가자의 화면을 다시 켜 주세요. 자리를 비운 사람이 있다면 모집을 다시 열고 정리할 수 있어요.</p>${b('reset', '모집 다시 열기')}`
        : r.me?.external
          ? b('revoke', '기본 비서로 돌아가기', 'text', 'id="return-local"')
          : ''
    }
    ${r.me?.direct ? b('disconnect', '외부 비서 연결 해제', 'secondary', 'id="return-device"') : ''}
    ${!r.host ? b('leave', '참여 철회', 'small muted') : ''}`,
    '',
    'talk',
  )
}
const number = (n) => String(n).padStart(2, '0')
function food() {
  if (!state.menu.length) return ''
  const f = state.result.food
  const title = !f.count
    ? '식사는 건너뛰어요'
    : f.hold
      ? '메뉴 결정을 보류했어요'
      : '오늘은 ' + esc(state.menu[f.id])
  const detail = f.hold
    ? '모두가 먹을 수 있는 공통 후보가 없어요. 새 메뉴를 함께 확인해 주세요.'
    : f.count
      ? f.count +
        '명 식사 · ' +
        f.yes +
        '명 선호' +
        (f.tie ? ' · 동점이라 위쪽 후보 선택' : '') +
        ' · 주문 전 재료 확인'
      : '참여자가 없어요.'
  return `<div class="food"><div class="dish"><svg viewBox="0 0 24 24" width="27" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M3 16a9 9 0 0118 0M2 17h20M4 20h16M12 7V4M10.5 4h3"/></svg></div><div><h2>${title}</h2><p class="small">${detail}</p></div></div>`
}
function map(t) {
  return `<div class="map"><div class="table-number t${(t.no - 1) % 6}"><small>TABLE</small><b>${number(t.no)}</b></div>
    ${t.ids
      .map((id, i) => {
        const a = (i * 2 * Math.PI) / t.ids.length,
          p = person(id)
        return `<div class="seat ${id === state.me?.id ? 'you' : ''}" style="left:${50 + 37 * Math.sin(a)}%;top:${50 - 39 * Math.cos(a)}%">${avatar(p)}<span class="truncate">${esc(p.name)}</span></div>`
      })
      .join('')}</div>
    <div class="question">${eyebrow(t.topic + ' · 첫 질문')}${t.question}</div>`
}
function grid() {
  return `<div class="cardgrid">${state.result.tables.map((t, i) => b('table:' + i, `<div class="bar"><strong><em>${number(t.no)}</em> ${esc(t.topic)}</strong><b>${t.ids.length}명</b></div><span class="members">${t.ids.map((id) => `<span class="memberBadge">${esc(person(id).name)}</span>`).join('')}</span><span class="bottom">${esc(t.question)}</span>`, 'tablecard t' + (i % 8))).join('')}</div>`
}
function tableDetails(i) {
  const r = state,
    t = r.result.tables[i]
  const choose = r.demo
    ? `<h3 class="section">누구의 만남을 볼까요?</h3><div class="choose-replay">${t.ids.map((id) => b('follow:' + id, '▷ ' + esc(person(id).name), 'secondary sm')).join('')}</div>`
    : ''
  const chats =
    r.links && t.ids.includes(r.me.id)
      ? `<h3 class="section">내 비서가 나눈 대화</h3>${r.links.map((l, j) => b('chat:' + j, `<div class="row">${avatar(person(l.id))}<div>${esc(person(l.id).name)}<p class="small">${l.shared.length ? l.shared.map(esc).join(' · ') : '서로 다른 관심사'}</p></div></div>${arrow}`, 'bar item', 'style="text-align:left;width:100%"')).join('')}`
      : ''
  modal('테이블 ' + number(t.no), map(t) + chats + choose)
}
function showBoard(play = false, focus = state.me) {
  const r = state,
    tables = r.result.tables
  const owner = r.me?.id || stash(r.code, 'me').id
  const mine = tables.find((t) => t.ids.includes(owner))
  const back = r.demo
    ? b('try', '내 취향으로 보기')
    : r.host && owner
      ? b('guest', '참가 화면')
      : !r.host && stash(r.code, 'host').token
        ? b('host', '진행 화면')
        : b('help', '사용법', 'help')
  const ctrls =
    b('zoom:in', '＋', 'graph-tool', 'aria-label="확대"') +
    b('zoom:out', '−', 'graph-tool', 'aria-label="축소"') +
    b('recenter', mine ? '내 자리' : '처음 위치', 'graph-tool')
  page(
    `<div class="summit"><div class="phase-label"></div>
    <div class="bar"><h1 id="stage-title"></h1>${r.demo ? b('replay', '↻ 다시 보기', 'text replay map-only') : ''}</div>
    <div class="phase-strip"><p class="phase-detail"></p><div class="forum-dock map-only"></div></div></div>
    <div class="match-floor ${play ? 'playing' : 'settled'}">
      <div class="constellation" role="group" aria-label="테이블 지도"><canvas aria-hidden="true"></canvas></div>
      <div class="graph-tools map-only">${ctrls}</div>
      ${
        play
          ? `<canvas class="routes" aria-hidden="true"></canvas>
      <div class="exchange-story">
        <div class="story-a"><small class="ask-name"></small><strong class="ask-line"></strong></div>
        <div class="answer-story"><small class="reply-name"></small><strong class="reply-line"></strong></div>
        <div class="together"></div>
      </div>`
          : ''
      }
    </div>
    ${
      play
        ? `<div class="film-controls"><div class="film-progress"><i></i></div><div class="bar film-bar"><div class="providers">${scene()}<span>가상 밋업</span></div>
    <div class="row">${b('freeze', '잠시 멈춤', 'muted small')}${b('skipfilm', '결과 보기 ' + arrow, 'text')}</div></div></div>`
        : ''
    }
    <div class="map-only"><button class="focus-info" type="button" data-act="details" aria-live="polite"></button>
    ${food()}${modelError ? '<p class="small mt">' + esc(modelError) + '</p>' : ''}
    <div class="bar map-action">${b('all', '전체 목록', 'text muted small')}
    ${r.demo ? (config.guestOnly ? b('home', '처음으로', 'dark sm') : b('create', '밋업 만들기', 'dark sm')) : r.host ? b('reset', '모집 다시 열기') + b('end', '밋업 종료', 'muted small') : b('leave', '참여 철회', 'muted small')}</div></div>`,
    'wide cinema' + (play ? ' in-flight' : ''),
    'cinema',
    back,
  )
  const floor = $('.match-floor')
  function inspect(t, own, i) {
    $('#stage-title').textContent = own
      ? t.no + '번 테이블에서 만나요'
      : mine
        ? t.no + '번 · ' + t.topic
        : r.count + '명, ' + tables.length + '개의 테이블'
    $('.focus-info').dataset.act = 'table:' + i
    $('.focus-info').innerHTML =
      `<span class="focus-icon t${i % 8}">${icon(t.topic)}</span><span><small>${own ? '내 테이블 · ' : ''}${number(t.no)} ${esc(t.topic)} · ${t.ids.length}명</small><strong>${esc(t.question)}</strong></span><span class="open-table">${own && r.links ? '자리와 대화' : '자리 보기'} ${arrow}</span>`
  }
  graph = mountGraph(floor, r, owner, inspect, tableDetails)
  function settle() {
    film = null
    for (const el of app.querySelectorAll('.routes,.exchange-story,.film-controls')) el.remove()
    $('.constellation').inert = false
    $('main').classList.remove('in-flight')
    floor.classList.replace('playing', 'settled')
    floor.style.setProperty('--arrival', 1)
    $('.phase-label').textContent = (r.demo ? '미리 보기  ·  ' : '') + r.title
    $('#stage-title').textContent = mine
      ? mine.no + '번 테이블에서 만나요'
      : r.count + '명, ' + tables.length + '개의 테이블'
    $('.phase-detail').textContent =
      r.count + '명 · ' + tables.length + '개 테이블 · 제안과 답장 ' + r.result.exchanges + '쌍'
    graph.start()
    forum = mountForum($('main'), { owner })
    forum.sync(r)
    if (r.demo && demoBurst) {
      demoBurst = false
      fireDemo(examples[0])
    }
  }
  if (play) {
    $('.constellation').inert = true
    film = animateMatch({ ...r, me: focus, links: personal(r, focus) }, $('main'), settle)
  } else settle()
}
function results() {
  showBoard(false)
}

function conversation(l) {
  const name = esc(person(l.id).name)
  const proposal = (m) => '“' + questionOf(m) + '”' + (m.invite ? ' 이 얘기를 같이 나누고 싶어요.' : '')
  const reply = (q, m) =>
    (q.topic === m.topic && q.angle === m.angle
      ? '좋아요. 이 질문으로 시작해요.'
      : '이런 질문도 어때요? “' + questionOf(m) + '”') + (m.invite ? ' 한 테이블이면 좋겠어요.' : '')
  modal(
    '두 비서의 대화',
    `${state.demo ? `<div class="sample-pair"><span>${demoAgent(person(l.id))}${name}</span><span>${demoAgent(state.me)}나</span></div>` : ''}<p>내 비서와 ${name}님의 비서가 교환한 주제와 초대를 문장으로 풀었어요.${state.demo ? ' 서비스 이미지는 예시예요.' : ''}</p><small>내 비서의 제안</small>
    <div class="bubble right" style="--enter:0s">${proposal(l.mine)}</div><div class="bubble" style="--enter:.44s">${reply(l.mine, l.answer)}</div>
    <small>${name}님의 비서가 보낸 제안</small><div class="bubble" style="--enter:.84s">${proposal(l.theirs)}</div><div class="bubble right" style="--enter:1.28s">${reply(l.theirs, l.response)}</div>
    <p class="small">한 사람의 초대와 실제 자리는 다를 수 있어요. 모든 사람의 선택을 함께 반영했어요.</p>`,
  )
}
function demo(user) {
  stop()
  if (!offline) history.replaceState(null, '', base + (demoBurst ? '?demo&ask' : '?demo'))
  state = setup(demoCount, false)
  identity = {}
  if (user) {
    Object.assign(state.me, user)
    selected = 'mine'
  }
  next(state)
  next(state)
  showBoard(!demoBurst)
}
function recent() {
  modal(
    '내 밋업',
    Object.keys(cache)
      .filter((k) => /^party:\d{6}:(me|host)$/.test(k))
      .map((k) => {
        const [, c, role] = k.split(':')
        return b(
          'resume:' + c + ':' + role,
          c + ' · ' + (role === 'host' ? '진행자' : '참가자'),
          'secondary mt',
        )
      })
      .join(''),
  )
}
async function action(part, body = {}) {
  const r = await api(path(part), body, identity.token)
  if (r.ended || r.left) {
    forget(state.code, identity.role)
    if (r.ended) forget(state.code, 'me')
    return home()
  }
  if (r.key) liveKey = r.key
  state = r
  stamp = ''
  draw()
}
const confirmDo = (label, msg, act) => modal(label, `<p>${msg}</p>${b(act, label, 'dark')}`)
async function handle(target) {
  const [a, n, arg] = target.dataset.act.split(':')
  const r = state
  switch (a) {
    case 'account':
      if (loggedIn)
        return modal(
          'AIPARTY 계정',
          '<p>로그인되어 있어요. 참가할 때 내 표시 이름을 불러올 수 있어요. 별명은 매번 바꿀 수 있어요.</p><a href="/account/">내 계정 관리</a>',
        )
      return location.assign(site.authLink())
    case 'alias': {
      if (!loggedIn && !(await site.user().catch(() => null))) {
        const { name, tags, style, pace } = edit
        cache.setItem(
          'party:draft:' + r.code,
          JSON.stringify({
            fields: { name, tags, style, pace, claim: edit.claim, canMatch: edit.canMatch },
            until: Date.now() + 600000,
            expires: Date.now() + 600000,
          }),
        )
        return location.assign(site.authLink())
      }
      edit.name = await site.alias()
      $('#name').value = edit.name
      $('#name').focus()
      return
    }
    case 'connect':
      return connector.invite(r.code)
    case 'share-agent':
      return connector.share()
    case 'copy-agent':
      return connector.copyLink()
    case 'copy-instructions':
      return connector.copyInstructions()
    case 'copy-room-instructions':
      return qr && connector.copyInstructions(qr.url)
    case 'review-agent':
      $('#consent')?.scrollIntoView({ block: 'center' })
      $('#consent')?.focus({ preventScroll: true })
      return
    case 'resume-approval':
      return join(n)
    case 'my-agent':
      await join(r.code)
      if (screen === 'interest' && !edit.claim) return connector.invite(r.code)
      return
    case 'unclaim':
      await connector.cancel(r.code)
      delete edit.approval
      delete edit.claim
      edit.direct = false
      edit.auto = false
      return interest()
    case 'disconnect':
      return myAction('disconnect')
    case 'ask':
      return askQuestion()
    case 'example':
      $('#question').value = examples[n]
      return
    case 'publish-question': {
      const text = $('#question').value.trim()
      if (!text || /[<>\p{Cc}\p{Cf}]/u.test(text)) return toast('질문을 한 줄로 적어 주세요.')
      if (r.demo) {
        sheet.close()
        return fireDemo(text)
      }
      await action('question', { text })
      sheet.close()
      return
    }
    case 'showforum':
      return forum.show()
    case 'mapback':
      return forum.hide()
    case 'finish':
      if (r.demo) {
        r.forum.closed = true
        return forum.sync(r)
      }
      return action('finish', { qid: r.forum.id })
    case 'burst':
      return fireDemo(r.forum.text)
    case 'permissions':
      return permissions()
    case 'allow':
      return myAction('permission', { allow: n === 'yes' })
    case 'withdraw':
      return myAction('withdraw', { qid: r.forum.id })
    case 'writeanswer':
      return modal(
        '직접 답하기',
        `<p>${esc(r.forum.text)}</p><textarea id="answer" maxlength="140" rows="3" placeholder="이 방에 공개할 한 문장"></textarea>${b('post:' + r.forum.id, '답변 공개', 'dark mt')}`,
      )
    case 'post':
      return myAction('answer', { qid: n, text: $('#answer').value.trim() })
    case 'readanswer': {
      const item = r.forum.answers.find((a) => a.id === n)
      if (item)
        modal(
          esc(person(n).name) + (item.via === 'person' ? '님의 답변' : '님의 비서'),
          `<p>${esc(r.forum.text)}</p><h3 class="section">${esc(item.text)}</h3><small>${item.via === 'person' ? '직접 작성' : r.demo ? '가상 비서의 예시' : item.via === 'agent' ? '외부 비서의 제안' : '이 기기의 규칙 기반 제안'}</small>`,
        )
      return
    }

    case 'noop':
      return
    case 'help':
      return help()
    case 'home':
      return home()
    case 'close':
      return sheet.close()
    case 'demoforum':
      demoBurst = true
      return demo()
    case 'demo':
      return demo()
    case 'skipfilm':
      return film?.finish()
    case 'freeze':
      return film?.pause()
    case 'replay':
      return showBoard(true)
    case 'try':
      film?.cancel()
      film = null
      edit = {
        name: state.me.name,
        tags: [...state.me.tags],
        pace: state.me.pace,
        style: state.me.style || 'new',
        likes: state.me.likes || [],
        exclude: [...state.me.exclude],
        skip: state.me.skip,
        apple: false,
      }
      return interest()
    case 'byoa':
      return modal(
        '평소 쓰던 비서에게 묻기',
        `<div class="import-services">${scene(true)}</div><p>피클, 다츠, 뮤즈, 듀엣 등 평소 쓰는 AI에 아래 요청을 붙여 넣으세요. AI가 이미 알고 있는 취향만 요약해 달라고 할게요.</p><p class="small">답변은 이 화면에서 먼저 확인하고 고칠 수 있어요. 관심사와 자리 취향${state.menu.length ? '·메뉴 선호' : ''}만 읽어요. 계정이나 대화 기록은 가져오지 않아요.</p>
        <details class="mb"><summary>보낼 내용 확인</summary><p class="small">${esc(cardRequest(state.menu))}</p></details>
        ${b('request', '1. 요청 복사', 'secondary mb')}
        <input id="card" placeholder="2. 비서의 답변 붙여넣기" maxlength="2048" autocomplete="off" aria-label="비서의 답변">
        ${b('read', '내가 확인하기', 'dark')}`,
      )
    case 'request':
      return copy(cardRequest(state.menu))
    case 'read': {
      const card = readCard($('#card').value, state.menu.length)
      card.likes = card.likes.filter((i) => !edit.exclude.includes(i))
      Object.assign(edit, card)
      sheet.close()
      interest()
      toast('AI가 고른 취향을 확인하고 원하는 대로 바꿔 주세요.')
      return
    }
    case 'recent':
      return recent()
    case 'resume':
      return resume(n, arg)
    case 'create':
      stop()
      return create()
    case 'code':
      return code()
    case 'enter':
      if (site) target.textContent = '연결 중…'
      try {
        return await join($('#code').value.trim())
      } finally {
        if (site) target.textContent = '참가하기'
      }
    case 'add':
      if ($('#menus').children.length >= 6) return toast('메뉴는 여섯 개까지 가능해요.')
      $('#menus').insertAdjacentHTML('beforeend', menuRow())
      $('#menus').lastElementChild.firstElementChild.focus()
      return
    case 'remove':
      if ($('#menus').children.length <= 2) return toast('메뉴를 두 개 이상 남겨주세요.')
      target.parentElement.remove()
      return
    case 'menu':
      return modal(
        '식사도 함께 정하기',
        `<p>첫 참가자가 들어오기 전에 후보 2~6개를 정해 주세요. 동점이면 위쪽 메뉴가 우선해요.</p><div id="menus">${meals.map(menuRow).join('')}</div>${b('add', '＋ 메뉴 추가')}${b('saveMenu', '식사 추가', 'dark mt')}`,
      )
    case 'saveMenu':
      await action('menu', { menu: [...$('#menus').querySelectorAll('input')].map((el) => el.value.trim()) })
      return sheet.close()
    case 'schedule':
      return action('schedule', { paused: !r.paused })
    case 'new': {
      const title = $('#title').value.trim()
      if (!title) {
        $('#title').focus()
        return toast('밋업 이름을 적어 주세요.')
      }
      if (site) target.textContent = '방을 여는 중…'
      let data
      try {
        data = await api('new', { title })
      } finally {
        if (site) target.textContent = '밋업 열기'
      }
      store(data, 'host', { token: data.token })
      return enter(data, 'host')
    }
    case 'guest':
      return join(r.code)
    case 'host':
      return resume(r.code, 'host')
    case 'tag': {
      const t = topics[n]
      if (edit.tags.includes(t)) edit.tags = edit.tags.filter((x) => x !== t)
      else if (edit.tags.length < 4) edit.tags.push(t)
      else return toast('최대 네 가지까지 선택할 수 있어요.')
      return updateTags()
    }
    case 'meal':
      return meal()
    case 'prev':
      return interest()
    case 'skip':
      edit.skip = !edit.skip
      return meal()
    case 'edit':
      if (state.me.external && !confirm('취향을 다시 저장하면 외부 비서 연결이 해제돼요. 계속할까요?')) return
      active = false
      edit = { ...r.me, ...pref, tags: [...r.me.tags], likes: [...(pref.likes || [])] }
      return interest()
    case 'backroom':
      return resume(r.code, identity.role)
    case 'register':
      return register()
    case 'copy':
      return qr && copy(qr.url)
    case 'start':
      return action('start')
    case 'zoom':
      return graph?.magnify(n === 'in' ? 1.2 : 1 / 1.2)
    case 'recenter':
      return graph?.home()
    case 'table':
      return tableDetails(+n)
    case 'follow':
      sheet.close()
      selected = ''
      return showBoard(true, person(n))
    case 'all':
      return modal('전체 테이블', grid())
    case 'chat':
      return conversation(r.links[n])
    case 'end':
      return confirmDo(
        '밋업 종료',
        '자리와 응답이 모두 지워져요. 참가자 모두가 결과를 확인했나요?',
        'yes:end',
      )
    case 'leave':
      return confirmDo(
        '참여 철회',
        '내 기록이 삭제돼요. 대화가 시작됐다면 전체 배정도 취소되고 모집으로 돌아가요.',
        'yes:leave',
      )
    case 'reset':
      return confirmDo(
        '모집 다시 열기',
        '이번 배정과 대화는 지워져요. 참가자는 남아 있고 조건을 수정할 수 있어요.',
        'yes:reset',
      )
    case 'kick':
      return confirmDo('참가자 내보내기', esc(person(n).name) + '님의 응답도 삭제돼요.', 'yes:remove:' + n)
    case 'yes':
      sheet.close()
      return action(n, { id: arg })
    case 'pair':
      return confirmDo(
        '연결 키 만들기',
        'MCP나 로컬 실행 프로그램을 사용할 때만 필요해요. 키를 발급하면 이 기기의 기본 비서가 멈춰요. 키를 가진 비서가 내 관심사와 익명 제안을 읽고 이번 밋업에서 대신 답할 수 있어요.',
        'issue',
      )
    case 'issue':
      await action('pair')
      return modal(
        '내 비서에 연결',
        `<p>MCP 주소를 등록한 후 비서에게 아래 지시를 전달하세요. 이 방에서 내 답을 대신할 비밀 키가 들어 있어요.</p>
        <code id="address">${esc(config.baseUrl || location.origin)}/mcp</code>${b('address', '주소 복사')}
        <code id="instruction">이번 밋업 키 ${esc(liveKey)}로 party_inbox를 호출해. 대기 중이면 3초 간격으로 확인하고, ask와 reply 차례마다 party_decide를 한 번씩 호출해. 내 관심사와 받은 제안으로 ${pref.style === 'new' ? '새 관점이 있는' : '취향이 비슷한'} 상대를 골라. ${r.menu.length ? `reply에서는 좋아하는 메뉴 번호 [${(pref.likes || []).join(',')}] 중 available에 남은 번호만 투표해.` : 'votes는 빈 배열로 보내.'} done이면 끝내.</code>
        ${b('instruction', '지시 복사')} ${b('key', '키만 복사', 'text muted')}
        <p class="small">기본 비서로 돌아가면 키가 폐기돼요. 외부 서비스에 따라 공개 HTTPS 주소가 필요할 수 있어요. 키는 최대 6시간만 유효해요.</p>${b('close', '완료', 'dark')}`,
      )
    case 'key':
      return copy(liveKey)
    case 'address':
    case 'instruction':
      return copy($('#' + a).textContent)
    case 'revoke':
      liveKey = ''
      return action('unpair')
    default:
      if (target.parentElement.dataset.group) {
        if (a.startsWith('food')) {
          const i = Number(a.slice(4))
          edit.likes = edit.likes.filter((k) => k !== i)
          edit.exclude = edit.exclude.filter((k) => k !== i)
          if (n === 'like') edit.likes.push(i)
          if (n === 'no') edit.exclude.push(i)
        } else edit[a] = a === 'apple' ? n === 'apple' : n
        for (const el of target.parentElement.children) {
          el.className = el === target ? 'on ' + n : ''
          el.setAttribute('aria-pressed', el === target)
        }
      }
  }
}
document.addEventListener('click', async (e) => {
  const target = e.target.closest('[data-act]')
  if (!target || busy || target.disabled) return
  busy = true
  try {
    await handle(target)
  } catch (e) {
    error(e)
  } finally {
    busy = false
  }
})
document.addEventListener('submit', (e) => {
  e.preventDefault()
  if (e.target.id === 'new') app.querySelector('[data-act=new]').click()
})
document.addEventListener('keydown', (e) => {
  if (e.key === 'Enter' && e.target.id === 'code') sheet.querySelector('[data-act=enter]').click()
})
async function init() {
  if (offline) {
    config = { guestOnly: true }
    return demo()
  }
  config = await api('config')
  const search = new URLSearchParams(location.search)
  if (site && search.has('agent'))
    return connector.agentPage(search.get('agent'), new URLSearchParams(location.hash.slice(1)).get('link'))
  if (site && search.has('join')) {
    initialClaim = new URLSearchParams(location.hash.slice(1)).get('claim')
    history.replaceState(null, '', location.pathname + location.search)
  }
  if (!search.has('demo')) readAccount()
  if (search.has('demo') && search.has('ask')) demoBurst = true
  for (const role of ['host', 'me'])
    if (/^\d{6}$/.test(search.get(role))) return resume(search.get(role), role)
  if (search.has('join')) return join(search.get('join'))
  if (search.has('create') && !config.guestOnly) return create()
  if (search.has('demo')) return demo()
  home()
}
init().catch((e) => {
  home()
  error(e)
})
