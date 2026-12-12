import { z } from 'zod'
import { arrange, personal, topics, mailbox } from './engine.js'

const unique = (a) => new Set(a).size === a.length
const fail = (message, status = 400) => {
  throw Object.assign(new Error(message), { status })
}
const need = (ok, msg, status) => {
  if (!ok) fail(msg, status)
}
const clean = (n) =>
  z
    .string()
    .trim()
    .min(1)
    .max(n)
    .regex(/^[^<>\p{Cc}\p{Cf}]+$/u)
const indexes = z.array(z.number().int().min(0).max(5)).max(6).refine(unique)
const menuOptions = z.array(clean(30)).min(2).max(6).refine(unique)
const config = z.object({ title: clean(32), menu: menuOptions.optional().default([]) })
function startRound(r) {
  need(r.phase === 'open', locked, 409)
  need(r.people.length >= 3, '3명 이상 모이면 시작할 수 있어요.')
  r.round = crypto.randomUUID().slice(0, 10)
  r.phase = 'ask'
  delete r.startsAt
}
const profile = z.object({
  name: clean(12),
  pace: z.enum(['small', 'any', 'large']),
  tags: z.array(z.enum(topics)).min(2).max(4).refine(unique),
  exclude: indexes.default([]),
  skip: z.boolean().default(false),
})
const packet = z.object({
  round: z.string(),
  phase: z.enum(['ask', 'reply']),
  messages: z
    .array(
      z.object({
        to: z.string().max(12),
        topic: z.enum(topics),
        angle: z.union([z.literal(0), z.literal(1)]),
        invite: z.boolean(),
      }),
    )
    .max(29),
  votes: indexes.optional(),
})
const locked = '이미 시작했어요. 진행자에게 다시 열어 달라고 해 주세요.'
function reopen(r) {
  delete r.forum
  r.phase = 'open'
  delete r.result
  delete r.round
  for (const p of r.people) {
    delete p.ask
    delete p.reply
  }
}
function accept(r, p, data) {
  const { phase, round, messages, votes } = packet.parse(data)
  need(round === r.round && phase === r.phase && !p[phase], '이미 처리했거나 종료한 차례예요.', 409)
  const box = mailbox(r, p)
  need(
    messages.length === box.others.length &&
      unique(messages.map((m) => m.to)) &&
      messages.every((m) => p.tags.includes(m.topic) && box.others.some((o) => o.id === m.to)) &&
      messages.filter((m) => m.invite).length <= 3,
    '내 관심사로 각 상대에게 한 번씩 답해주세요.',
  )
  if (phase === 'reply')
    need(votes && votes.every((v) => box.available.includes(v)), '선택할 수 없는 메뉴예요.')
  p[phase] = { messages, ...(phase === 'reply' ? { votes } : {}) }
  if (r.people.every((o) => o[phase])) {
    if (phase === 'ask') r.phase = 'reply'
    else {
      r.result = arrange(r)
      r.phase = 'done'
    }
  }
}
function info(r) {
  return {
    title: r.title,
    code: r.code,
    menu: r.menu,
    count: r.people.length,
    phase: r.phase,
    expires: r.expires,
    paused: !!r.paused,
    startsAt: r.startsAt,
    remaining: r.startsAt ? Math.max(0, r.startsAt - Date.now()) : undefined,
  }
}
function view(r, p, host = false) {
  const playing = ['ask', 'reply'].includes(r.phase)
  const out = {
    ...info(r),
    forum: r.forum,
    round: r.round,
    host,
    people: r.people.map((u) => ({
      id: u.id,
      name: u.name,
      ready: playing ? Boolean(u[r.phase]) : true,
      external: !!u.agent || !!u.delegate,
    })),
  }
  if (host && r.phase === 'open') {
    const now = Date.now()
    const tickets = (r.tickets || []).filter((t) => t.card)
    out.approvals = tickets.filter((t) => t.until > now).length
    out.expiredApprovals = tickets.length - out.approvals
  }
  if (p) {
    out.me = {
      id: p.id,
      name: p.name,
      pace: p.pace,
      tags: p.tags,
      exclude: p.exclude,
      skip: p.skip,
      external: !!p.agent,
      linked: !!p.delegate,
      auto: !!p.auto,
      direct: !!p.direct,
    }
    if (playing && !p[r.phase] && !p.agent && !p.direct) out.box = mailbox(r, p)
  }
  if (r.result) {
    out.result = r.result
    if (p) out.links = personal(r, p)
  }
  return out
}

