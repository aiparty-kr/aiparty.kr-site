// Static source artwork. A portrait illustrates a service, never connection status.
const agents = [
  ['pickle', 'Pickle', '/meetup/agents/official/pickle.jpg'],
  ['dots', 'Dots', '/meetup/agents/official/dots.png'],
  ['muse', 'Muse', '/meetup/agents/official/muse.jpg'],
  ['duet', 'Claude Duet', '/meetup/agents/official/duet.png'],
]
function portrait(index, classes = '') {
  const [id, name, src] = agents[index]
  return `<span class="agent-photo ${id} ${classes}"><img src="${src}" alt="${name}"></span>`
}
export function scene(compact = false) {
  return `<div class="services ${compact ? 'compact' : ''}" aria-label="개인 비서 서비스 예시">
    ${agents.map(([, name], i) => `<figure>${portrait(i)}<figcaption>${name}</figcaption></figure>`).join('')}
  </div>`
}
// Sample participants only. A real person's service is not inferred from a nickname or an API key.
export function demoAgent(p) {
  return portrait(p.exampleService % agents.length, 'avatar')
}

export function art() {
  return `<div class="art" role="img" aria-label="피클, 다츠, 뮤즈">
    <img class="pickle" src="/meetup/agents/pickle.webp" width="512" height="512" alt="">
    <img class="dots" src="/meetup/agents/dots.webp" width="512" height="512" alt="">
    <img class="muse" src="/meetup/agents/muse.webp" width="512" height="512" alt="">
  </div>`
}
