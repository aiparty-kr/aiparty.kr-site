import { meals, decide, mailbox, arrange, personal } from './engine.js'
const names =
  '하루 이든 로이 여름 유리 진서 태오 지원 지안 미르 봄 윤서 한결 아라 우주 현서 가온 재이 수현 시우 윤재 도하 소율 서진 새벽 하늘 지호 준서 해솔 민지'.split(
    ' ',
  )
// Fictional interest cards. Table membership is computed by the same engine as live rooms.
export const demoCount = 20
const interests = [
  ['AI', '교육', '디지털 권리'],
  ['창업', '일자리', '과학기술'],
  ['도시', '교통', '주거'],
  ['돌봄', '고령사회', '보건의료'],
  ['이주·다문화', '배려·접근성', '시민참여'],
  ['교육', '문화예술', '미래사회'],
  ['창업', '지역경제', '세금과 예산'],
  ['AI', '미래사회', '과학기술'],
  ['도시', '기후·에너지', '주거'],
  ['돌봄', '일자리', '고령사회'],
  ['교육', '이주·다문화', '문화예술'],
  ['AI', '교육', '미래사회'],
  ['창업', '과학기술', '지역경제'],
  ['돌봄', '보건의료', '배려·접근성'],
  ['도시', '교통', '기후·에너지'],
  ['이주·다문화', '배려·접근성', '디지털 권리'],
  ['창업', '세금과 예산', '지역경제'],
  ['교육', '문화예술', '시민참여'],
  ['돌봄', '보건의료', '고령사회'],
  ['도시', '교통', '시민참여'],
  ['주거', '도시', '배려·접근성'],
  ['기후·에너지', '지역경제', '교통'],
  ['과학기술', 'AI', '보건의료'],
  ['디지털 권리', '미래사회', '시민참여'],
  ['배려·접근성', '이주·다문화', '교육'],
  ['시민참여', '세금과 예산', '창업'],
  ['일자리', '창업', '미래사회'],
  ['문화예술', '교육', '지역경제'],
  ['고령사회', '돌봄', '미래사회'],
  ['보건의료', '돌봄', '일자리'],
]
export function setup(n = 30, withMeal = true) {
  const people = names.slice(0, n).map((name, i) => ({
    id: String(i + 1),
    name,
    pace: [4, 15].includes(i) ? 'small' : ['small', 'any', 'large', 'any', 'large', 'small', 'any'][i % 7],
    tags: [...interests[i]],
    skip: !withMeal || i === 17,
    exclude: withMeal && i % 9 === 1 ? [3] : [],
    ready: false,
  }))
  return {
    demo: true,
    round: 'night01',
    code: 'DEMO',
    title: '우리가 살고 싶은 도시',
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
