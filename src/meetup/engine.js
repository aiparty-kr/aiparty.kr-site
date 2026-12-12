// Shared wire vocabulary. Raw profiles, free-form instructions and food reasons never travel between agents.
export const questions = {
  AI: '내일부터 한 가지 일을 AI에게 완전히 맡길 수 있다면요?',
  창업: '요즘 겪은 불편 중 돈을 내고서라도 없애고 싶은 건 뭔가요?',
  디자인: '설명 없이도 바로 쓸 수 있어서 놀란 물건이 있나요?',
  음악: '오늘 이 자리에 배경음악을 한 곡만 고른다면요?',
  영화: '딱 하루만 살아 보고 싶은 영화 속 장면이 있나요?',
  여행: '한 달간 머물고 싶은 동네와 그곳에서 보낼 첫날은요?',
  음식: '다른 사람에게 꼭 소개하고 싶은 한 끼는 어떤 건가요?',
  운동: '포기했다가도 다시 시작하게 되는 운동이 있나요?',
  책: '생각을 바꿔 놓은 문장 하나를 나눠 볼까요?',
  교육: '내일 한 시간짜리 수업을 연다면 무엇을 가르칠 건가요?',
  도시: '우리 동네에서 딱 한 가지를 바꿀 수 있다면요?',
  환경: '생활을 더 편하게 하면서 낭비도 줄인 경험이 있나요?',
  게임: '게임 속 규칙 하나를 현실로 가져온다면요?',
  과학: '직접 눈으로 확인해 보고 싶은 과학 현상은요?',
  사진: '다시 가서 사진 한 장을 남기고 싶은 순간은요?',
  커리어: '지금 하는 일과 정반대의 일을 해 본다면요?',
}
const alternatives = {
  AI: 'AI에게 맡겼다가 다시 직접 하게 된 일이 있나요?',
  창업: '일주일 안에 함께 첫 고객을 찾는다면 뭘 만들어 볼까요?',
  디자인: '여러분 휴대폰에서 가장 손에 익은 화면은 무엇인가요?',
  음악: '첫 소절만 들어도 어느 날로 돌아가는 노래가 있나요?',
  영화: '결말을 다시 써 보고 싶은 작품을 골라 볼까요?',
  여행: '계획이 어긋나서 오히려 좋았던 여행이 있나요?',
  음식: '메뉴 네 개로 작은 식당을 연다면 뭘 넣을까요?',
  운동: '함께하면 유난히 더 재밌는 운동은 무엇인가요?',
  책: '가장 최근에 누군가에게 선물하고 싶었던 책이 있나요?',
  교육: '학교에서 배웠으면 좋았을 생활 기술이 있나요?',
  도시: '친구에게 걸어서 소개하고 싶은 길은 어디예요?',
  환경: '여기서 한 달 동안 함께 해 볼 작은 실험은 뭘까요?',
  게임: '누구든 5분이면 배울 수 있는 게임을 만든다면요?',
  과학: '최근 알게 된 사실 중 친구에게 먼저 알려 주고 싶었던 건요?',
  사진: '요즘 사진첩에 가장 자주 등장하는 건 뭔가요?',
  커리어: '지금의 나를 만든 뜻밖의 제안이 있었나요?',
}
export const questionOf = (m) => (m.angle ? alternatives : questions)[m.topic]
export const topics = Object.keys(questions)
export const meals = ['비빔밥', '파스타', '쌀국수', '샌드위치']
const families = [
  ['AI', '창업', '커리어', '과학'],
  ['디자인', '음악', '영화', '게임', '사진'],
  ['여행', '음식', '운동', '도시', '환경'],
  ['과학', '교육', '책', '도시'],
]
function related(a, b) {
  return families.some((g) => g.includes(a) && g.includes(b))
}
export function hash(s) {
  let n = 2166136261
  for (const c of String(s)) n = Math.imul(n ^ c.charCodeAt(0), 16777619)
  return n >>> 0
}
export const common = (a, b) => a.filter((t) => b.includes(t))
// Each client makes its own offer, then reads every incoming offer and decides whether to echo or counter.
export function decide(box, pref = {}, advice = {}) {
  const { me, others, phase, round, available } = box
  const open = pref.style === 'new'
  const rank = others
    .map((p) => {
      const same = common(me.tags, p.tags)
      const incoming = p.offer?.topic
      const echo = incoming && me.tags.includes(incoming)
      const preferred = me.tags.includes(advice.focus) ? advice.focus : me.tags[0]
      const bridge = me.tags.find((t) => p.tags.some((k) => related(k, t)))
      const focus = same.includes(preferred) ? preferred : same[0] || bridge || preferred
      const topic = echo && (open || incoming === preferred || !same.includes(preferred)) ? incoming : focus
      const score =
        (open
          ? (same.length === 1 ? 7 : same.length ? 3 : 1) + p.tags.filter((t) => !me.tags.includes(t)).length
          : same.length * 5) +
        Number(same.includes(preferred)) * 2 +
        Number(Boolean(bridge)) +
        (echo ? 2 : 0) +
        (p.offer?.invite ? 1 : 0) +
        (advice.picks?.includes(p.id) ? 25 : 0) +
        hash(round + me.id + '-' + p.id) / 4294967296
      const angle =
        echo && topic === incoming && (p.offer.invite || open)
          ? p.offer.angle
          : hash(round + p.id + me.id + topic) % 2
      return { to: p.id, topic, angle, score }
    })
    .sort((a, b) => b.score - a.score)
  const out = {
    messages: rank.map(({ to, topic, angle }, i) => ({
      to,
      topic,
      angle,
      invite: i < Math.min(3, Math.ceil(rank.length / 2)),
    })),
  }
  if (phase === 'reply') {
    const likes = available.filter((m) => pref.likes?.includes(m))
    // If favorites have been vetoed, all remaining choices count equally.
    out.votes = likes.length ? likes : []
  }
  return out
}

