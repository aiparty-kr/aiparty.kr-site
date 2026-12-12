import QRCode from 'qrcode'
import { z } from 'zod'
import {
  config,
  need,
  fail,
  view,
  info,
  accept,
  admit,
  hostAction,
  issueTicket,
  profileClaim,
  cancelTicket,
  takeOffer,
  forumAction,
  agentExchange,
  startRound,
  reopen,
} from './room.js'
import { hostRelay, guestRelay, keys, fingerprint, wake } from './relay.js'
import { topics } from './engine.js'

const store = sessionStorage
const hostKey = (c) => 'meetup-host:' + c
const pinKey = (c) => 'meetup-pin:' + c
const ttl = 6 * 3600 * 1000
const gone = '방이 종료됐거나 만료됐어요.'
const hosts = new Map()
const guests = new Map()
const secret = () => crypto.randomUUID()
const clientUrl = '/community/client.js'
const community = () => import(/* @vite-ignore */ clientUrl)
async function user() {
  const { supabase } = await community()
  const { data, error } = await supabase.auth.getUser()
  return !error && data?.user?.email_confirmed_at ? data.user : null
}
async function alias() {
  const account = await user()
  if (!account) throw Error('로그인 상태를 확인해 주세요.')
  const { supabase } = await community()
  const { data, error } = await supabase
    .from('community_profiles')
    .select('display_name')
    .eq('user_id', account.id)
    .maybeSingle()
  if (error || !data?.display_name) throw Error('저장된 표시 이름이 없어요. 오늘 쓸 별명을 직접 적어 주세요.')
  return [...data.display_name].slice(0, 12).join('')
}
const authLink = () => '/auth/?next=' + encodeURIComponent(location.pathname + location.search)

// The host is another browser. Treat every response as untrusted before rendering it.
const id = z.string().regex(/^[a-f0-9]{10}$/)
const safe = (n) =>
  z
    .string()
    .max(n)
    .regex(/^[^<>\p{Cc}\p{Cf}]+$/u)
