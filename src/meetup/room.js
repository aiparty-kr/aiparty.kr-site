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
    round: r.round,
    host,
    people: r.people.map((u) => ({
      id: u.id,
      name: u.name,
      ready: playing ? Boolean(u[r.phase]) : true,
      external: !!u.agent,
    })),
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
    }
    if (playing && !p[r.phase] && !p.agent) out.box = mailbox(r, p)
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
  Object.assign(p, data)
  delete p.agent

  if (!existing) r.people.push(p)
  return p
}

function hostAction(r, action, body, schedule) {
  switch (action) {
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
export {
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
