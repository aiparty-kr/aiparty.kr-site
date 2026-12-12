import { topics, meals, decide, mailbox, arrange, personal } from './engine.js'
const names =
  '하루 이든 로이 여름 유리 진서 태오 지원 지안 미르 봄 윤서 한결 아라 우주 현서 가온 재이 수현 시우 윤재 도하 소율 서진 새벽 하늘 지호 준서 해솔 민지'.split(
    ' ',
  )
export function setup(n = 30, withMeal = true) {
  const people = names.slice(0, n).map((name, i) => ({
    id: String(i + 1),
    name,
    pace: ['small', 'any', 'large', 'any', 'large', 'small', 'any'][i % 7],
    tags: [
      topics[[0, 1, 5, 2, 4, 9][i % 6]],
      topics[10 + ((i * 5 + Math.floor(i / 6)) % 6)],
      topics[6 + (i % 3)],
    ],
    skip: !withMeal || i === 17,
    exclude: withMeal && i % 9 === 1 ? [3] : [],
    ready: false,
  }))
  return {
    demo: true,
    round: 'night01',
    code: 'DEMO',
    title: '빌드 나이트',
    host: true,
    count: n,
    phase: 'ask',
    people,
    menu: withMeal ? meals : [],
    me: people[0],
  }
}
export function next(r) {
  const phase = r.phase
  for (const [i, p] of r.people.entries()) {
    p[phase] = decide(mailbox(r, p), {
      style: p.style || (i % 4 ? 'similar' : 'new'),
      likes: p.likes || (i % 3 ? [i % 3, 1] : [0]),
    })
  }
  if (phase === 'ask') {
    r.phase = 'reply'
    return
  }
  r.phase = 'done'
  r.result = arrange(r)
  // Illustrate cross-service conversations without sending any provider data into matching.
  for (const table of r.result.tables) {
    table.ids.forEach((id, i) => {
      r.people.find((p) => p.id === id).exampleService = table.no + i
    })
  }
  r.links = personal(r, r.me)
}