const topic = z.enum(topics)
const tags = z.array(topic).max(4)
const menu = z.array(safe(30)).max(6)
const index = z.number().int().min(0).max(5)
const count = z.number().int().min(0).max(30)
const pace = z.enum(['small', 'any', 'large'])
const msg = z.object({ to: id, topic, angle: z.union([z.literal(0), z.literal(1)]), invite: z.boolean() })
const round = z.string().max(16)
const playing = z.enum(['ask', 'reply'])
const summary = z.object({
  title: safe(32),
  code: z.string().regex(/^\d{6}$/),
  menu,
  count,
  phase: z.enum(['open', 'ask', 'reply', 'done']),
  expires: z.number(),
  paused: z.boolean(),
  startsAt: z.number().optional(),
  remaining: z.number().optional(),
})
const state = summary.extend({
  host: z.literal(false),
  forum: z
    .object({
      id: z.string().uuid(),
      text: safe(120),
      closed: z.boolean(),
      answers: z.array(z.object({ id, text: safe(140), via: z.enum(['agent', 'local', 'person']) })).max(30),
    })
    .optional(),
  round: round.optional(),
  people: z.array(z.object({ id, name: safe(12), ready: z.boolean(), external: z.boolean() })).max(30),
  me: z.object({
    id,
    name: safe(12),
    tags,
    pace,
    skip: z.boolean(),
    exclude: z.array(index),
    external: z.literal(false),
    linked: z.boolean(),
    auto: z.boolean(),
    direct: z.boolean(),
  }),
  box: z
    .object({
      round,
      phase: playing,
      menu,
      available: z.array(index),
      me: z.object({ id, tags, pace }),
      others: z.array(z.object({ id, tags, offer: msg.optional() })).max(29),
    })
    .optional(),
  result: z
    .object({
      exchanges: z.number().int(),
      food: z
        .object({
          count,
          id: index.optional(),
          hold: z.boolean().optional(),
          yes: count.optional(),
          tie: z.boolean().optional(),
        })
        .nullable(),
      tables: z
        .array(
          z.object({ no: count, n: count, topic: safe(16), question: safe(160), ids: z.array(id).max(8) }),
        )
        .max(15),
    })
    .optional(),
  links: z
    .array(z.object({ id, shared: tags, mine: msg, answer: msg, theirs: msg, response: msg }))
    .max(7)
    .optional(),
})
function checked(data, route, code) {
  if (data.error) fail(safe(140).parse(data.error), data.status)
  if (route === 'link')
    return z.object({ link: z.string().uuid(), claim: z.string().uuid(), until: z.number() }).parse(data)
  if (route === 'cancel-link') return z.object({ cancelled: z.literal(true) }).parse(data)
  if (route === 'claim')
    return z
      .object({
        card: z
          .object({ name: safe(12), tags, pace, style: z.enum(['new', 'similar']), direct: z.boolean() })
          .nullable(),
        until: z.number(),
      })
      .parse(data)
  if (route === 'agent/profile') return z.object({ key: z.string().uuid(), until: z.number() }).parse(data)
  if (route === 'agent/inbox' || route === 'agent/reply')
    return z
      .object({
        status: z.enum(['waiting', 'confirm', 'posted', 'question']),
        auto: z.boolean().optional(),
        qid: z.string().uuid().optional(),
        question: safe(120).optional(),
        phase: z.string().optional(),
      })
      .parse(data)
  if (route === 'me/leave' && data.left === true) return { left: true }
  const out = (route === 'info' ? summary : state).parse(data)
  need(out.code === code && out.expires > Date.now() - 60000, gone, 404)
  return out
}
function schedule(r) {
  if (r.phase === 'open' && !r.paused && r.people.length >= 3) r.startsAt = Date.now() + 90000
  else delete r.startsAt
}
function current(r) {
  need(r.expires > Date.now(), gone, 404)
  if (r.phase === 'open' && r.startsAt && r.startsAt <= Date.now()) startRound(r)
}
function persist(r) {
  store.setItem(hostKey(r.code), JSON.stringify(r))
}
function participant(r, { route, token, body, fresh }) {
  if (route === 'info') return info(r)
  if (route === 'link') return issueTicket(r)
  if (route === 'cancel-link') return cancelTicket(r, token)
  if (route === 'claim') return profileClaim(r, token)
  if (route === 'agent/profile') return takeOffer(r, token, body)
  if (['agent/inbox', 'agent/reply', 'agent/send'].includes(route))
    return agentExchange(r, token, route.slice(6), body)
  need(typeof token === 'string' && token.length === 36, '다시 입장해 주세요.', 403)
  const p = r.people.find((o) => o.key === token)
  if (route === 'join') {
    need(fresh || p, '다시 입장해 주세요.', 403)
    const member = admit(r, body, p, secret().replaceAll('-', '').slice(0, 10), token)
    schedule(r)
    return view(r, member)
  }
  need(p, '참여가 종료됐어요.', 403)
  switch (route) {
    case 'me/leave':
      r.people = r.people.filter((o) => o !== p)
      reopen(r)
      schedule(r)
      return { left: true }
    case 'me/withdraw':
    case 'me/permission':
    case 'me/answer':
    case 'me/suggest':
    case 'me/disconnect':
      forumAction(r, p, route.slice(3), body)
      break
    case 'me/send':
      need(!p.direct, '외부 비서가 매칭 중이에요.', 409)
      accept(r, p, body)
      break
    case 'me/state':
      break
    default:
      fail('요청을 확인해 주세요.')
  }
  return view(r, p)
}
function publicError(e) {
  return { error: e.status ? e.message : '입력한 내용을 확인해 주세요.', status: e.status || 400 }
}
async function serve(r) {
  const close = await hostRelay(r, (req, pub) => {
    try {
      current(r)
      if (req.route === 'info') return info(r)
      if (!['me/state', 'agent/inbox', 'claim'].includes(req.route)) {
        need(Number.isSafeInteger(req.seq) && req.seq > (r.seq[pub] || 0), '이미 처리한 요청이에요.', 409)
        need(r.seq[pub] || Object.keys(r.seq).length < 256, '방을 다시 열어주세요.')
      }
      const response = participant(r, req)
      if (!['me/state', 'agent/inbox', 'claim'].includes(req.route)) {
        r.seq[pub] = req.seq
        persist(r)
      }
      return response
    } catch (e) {
      return publicError(e)
    }
  })
  hosts.set(r.code, { room: r, close })
  persist(r)
  return r
}
function expire(code) {
  const host = hosts.get(code)
  if (host) {
    host.room.expires = 0
    host.room.people = []
    delete host.room.result
    setTimeout(host.close, 35000)
    hosts.delete(code)
  }
  guests.get(code)?.close()
  guests.delete(code)
  for (const k of [
    hostKey(code),
    pinKey(code),
    'meetup-join:' + code,
    'party:draft:' + code,
    'meetup-approval:' + code,
    'meetup-agent:' + code,
    'party:' + code + ':me',
    'party:' + code + ':host',
  ])
    store.removeItem(k)
}
function prune() {
  for (const k of Object.keys(store)) {
    if (/^meetup-join:\d{6}$/.test(k) && JSON.parse(store.getItem(k)).until < Date.now()) store.removeItem(k)
    if (/^meetup-agent:\d{6}$/.test(k) && JSON.parse(store.getItem(k)).expires < Date.now())
      store.removeItem(k)
    if (!/^meetup-(host|pin):\d{6}$/.test(k)) continue
    if (JSON.parse(store.getItem(k)).expires < Date.now()) expire(k.slice(-6))
  }
}
prune()
setInterval(prune, 30000)
const invite =
  new URLSearchParams(location.search).get('join') || new URLSearchParams(location.search).get('agent')
