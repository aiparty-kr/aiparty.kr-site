// Supabase Broadcast relays packets. Each browser listens on its own topic.
// Never send account credentials, names or preferences in a discovery packet.
import { RealtimeClient } from '@supabase/realtime-js'
import { SUPABASE_URL, SUPABASE_ANON_KEY } from '../lib/supabase'

const base = SUPABASE_URL + '/realtime/v1'
const realtime = new RealtimeClient(base, { params: { apikey: SUPABASE_ANON_KEY } })
const enc = new TextEncoder()
const dec = new TextDecoder()
const ec = { name: 'ECDH', namedCurve: 'P-256' }
const asText = (buf) =>
  btoa(String.fromCharCode(...new Uint8Array(buf)))
    .replaceAll('/', '_')
    .replaceAll('+', '-')
    .replaceAll('=', '')
const asBytes = (str) =>
  Uint8Array.from(atob(str.replaceAll('_', '/').replaceAll('-', '+')), (c) => c.charCodeAt(0))
const hash = async (s) => asText(await crypto.subtle.digest('SHA-256', enc.encode(s)))
export const fingerprint = async (pub) => (await hash(pub)).slice(0, 22)
const roomTopic = async (code) => 'meetup.1.host.' + (await hash('aiparty-' + code))
const guestTopic = async (pub) => 'meetup.1.guest.' + (await hash(pub))
const valid = (s) => typeof s === 'string' && /^[a-zA-Z0-9_-]{87}$/.test(s)
const trouble = '방 연결을 확인해 주세요. 진행자가 화면을 켜 두어야 해요.'
export async function keys() {
  const pair = await crypto.subtle.generateKey(ec, true, ['deriveKey'])
  return {
    pub: asText(await crypto.subtle.exportKey('raw', pair.publicKey)),
    priv: await crypto.subtle.exportKey('jwk', pair.privateKey),
  }
}
async function shared(local, remote) {
  const priv = await crypto.subtle.importKey('jwk', local.priv, ec, false, ['deriveKey'])
  const pub = await crypto.subtle.importKey('raw', asBytes(remote), ec, false, [])
  return crypto.subtle.deriveKey(
    { name: 'ECDH', public: pub },
    priv,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt'],
  )
}
async function seal(k, tag, data) {
  const iv = crypto.getRandomValues(new Uint8Array(12))
  const ciphertext = await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv, additionalData: enc.encode(tag) },
    k,
    enc.encode(JSON.stringify(data)),
  )
  return { iv: asText(iv), box: asText(ciphertext) }
}
async function open(k, tag, payload) {
  if (typeof payload.box !== 'string' || payload.box.length > 60000 || payload.iv?.length !== 16)
    throw Error()
  const bytes = await crypto.subtle.decrypt(
    { name: 'AES-GCM', iv: asBytes(payload.iv), additionalData: enc.encode(tag) },
    k,
    asBytes(payload.box),
  )
  return JSON.parse(dec.decode(bytes))
}
async function post(topic, payload) {
  const r = await fetch(base + '/api/broadcast', {
    method: 'POST',
    signal: AbortSignal.timeout(5500),
    headers: {
      'Content-Type': 'application/json',
      apikey: SUPABASE_ANON_KEY,
      Authorization: 'Bearer ' + SUPABASE_ANON_KEY,
    },
    body: JSON.stringify({ messages: [{ topic, event: 'packet', payload, private: false }] }),
  })
  if (!r.ok) throw Error(trouble)
}
async function listen(topic, receive) {
  const ch = realtime.channel(topic)
  ch.on('broadcast', { event: 'packet' }, ({ payload }) => {
    receive(payload).catch(() => {})
  })
  await new Promise((resolve, reject) => {
    ch.subscribe((status) => {
      if (status === 'SUBSCRIBED') resolve()
      if (['CHANNEL_ERROR', 'TIMED_OUT', 'CLOSED'].includes(status)) reject(Error(trouble))
    }, 7500)
  }).catch((e) => {
    realtime.removeChannel(ch)
    throw e
  })
  return () => realtime.removeChannel(ch)
}
export async function hostRelay(room, handle) {
  const { code, pair } = room
  const topic = await roomTopic(code)
  const cache = new Map()
  let budget = 0,
    second = 0
  return listen(topic, async (p) => {
    if (!valid(p?.pub) || !/^[-a-f0-9]{36}$/.test(p?.id)) return
    const now = Math.floor(Date.now() / 1000)
    if (now !== second) {
      budget = 0
      second = now
    }
    if (++budget > 85) return
    let key = cache.get(p.pub)
    if (!key) {
      key = await shared(pair, p.pub)
      if (cache.size >= 96) cache.delete(cache.keys().next().value)
      cache.set(p.pub, key)
    }
    const tag = code + ':' + p.id
    const request = p.box ? await open(key, 'req:' + tag, p) : { route: 'info' }
    const data = handle(request, p.pub, p.id)
    const reply = await seal(key, 'res:' + tag, data)
    await post(await guestTopic(p.pub), { pub: pair.pub, id: p.id, ...reply })
  })
}
export async function wake(code) {
  return post((await roomTopic(code)) + '.wake', { refresh: 1 })
}
export async function guestRelay(code, pin) {
  const pair = await keys()
  const topic = await roomTopic(code)
  const pending = new Map()
  let server, key
  const close = await listen(await guestTopic(pair.pub), async (p) => {
    const task = pending.get(p?.id)
    if (!task || !valid(p.pub) || (server && p.pub !== server)) return
    if (pin && (await fingerprint(p.pub)) !== pin) return
    const k = key || (await shared(pair, p.pub))
    const data = await open(k, 'res:' + code + ':' + p.id, p)
    if (!pending.has(p.id)) return
    key = k
    server = p.pub
    task.resolve(data)
  })
  async function request(data) {
    const id = crypto.randomUUID()
    const body = data ? await seal(key, 'req:' + code + ':' + id, data) : {}
    return new Promise((resolve, reject) => {
      const ttl = setTimeout(
        () => reject(Error(data ? trouble : '밋업을 찾지 못했어요. 초대 링크나 코드를 확인해 주세요.')),
        8000,
      )
      pending.set(id, { resolve })
      post(topic, { pub: pair.pub, id, ...body }).catch(reject)
      pending.get(id).ttl = ttl
    }).finally(() => {
      clearTimeout(pending.get(id).ttl)
      pending.delete(id)
    })
  }
  try {
    const info = await request(null)
    let off = () => {}
    if (typeof window !== 'undefined') {
      let last = 0
      off = await listen(topic + '.wake', async () => {
        if (Date.now() - last < 1800) return
        last = Date.now()
        setTimeout(() => window.dispatchEvent(new Event('meetup-poll')), Math.random() * 900)
      }).catch(() => () => {})
    }
    return {
      close: () => {
        off()
        close()
      },
      request,
      info,
      pin: await fingerprint(server),
    }
  } catch (e) {
    close()
    throw e
  }
}