export function mailbox(room, p) {
  const { phase, round, people, menu } = room
  const others = people
    .filter((u) => u.id !== p.id)
    .map((u) => ({
      id: u.id,
      tags: u.tags,
      ...(phase === 'reply' ? { offer: u.ask.messages.find((x) => x.to === p.id) } : {}),
    }))
  return {
    phase,
    round,
    me: { id: p.id, tags: p.tags, pace: p.pace },
    others,
    available: phase === 'reply' && !p.skip ? permitted(room) : [],
    menu,
  }
}
function permitted({ people, menu }) {
  return menu.map((_, i) => i).filter((i) => people.every((p) => p.skip || !p.exclude.includes(i)))
}
function dinner(room) {
  if (!room.menu.length) return null
  const eaters = room.people.filter((p) => !p.skip)
  const candidates = permitted(room)
  if (!eaters.length) return { count: 0 }
  if (!candidates.length) return { count: eaters.length, hold: true }
  const ranked = candidates
    .map((id) => ({ id, yes: eaters.filter((p) => p.reply.votes.includes(id)).length }))
    .sort((a, b) => b.yes - a.yes || a.id - b.id)
  return { count: eaters.length, id: ranked[0].id, yes: ranked[0].yes, tie: ranked[0].yes === ranked[1]?.yes }
}
// Flexible tables. A delegate can prefer 2–3, an open group, or 6–8.
// The search compares different table counts and admits single-person moves as well as swaps.
export function comfort(v, n) {
  const [low, high] = v === 'small' ? [2, 3] : v === 'large' ? [6, 8] : [3, 6]
  return Math.max(0, low - n, n - high)
}
export function arrange(room) {
  const { people: ps, round } = room
  let seed = hash(round) || 1
  const rand = () => (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296

  const m = ps.map((p) =>
    ps.map((o) => {
      if (p === o) return 0
      const sent = p.ask.messages.find((x) => x.to === o.id)
      const ans = o.reply.messages.find((x) => x.to === p.id)
      return (
        3 * common(p.tags, o.tags).length +
        2 * Number(sent.invite) +
        4 * Number(ans.invite) +
        3 * Number(sent.topic === ans.topic)
      )
    }),
  )
  const affinity = m.map((row, i) =>
    row.map(
      (v, j) =>
        v +
        m[j][i] +
        (ps[i].reply.messages.some((x) => x.to === ps[j].id && x.invite) &&
        ps[j].reply.messages.some((x) => x.to === ps[i].id && x.invite)
          ? 6
          : 0),
    ),
  )
  function score(g) {
    let sum = 0,
      min = Infinity
    for (const i of g) {
      let s = 0,
        strongest = 0
      for (const j of g) {
        s += affinity[i][j]
        strongest = Math.max(strongest, affinity[i][j])
      }
      const connection = (s / (g.length - 1)) * 0.58 + strongest * 0.42
      min = Math.min(min, connection)
      const distance = comfort(ps[i].pace, g.length)
      sum += connection - 7 * distance - 1.5 * distance * distance
    }
    // Disfavor pairs unless both want a small group. Reward having more than one interesting peer.
    return (
      sum +
      0.16 * min * g.length +
      (g.length === 2
        ? g.every((i) => ps[i].pace === 'small')
          ? -6
          : -22
        : Math.min(g.length - 3, 2) * 1.8 * g.length)
    )
  }
  const target = ps.reduce((s, p) => s + 1 / (p.pace === 'small' ? 2.8 : p.pace === 'large' ? 7 : 4.8), 0)
  let best,
    high = -Infinity
  const low = Math.ceil(ps.length / 8),
    highCount = Math.floor(ps.length / 2)
  for (let start = 0; start < 40; start++) {
    const ids = ps.map((_, i) => i)
    for (let i = ids.length - 1; i > 0; i--) {
      const j = Math.floor(rand() * (i + 1))
      ;[ids[i], ids[j]] = [ids[j], ids[i]]
    }
    const k =
      start <= highCount - low
        ? low + start
        : Math.max(low, Math.min(highCount, Math.round(target + rand() * 4 - 2)))
    const groups = Array.from({ length: k }, () => ids.splice(0, 2))
    while (ids.length) {
      const candidates = groups.filter((a) => a.length < 8)
      candidates[Math.floor(rand() * candidates.length)].push(ids.pop())
    }
    for (let step = 0; step < 80; step++) {
      const values = groups.map(score)
      let gain = 1e-7,
        move
      for (let i = 0; i < k; i++)
        for (let j = i + 1; j < k; j++) {
          const a = groups[i],
            b = groups[j],
            base = values[i] + values[j]
          for (let x = 0; x < a.length; x++)
            for (let y = 0; y < b.length; y++) {
              const ax = a[x],
                by = b[y]
              a[x] = by
              b[y] = ax
              const d = score(a) + score(b) - base
              a[x] = ax
              b[y] = by
              if (d > gain) {
                gain = d
                move = () => {
                  a[x] = by
                  b[y] = ax
                }
              }
            }
          for (const [from, to] of [
            [a, b],
            [b, a],
          ]) {
            if (from.length <= 2 || to.length >= 8) continue
            for (let x = 0; x < from.length; x++) {
              const v = from.splice(x, 1)[0]
              to.push(v)
              const d = score(from) + score(to) - base
              to.pop()
              from.splice(x, 0, v)
              if (d > gain) {
                gain = d
                move = () => to.push(from.splice(x, 1)[0])
              }
            }
          }
        }
      if (!move) break
      move()
    }
    const total = groups.reduce((s, g) => s + score(g), 0)
    if (total > high) {
      best = groups
      high = total
    }
  }
  const used = new Set()
  const tables = best.map((g, i) => {
    const members = g.map((j) => ps[j])
    const themes = topics
      .map((topic) => {
        const n = members.filter((p) => p.tags.includes(topic)).length
        const endorsements = members
          .flatMap((p) => p.reply.messages)
          .filter((msg) => msg.topic === topic && members.some((o) => o.id === msg.to)).length
        return { topic, n, weight: 10 * n + endorsements }
      })
      .sort((a, b) => b.weight - a.weight)
    const { topic, n } = themes[0]
    const suggestions = members
      .flatMap((p) => p.reply.messages)
      .filter((m) => m.topic === topic && members.some((o) => o.id === m.to))
    const angle = Number(suggestions.filter((m) => m.angle).length * 2 > suggestions.length)
    const chosen = questionOf({ topic, angle })
    const question =
      n < 2
        ? '요즘 시간 가는 줄 모르고 빠져 있는 것을 한 가지씩 소개해 볼까요?'
        : used.has(chosen)
          ? questionOf({ topic, angle: 1 - angle })
          : chosen
    used.add(question)
    return { no: i + 1, topic: n < 2 ? '첫 만남' : topic, n, question, ids: members.map((p) => p.id) }
  })
  return { tables, food: dinner(room), exchanges: ps.length * (ps.length - 1) }
}
export function personal(room, p) {
  const table = room.result.tables.find((t) => t.ids.includes(p.id))
  return table.ids
    .filter((id) => id !== p.id)
    .map((id) => {
      const o = room.people.find((q) => q.id === id)
      const msg = (u, field, to) => u[field].messages.find((a) => a.to === to)
      return {
        id,
        shared: common(p.tags, o.tags),
        mine: msg(p, 'ask', id),
        answer: msg(o, 'reply', p.id),
        theirs: msg(o, 'ask', p.id),
        response: msg(p, 'reply', id),
      }
    })
}
