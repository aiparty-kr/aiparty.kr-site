import { hash } from './engine.js'
export const examples = [
  '동네에 예산 1억 원이 생긴다면 어디에 쓸까요?',
  '주민센터에서 AI에게 어떤 일을 맡겨 볼까요?',
  '밤에 비어 있는 학교를 어떻게 쓰면 좋을까요?',
]
const ideas = {
  AI: [
    '민원 서류를 쉬운 말로 풀어 주는 창구를 만들어요.',
    '신청서에 빠진 항목을 접수 전에 알려 주면 좋겠어요.',
  ],
  과학기술: [
    '주민이 직접 미세먼지를 재는 실험실을 열어요.',
    '청소년이 동네 문제를 연구할 작은 실험비를 줘요.',
  ],
  미래사회: [
    '주 4일 근무를 시험할 가게를 지원해 보면 어때요?',
    '세대가 다른 사람들이 기술을 서로 가르치는 교실이요.',
  ],
  '디지털 권리': [
    '앱 없이도 쓸 수 있는 전화 예약 창구를 남겨요.',
    '내 정보가 어디에 쓰였는지 알려 주는 서비스를 만들어요.',
  ],
  창업: ['첫 가게를 내는 사람에게 한 달씩 빈 상가를 빌려줘요.', '주민이 첫 고객이 되는 주말 시장을 열어요.'],
  일자리: [
    '직업을 바꿀 때 생활비 걱정 없이 배울 기회를 만들어요.',
    '경력 단절 뒤에 시도할 수 있는 짧은 유급 일자리가 필요해요.',
  ],
  지역경제: [
    '동네 가게들이 함께 쓰는 배달 거점을 마련해요.',
    '문 닫은 가게를 공동 작업실로 바꿔 보면 어떨까요?',
  ],
  '세금과 예산': [
    '주민 제안 세 가지를 작게 시험하고 비용을 공개해요.',
    '얼마를 썼는지 동네별로 볼 수 있는 지도를 만들어요.',
  ],
  도시: [
    '한여름에도 걸을 수 있게 정류장부터 그늘을 만들어요.',
    '학교 앞 길에 차 대신 잠깐 쉴 수 있는 벤치를 놓아요.',
  ],
  주거: ['오래된 원룸의 단열 공사를 먼저 지원해요.', '혼자 사는 이웃이 함께 쓰는 부엌을 만들고 싶어요.'],
  교통: ['막차 뒤에도 집에 갈 수 있게 심야 버스를 늘려요.', '휠체어로 타기 어려운 정류장부터 고쳐요.'],
  '기후·에너지': [
    '공공 건물 지붕에 태양광을 달고 절감액을 나눠요.',
    '폭염 때 걸어서 갈 수 있는 무더위 쉼터를 늘려요.',
  ],
  교육: [
    '방과 후에 동네 선배들과 공부할 공간을 열어요.',
    '아이들이 직접 기획하는 수업에 작은 예산을 맡겨요.',
  ],
  문화예술: [
    '도서관을 금요일 밤마다 작은 공연장으로 열어요.',
    '동네 예술가가 빈 점포에서 전시할 수 있도록 지원해요.',
  ],
  '이주·다문화': [
    '전입 안내를 여러 언어로 제공하는 데 먼저 써요.',
    '학교와 병원에 갈 때 함께할 통역 지원이 필요해요.',
  ],
  시민참여: [
    '주민이 직접 안건을 내는 저녁 회의를 열어요.',
    '회의에 못 온 사람도 제안할 수 있는 우편함을 둬요.',
  ],
  돌봄: [
    '급한 날 두 시간만 아이를 맡길 수 있는 곳이요.',
    '가족을 돌보는 사람이 하루 쉴 수 있게 대체 돌봄을 마련해요.',
  ],
  보건의료: [
    '퇴근 후에도 이용할 수 있는 야간 진료부터 늘려요.',
    '거동이 불편한 분들을 위한 방문 진료를 지원해요.',
  ],
  '배려·접근성': [
    '가게 입구의 한 뼘 턱부터 낮추면 좋겠어요.',
    '청각장애인을 위해 주민 행사에 실시간 자막을 붙여요.',
  ],
  고령사회: [
    '어르신이 병원에 가는 길을 함께할 이웃을 연결해요.',
    '혼자 식사하는 분들이 같이 밥 먹을 식탁을 만들어요.',
  ],
}
const lenses = [
  '비용이 가장 적게 드는 방법부터 시험해 봐요.',
  '이용하기 어려운 이웃이 누구인지 먼저 물어봐요.',
  '한 동네에서 한 달간 해 보고 주민 의견을 들어요.',
  '먼저 현장에서 일하는 분들과 조건을 정했으면 해요.',
  '불편을 겪는 사람에게 직접 결정할 기회를 줘요.',
  '중간에 멈추거나 바꿀 수 있는 방법부터 정해요.',
  '기대한 효과가 있었는지 누구나 볼 수 있게 공개해요.',
  '처음 이용하는 사람이 어디서 막히는지 살펴봐요.',
]
const ai = [
  '민원 양식 찾기',
  '다국어 통역',
  '공공시설 예약 안내',
  '돌봄 서비스 검색',
  '예산 내역 설명',
  '교통편 비교',
  '서류 누락 확인',
  '지역 일자리 찾기',
  '쉬운 말로 번역',
  '주민 제안 분류',
  '지원 자격 안내',
  '담당 부서 연결',
  '빈 상가 찾기',
  '야간 진료 검색',
  '도시 시설 고장 접수',
  '화면 읽기 지원',
  '창업 지원금 일정 안내',
  '도서 대출 안내',
  '복지 정보 찾기',
  '막차 시간 안내',
]
const school = [
  '디지털 문해 수업',
  '창업 실습실',
  '자전거 수리 교실',
  '긴급 돌봄 교실',
  '한국어 회화 모임',
  '동네 연극 연습실',
  '주말 시장 준비 공간',
  '청소년 과학 동아리',
  '마을 정원',
  '퇴근 후 요리 모임',
  '세대 간 독서 모임',
  'AI 활용 수업',
  '취업 면접 연습',
  '응급처치 수업',
  '동네 환경 모임',
  '수어 교실',
  '소상공인 상담실',
  '주민 회의실',
  '가족 돌봄 모임',
  '저녁 운동 교실',
]
export function suggestion(person, text, index = 0, demo = false) {
  const tags = person.tags
  const seed = hash(person.id + text)
  const topic = tags[0]
  if (demo && text === examples[1])
    return (
      ai[index % 20] +
      '부터 맡겨 봐요. ' +
      ['최종 확인은 담당자가 해요.', '원하면 직접 상담도 받을 수 있게 해요.', '한 달 뒤에 오류를 모아 봐요.'][
        index % 3
      ]
    )
  if (demo && text === examples[2]) return school[index % 20] + ' 공간으로 열어 보면 어때요?'
  if (/예산|원[이을 ]|지원금|투자|기금/.test(text)) {
    const tag = demo ? [topic, tags[1], topic, tags[2] || topic][index % 4] : topic
    return ideas[tag]?.[seed % 2] || ideas[topic][0]
  }
  const focus = tags.find((t) => text.includes(t)) || topic
  return focus + ' 관점에서, ' + lenses[(seed + index) % lenses.length]
}

