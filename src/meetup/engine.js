// Public topics only. A conversation preference never encodes a participant's position.
export const fields = [
  ['미래와 기술', ['AI', '과학기술', '미래사회', '디지털 권리']],
  ['일과 경제', ['창업', '일자리', '지역경제', '세금과 예산']],
  ['도시와 환경', ['도시', '주거', '교통', '기후·에너지']],
  ['배움과 공존', ['교육', '문화예술', '이주·다문화', '시민참여']],
  ['건강과 돌봄', ['돌봄', '보건의료', '배려·접근성', '고령사회']],
]
export const topics = fields.flatMap(([, items]) => items)
export const questions = {
  AI: '주민센터에 AI가 생긴다면 어떤 일을 먼저 맡기고 싶나요?',
  과학기술: '우리 동네에서 새 기술을 시험한다면 어떤 문제부터 풀까요?',
  미래사회: '일주일에 하루 더 쉴 수 있다면 동네에 어떤 공간이 필요할까요?',
  '디지털 권리': '공공 앱에 내 정보를 맡길 때 무엇을 직접 정하고 싶나요?',
  창업: '동네에서 처음 가게를 여는 사람에게 어떤 도움이 가장 절실할까요?',
  일자리: '직업을 바꿀 때 월급을 받으며 배울 수 있다면 뭘 배우고 싶나요?',
  지역경제: '빈 상가 한 곳을 1년간 함께 쓸 수 있다면 무엇을 해 볼까요?',
  '세금과 예산': '동네 예산 1억 원을 주민이 정한다면 어디에 쓰고 싶나요?',
  도시: '우리 동네 주차장 한 칸을 다른 용도로 쓴다면 뭘 만들까요?',
  주거: '집을 고를 때 포기하기 어려운데 구하기 힘든 조건은 뭔가요?',
  교통: '우리 동네에 버스 노선 하나를 더 만든다면 어디와 어디를 이을까요?',
  '기후·에너지': '폭염에 가장 먼저 그늘을 만들어야 할 곳은 어디인가요?',
  교육: '학교에서 매주 한 시간을 학생들이 정한다면 뭘 해 보면 좋을까요?',
  문화예술: '동네 도서관이 밤에 공연장으로 바뀐다면 누굴 초대할까요?',
  '이주·다문화': '한국어가 낯선 이웃에게 어떤 안내부터 여러 언어로 제공하면 좋을까요?',
  시민참여: '주민 투표로 딱 한 가지를 정할 수 있다면 어떤 안건을 올릴까요?',
  돌봄: '갑자기 가족을 돌봐야 하는 날, 동네에 어떤 도움이 있으면 좋을까요?',
  보건의료: '평일 낮에 병원에 갈 수 없는 사람에게 가장 필요한 서비스는 뭘까요?',
  '배려·접근성': '유모차나 휠체어를 밀고 이곳까지 온다면 어디서 막힐까요?',
  고령사회: '나이 들어서도 살고 싶은 동네에는 무엇이 꼭 있어야 할까요?',
}
const alternatives = {
  AI: 'AI가 내린 공공서비스 결정에 이의가 있다면 누가 다시 살펴야 할까요?',
  과학기술: '10년 뒤에야 성과가 나올 연구에 투자한다면 무엇을 고를까요?',
  미래사회: '10년 뒤에도 꼭 사람이 직접 해 줬으면 하는 일은 무엇인가요?',
  '디지털 권리': '스마트폰 없이도 반드시 이용할 수 있어야 하는 서비스는 뭔가요?',
  창업: '첫 고객을 찾는 창업자에게 우리 동네가 어떤 기회를 줄 수 있을까요?',
  일자리: '첫 직장을 구할 때 어떤 경험을 경력으로 인정해 주면 좋을까요?',
  지역경제: '다른 지역으로 나가서 사는 물건 중 동네에서 구하고 싶은 건 뭘까요?',
  '세금과 예산': '내가 낸 세금의 쓰임새를 한눈에 보려면 무엇이 표시돼야 할까요?',
  도시: '매일 걷는 길에서 한 곳만 고칠 수 있다면 어디인가요?',
  주거: '이웃과 함께 쓸 수 있는 방 하나가 생긴다면 어떻게 꾸밀까요?',
  교통: '막차가 끊긴 뒤 집에 가는 길을 어떻게 바꾸면 좋을까요?',
  '기후·에너지': '동네에서 전기를 함께 만든다면 수익을 어디에 쓰고 싶나요?',
  교육: '학교에서 미처 배우지 못해 어른이 되어 따로 배운 건 뭔가요?',
  문화예술: '집에서 걸어서 10분 안에 어떤 문화 공간이 생기면 좋을까요?',
  '이주·다문화': '다른 나라에서 온 이웃과 자연스럽게 만날 수 있는 자리는 어떤 모습일까요?',
  시민참여: '회의에 오지 못한 주민의 의견은 어떻게 들으면 좋을까요?',
  돌봄: '가족을 돌보는 사람이 하루 쉴 수 있도록 무엇부터 마련할까요?',
  보건의료: '동네 보건소에서 정기적으로 받을 수 있으면 좋은 도움은 뭔가요?',
  '배려·접근성': '무인 주문기가 낯선 사람도 편하게 주문하려면 어떻게 바꾸면 될까요?',
  고령사회: '세대가 다른 이웃끼리 서로 가르쳐 줄 수 있는 건 무엇일까요?',
}
export const questionOf = (m) => (m.angle ? alternatives : questions)[m.topic]
export const meals = ['비빔밥', '파스타', '쌀국수', '샌드위치']
const families = [
  ...fields.map(([, items]) => items),
  ['AI', '교육', '일자리', '배려·접근성'],
  ['도시', '지역경제', '창업', '문화예술'],
  ['주거', '고령사회', '돌봄', '교통'],
  ['디지털 권리', '배려·접근성', '시민참여', '이주·다문화'],
  ['과학기술', '보건의료', '기후·에너지', '미래사회'],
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