const initialPin = new URLSearchParams(location.hash.slice(1)).get('h')
async function connect(code) {
  const saved = JSON.parse(store.getItem(pinKey(code)) || '{}')
  const pin = invite === code && initialPin ? initialPin : saved.pin
  const peer = await guestRelay(code, pin)
  try {
    const summary = checked(peer.info, 'info', code)
    store.setItem(
      pinKey(code),
      JSON.stringify({ pin: peer.pin, expires: Math.min(summary.expires, Date.now() + ttl) }),
    )
    peer.seq = 0
    guests.set(code, peer)
    return peer
  } catch (e) {
    peer.close()
    throw e
  }
}
async function api(path, body, token) {
  if (path === 'config') return { guestOnly: false, apple: false }
  if (path === 'new') {
    const conf = config.parse(body)
    let code
    do {
      code = String(100000 + (crypto.getRandomValues(new Uint32Array(1))[0] % 900000))
    } while (store.getItem(hostKey(code)))
    const r = await serve({
      ...conf,
      code,
      host: secret(),
      phase: 'open',
      expires: Date.now() + ttl,
      people: [],
      seq: {},
      pair: await keys(),
    })
    return { token: r.host, ...view(r, null, true) }
  }
  const code = path.slice(0, 6),
    route = path.slice(7)
  need(/^\d{6}$/.test(code), '초대 코드를 확인해 주세요.')
  let r = hosts.get(code)?.room
  if (!r && store.getItem(hostKey(code))) {
    const saved = JSON.parse(store.getItem(hostKey(code)))
    current(saved)
    r = await serve(saved)
  }
  if (route.startsWith('host/') || route === 'qr') {
    need(r && token === r.host, gone, 404)
    current(r)
    if (route === 'qr') {
      const url = location.origin + '/meetup/?join=' + code + '#h=' + (await fingerprint(r.pair.pub))
      return { url, qr: await QRCode.toDataURL(url, { margin: 2, width: 456, errorCorrectionLevel: 'M' }) }
    }
    if (route === 'host/end') {
      expire(code)
      return { ended: true }
    }
    if (route !== 'host/state') hostAction(r, route.slice(5), body, schedule)
    if (['host/question', 'host/finish'].includes(route)) wake(code).catch(() => {})
    persist(r)
    return view(r, null, true)
  }
  const fresh = route === 'join' && !token
  if (fresh) {
    const pending = JSON.parse(store.getItem('meetup-join:' + code) || '{}')
    token = pending.until > Date.now() ? pending.token : secret()
    store.setItem('meetup-join:' + code, JSON.stringify({ until: Date.now() + 300000, token }))
  }
  const request = { route, body, token, fresh }
  let out
  if (r) {
    current(r)
    out = participant(r, request)
    persist(r)
  } else {
    const peer = guests.get(code) || (await connect(code))
    const data =
      route === 'info' && peer.info ? peer.info : await peer.request({ ...request, seq: ++peer.seq })
    peer.info = null
    out = checked(data, route, code)
  }
  if (fresh) store.removeItem('meetup-join:' + code)
  if (out.left) {
    store.removeItem(pinKey(code))
    guests.get(code)?.close()
    guests.delete(code)
  }
  return fresh ? { ...out, token } : out
}
export const site = {
  api: async (...args) => {
    try {
      return await api(...args)
    } catch (e) {
      if (e instanceof z.ZodError) throw Error('이름과 입력 내용을 확인해 주세요.')
      throw e
    }
  },
  alias,
  authLink,
  async ticketUrl(code, ticket) {
    const owner = hosts.get(code)?.room
    const pin = owner ? await fingerprint(owner.pair.pub) : guests.get(code)?.pin
    if (!pin) throw Error('밋업을 다시 열어 주세요.')
    return location.origin + '/meetup/?agent=' + code + '#h=' + pin + '&link=' + ticket.link
  },
  user,
}