function admit(r, body, existing, id, key) {
  need(r.phase === 'open', locked, 409)
  need(
    !Array.isArray(body.menu) || JSON.stringify(body.menu) === JSON.stringify(r.menu),
    '진행자가 설정을 바꿨어요. 새로고침 후 참가해 주세요.',
    409,
  )
  const data = profile.parse(body)
  if (!r.menu.length) data.skip = true
  need(
    data.exclude.every((i) => i < r.menu.length) && (data.skip || data.exclude.length < r.menu.length),
    '식사하지 않으시면 식사 제외를 선택해 주세요.',
  )

  if (!existing) need(r.people.length < 30, '정원 30명이 모두 모였어요.', 409)
  const p = existing || { id, key }
  need(
    !r.people.some((u) => u !== p && u.name === data.name),
    '같은 별명이 있어요. 다른 이름을 적어주세요.',
    409,
  )
  const t = body.claim ? ticketFor(r, body.claim, 'claim') : null
  if (t) need(t.card && t.agentKey, '비서의 등록을 기다려 주세요.', 409)
  Object.assign(p, data)
  p.auto = body.auto === true
  if (t) {
    p.delegate = t.agentKey
    p.direct = !!t.card.direct && body.direct === true
    p.style = body.style === 'new' ? 'new' : body.style === 'similar' ? 'similar' : t.card.style
    r.tickets = r.tickets.filter((u) => u !== t)
  }
  if (p.direct && ['similar', 'new'].includes(body.style)) p.style = body.style
  delete p.agent

  if (!existing) r.people.push(p)
  return p
}