export function mountForum(root, { owner }) {
  let id = ''
  const stage = root.querySelector('.match-floor')
  const dock = root.querySelector('.forum-dock')
  const panel = document.createElement('section')
  panel.className = 'floor-talk'
  panel.hidden = true
  stage.append(panel)
  const button = (key, text, cls = 'text') =>
    '<button type="button" class="' + cls + '" data-act="' + key + '">' + text + '</button>'
  const get = (s) => panel.querySelector(s)
  function toggle(shown) {
    panel.hidden = !shown
    stage.classList.toggle('speaking', shown)
    stage.querySelector('.constellation').inert = shown
    stage.querySelector('.graph-tools').hidden = shown
    root.classList.toggle('forum-open', shown)
  }
  function reset(q) {
    panel.innerHTML =
      '<div class="forum-caption"><span></span>' +
      button('mapback', '지도 보기', 'small') +
      '</div><h2></h2><div class="forum-status"><span></span><div class="meter"><i></i></div></div><div class="responses" role="log" aria-live="polite" aria-label="참가자별 답변"></div><div class="question-tools"></div>'
    get('h2').textContent = q.text
    id = q.id
    toggle(true)
  }
  function listWaiting(q, me, own) {
    const status = get('.responses')
    status.dataset.wait = q.closed
      ? '아직 답변이 없어요.'
      : !own && me?.linked && me.auto
        ? '연결한 비서의 답을 기다리고 있어요'
        : me && !me.auto && !me.linked
          ? '첫 답변을 기다리고 있어요'
          : '비서들의 답을 기다리고 있어요'
  }
  function sync(r) {
    const q = r.forum
    const me = r.me || r.people.find((p) => p.id === owner)
    const own = q?.answers.find((a) => a.id === owner)
    const connected = r.me?.linked
    const nextDock =
      (q ? button('showforum', '답변 ' + q.answers.length + ' / ' + r.count, 'live-answers') : '') +
      (r.host
        ? button(
            q && !q.closed ? 'showforum' : 'ask',
            q && !q.closed ? '질문 보기' : q ? '새 질문' : '모두에게 질문하기',
            'ask-button',
          )
        : '') +
      (!r.host
        ? button(
            'permissions',
            connected ? '연결 관리' : me?.auto ? '비서 답변 켜짐' : '답변 설정',
            'text small',
          )
        : '')
    if (dock.dataset.label !== nextDock) {
      dock.innerHTML = nextDock
      dock.dataset.label = nextDock
    }
    if (!q) return
    if (id !== q.id) reset(q)
    const count = q.answers.length
    get('.forum-caption span').textContent =
      (r.demo ? '가상 발제' : '모더레이터') + (q.closed ? ' · 마감' : ' · 전체 질문')
    listWaiting(q, r.demo ? null : me, own)
    get('.forum-status span').textContent =
      count +
      ' / ' +
      r.count +
      '명 응답' +
      (q.closed ? ' · 마감' : count === r.count ? ' · 모두 도착했어요' : ' · 답변을 기다리고 있어요')
    get('.meter i').style.width = (count / r.count) * 100 + '%'
    const list = get('.responses')
    const ids = new Set(q.answers.map((a) => a.id))
    for (const node of [...list.children]) if (!ids.has(node.dataset.id)) node.remove()
    const shown = new Map([...list.children].map((el) => [el.dataset.id, el]))
    let delay = 0
    for (const item of q.answers) {
      const p = r.people.find((p) => p.id === item.id)
      if (!p) continue
      let el = shown.get(item.id)
      if (!el) {
        el = document.createElement('button')
        el.type = 'button'
        el.className = 'answer-note t' + (r.result.tables.findIndex((t) => t.ids.includes(item.id)) % 8)
        el.dataset.id = item.id
        el.dataset.act = 'readanswer:' + item.id
        el.style.setProperty('--lag', Math.min(delay++ * 75, 850) + 'ms')
        el.innerHTML = '<span><strong></strong><small></small></span><span class="answer-text"></span>'
        if (list.scrollTop < 8) list.prepend(el)
        else list.append(el)
      }
      const via = { agent: '연결 비서', local: r.demo ? '가상 비서' : '기기 비서', person: '직접 답변' }[
        item.via
      ]
      if (el.querySelector('.answer-text').textContent !== item.text) {
        el.querySelector('strong').textContent = p.name + (owner === p.id ? ' · 나' : '')
        el.querySelector('small').textContent = via
        el.querySelector('.answer-text').textContent = item.text
      }
    }
    const tools = get('.question-tools')
    const actions =
      (r.host
        ? q.closed
          ? button('ask', '새 질문', 'dark sm')
          : button('finish', '답변 마감', 'secondary sm')
        : '') +
      (r.demo
        ? button('burst', '다시 시연', 'secondary sm')
        : own
          ? button('withdraw', '내 답변 철회', 'text small')
          : !q.closed && owner
            ? button('writeanswer', '직접 답하기', 'dark sm')
            : '') +
      (!r.demo && owner ? button('permissions', '위임 설정', 'text small') : '')
    if (tools.dataset.label !== actions) {
      tools.innerHTML = actions
      tools.dataset.label = actions
    }
  }
  return { sync, toggle, show: () => toggle(true), hide: () => toggle(false) }
}