function hostAction(r, action, body, schedule) {
  switch (action) {
    case 'question':
      need(r.phase === 'done', '자리 배정 후 질문할 수 있어요.', 409)
      need(!r.forum || r.forum.closed, '먼저 이전 질문을 닫아 주세요.', 409)
      r.forum = { id: crypto.randomUUID(), text: clean(120).parse(body.text), answers: [], closed: false }
      break
    case 'finish':
      need(r.forum && r.forum.id === body.qid, '지난 질문이에요.', 409)
      r.forum.closed = true
      break
    case 'start':
      startRound(r)
      break
    case 'schedule':
      need(r.phase === 'open', locked, 409)
      r.paused = z.boolean().parse(body.paused)
      schedule(r)
      break
    case 'menu':
      need(
        r.phase === 'open' && !r.people.length && !r.menu.length,
        '참가자가 들어오기 전에만 식사를 추가할 수 있어요.',
        409,
      )
      r.menu = menuOptions.parse(body.menu)
      break
    case 'remove':
      need(r.phase === 'open', locked, 409)
      r.people = r.people.filter((p) => p.id !== body.id)
      schedule(r)
      break
    case 'reset':
      reopen(r)
      schedule(r)
      break

    default:
      fail('알 수 없는 동작이에요.')
  }
}
const agentCard = z.object({
  name: clean(12),
  tags: z.array(z.enum(topics)).min(2).max(4).refine(unique),
  style: z.enum(['new', 'similar']),
  pace: z.enum(['small', 'any', 'large']),
  direct: z.boolean().default(false),
})
const badLink = '연결이 만료됐거나 해제됐어요.'
function issueTicket(r) {
  need(r.phase === 'open' && r.people.length < 30, '모집이 끝났어요.', 409)
  r.tickets = (r.tickets || []).filter((t) => t.until > Date.now())
  need(r.tickets.length < 60, '진행 중인 연결이 많아요. 잠시 후 다시 시도해 주세요.', 429)
  const ticket = {
    claim: crypto.randomUUID(),
    link: crypto.randomUUID(),
    until: Math.min(Date.now() + 600000, r.expires),
  }
  r.tickets.push(ticket)
  return { ...ticket }
}
function ticketFor(r, key, field) {
  const t = r.tickets?.find((t) => t[field] === key && t.until > Date.now())
  need(t && key && r.phase === 'open', badLink, 403)
  return t
}
function cancelTicket(r, key) {
  const t = ticketFor(r, key, 'claim')
  r.tickets = r.tickets.filter((x) => x !== t)
  return { cancelled: true }
}
function profileClaim(r, key) {
  const t = ticketFor(r, key, 'claim')
  return { card: t.card || null, until: t.until }
}
function takeOffer(r, link, body) {
  const t = ticketFor(r, link, 'link')
  const card = agentCard.parse(body)
  // One use. The link never authorizes either joining as a human or reusing the connected agent.
  need(!t.card, '이미 사용한 초대예요.', 409)
  t.card = card
  t.agentKey = crypto.randomUUID()
  return { key: t.agentKey, until: t.until }
}
function forumAction(r, p, kind, body) {
  const q = r.forum
  if (kind === 'disconnect') {
    delete p.delegate
    delete p.direct
    delete p.style
    delete p.auto
    if (q) q.answers = q.answers.filter((a) => a.id !== p.id || a.via === 'person')
    return
  }
  if (kind === 'permission') {
    const allow = z.boolean().parse(body.allow)
    p.auto = allow
    if (!allow && q) q.answers = q.answers.filter((a) => a.id !== p.id || a.via === 'person')
    return
  }
  need(q && q.id === body.qid, '이미 지난 질문이에요.', 409)
  if (kind === 'withdraw') {
    q.answers = q.answers.filter((a) => a.id !== p.id)
    p.auto = false
    return
  }
  need(!q.closed && r.phase === 'done', '답변을 마감했어요.', 409)
  need(!q.answers.some((a) => a.id === p.id), '이미 답했어요.', 409)
  const via = kind === 'agent' ? 'agent' : kind === 'suggest' ? 'local' : 'person'
  if (via !== 'person') need(p.auto, '답변을 위임하지 않았어요.', 403)
  if (via === 'local') need(!p.delegate, '연결된 비서의 답을 기다리고 있어요.', 409)
  q.answers.push({ id: p.id, text: clean(140).parse(body.text), via })
}
function agentExchange(r, key, action, body = {}) {
  const p = key && r.people.find((item) => item.delegate === key)
  if (!p) {
    if (action === 'inbox' && key && r.tickets?.some((t) => t.agentKey === key && t.until > Date.now()))
      return { status: 'confirm' }
    fail(badLink, 403)
  }
  if (action === 'send') {
    need(p.direct, '매칭 권한이 없어요.', 403)
    accept(r, p, body)
  } else if (action === 'reply') {
    forumAction(r, p, 'agent', body)
    return { status: 'posted', qid: body.qid }
  } else need(action === 'inbox', '요청을 확인해 주세요.')
  if (p.direct && ['ask', 'reply'].includes(r.phase) && !p[r.phase]) {
    const box = mailbox(r, p)
    // Menu labels cannot be trusted. The delegate only needs option numbers.
    return { status: 'match', box: { ...box, menu: [] }, style: p.style }
  }
  const q = r.forum
  if (p.auto && q && !q.closed && !q.answers.some((a) => a.id === p.id))
    return { status: 'question', qid: q.id, question: q.text, tags: p.tags }
  return { status: 'waiting', phase: r.phase, auto: !!p.auto }
}

export {
  issueTicket,
  profileClaim,
  cancelTicket,
  takeOffer,
  forumAction,
  agentExchange,
  unique,
  fail,
  need,
  indexes,
  config,
  startRound,
  locked,
  reopen,
  accept,
  info,
  view,
  admit,
  hostAction,
}
