import { questionOf, hash } from './engine.js'

// Replay the two completed rounds. Only exchanges in the actual demo have paths.
// The renderer never assigns seats or writes decisions.
const clamp = (x) => Math.max(0, Math.min(1, x))
const smooth = (x) => {
  x = clamp(x)
  return x * x * (3 - 2 * x)
}
const lerp = (a, b, x) => a + (b - a) * x
const colors = ['#3477e6', '#ea6939', '#8753da', '#12947f', '#d64179', '#b57913', '#4263c4', '#007eaa']
const line = (a, b, t) => ({ x: lerp(a.x, b.x, t), y: lerp(a.y, b.y, t) })
const paths = {
  교육: 'M2 9l10-6 10 6-10 6zM6 12v5q6 5 12 0v-5M22 9v8',
  창업: 'M12 17 7 12Q11 3 21 3q0 10-9 14ZM7 12H3l3-5h5m1 10v4l5-3v-5M7 17l-4 4m12-13 1 1',
  도시: 'M2 21h20M4 21V9l7-2v14m0-8h5v8m0-8V3l5 2v16M7 12h1m-1 4h1',
  돌봄: 'M20 5q-4-4-8 1Q8 1 4 5T5 15l7 6 7-6q5-6 1-10Z',
  '이주·다문화': 'M3 3h12v10H8l-5 4zm15 5h3v13l-5-4h-6M6 7h6M6 10h3',
  '배려·접근성': 'M5 19h15m-13-4h12M9 11h9M11 7h6M13 3h3',
  '기후·에너지': 'M20 3C18 7 2 4 4 15c1 6 9 6 13 1 3-4 3-13 3-13ZM3 21l12-10',
  보건의료: 'M9 3h6v6h6v6h-6v6H9v-6H3V9h6Z',
  교통: 'M5 16h14V6q0-3-3-3H8Q5 3 5 6Zm0-6h14M6 17l-2 4m14-4 2 4M8 13h1m6 0h1',
  문화예술: 'M8 17V6l12-3v12M8 10l12-3M8 17q-5-2-5 2t5 0zm12-2q-5-2-5 2t5 0z',
  주거: 'M2 10l10-8 10 8m-17 0v11h5v-7h4v7h5V10',
  과학기술: 'M8 3h8m-6 1v6L4 21h16l-6-11V4M8 15h8',
  일자리: 'M4 7h16v13H4Zm5 0V4h6v3M4 12h16m-8-1v3',
  '세금과 예산': 'M3 7l9-4 9 4zm3 3v7m6-7v7m6-7v7M3 21h18',
}
export function icon(topic) {
  const d = paths[topic] || 'M12 2q1 9 10 10-9 1-10 10Q11 13 2 12 11 11 12 2Z'
  return (
    '<svg aria-hidden="true" viewBox="0 0 24 24" stroke="currentColor" stroke-width="1.85" fill="none" stroke-linejoin="round" stroke-linecap="round"><path d="' +
    d +
    '"/></svg>'
  )
}
function trace(ctx, a, b, bend, phase, ink, alpha, bold = false) {
  const mid = line(a, b, 0.5)
  const dx = b.x - a.x,
    dy = b.y - a.y
  mid.x -= bend * dy
  mid.y += bend * dx
  const at = (t) => line(line(a, mid, t), line(mid, b, t), t)
  ctx.globalAlpha = alpha * (bold ? 0.6 : 0.19)
  ctx.beginPath()
  ctx.moveTo(a.x, a.y)
  ctx.quadraticCurveTo(mid.x, mid.y, b.x, b.y)
  ctx.strokeStyle = ink
  ctx.lineWidth = bold ? 2.5 : 1.35
  ctx.stroke()
  const p = at(phase),
    q = at(phase + 0.01)
  ctx.globalAlpha = alpha
  ctx.save()
  ctx.translate(p.x, p.y)
  ctx.rotate(Math.atan2(q.y - p.y, q.x - p.x))
  const scale = bold ? 1.35 : 0.78
  ctx.scale(scale, scale)
  // A folded note marks direction of travel.
  ctx.beginPath()
  ctx.moveTo(10, 0)
  ctx.lineTo(-8, -6)
  ctx.lineTo(-4, 0)
  ctx.lineTo(-8, 6)
  ctx.closePath()
  ctx.fillStyle = ink
  ctx.fill()
  ctx.beginPath()
  ctx.moveTo(10, 0)
  ctx.lineTo(-8, 6)
  ctx.lineTo(-4, 0)
  ctx.fillStyle = '#ffffff72'
  ctx.fill()
  ctx.restore()
}
export function animateMatch(room, el, done) {
  const find = (s) => el.querySelector(s)
  const stage = find('.match-floor'),
    canvas = find('.routes'),
    ctx = canvas.getContext('2d')
  const nodes = room.people.map((p, i) => {
    const chip = find('[data-seat="' + p.id + '"]')
    const ghost = document.createElement('span')
    ghost.textContent = p.name
    ghost.removeAttribute('data-seat')
    ghost.className = 'traveler'
    ghost.setAttribute('aria-hidden', 'true')
    stage.append(ghost)
    const group = room.result.tables.findIndex((t) => t.ids.includes(p.id))
    const ink = colors[group % colors.length]
    ghost.style.setProperty('--ink', ink)
    return { ghost, chip, p, i, group, ink, seed: hash(p.id) % 997 }
  })
  const byId = (id) => nodes.find((n) => n.p.id === id)
  const links = room.links
  const score = (l) => l.mine.invite + l.answer.invite + l.theirs.invite + l.response.invite + l.shared.length
  const pair = [...links].sort((a, b) => score(b) - score(a))[0]
  const a = byId(room.me.id),
    b = byId(pair.id)
  const [first, second, ask, reply] =
    pair.theirs.invite && pair.response.invite
      ? [b, a, pair.theirs, pair.response]
      : [a, b, pair.mine, pair.answer]
  const echoed = ask.topic === reply.topic && ask.angle === reply.angle
  find('.ask-line').textContent = questionOf(ask)
  find('.reply-line').textContent = echoed
    ? reply.invite
      ? '저도 좋아요. 같이 앉을까요?'
      : '그 질문으로 시작해 볼까요?'
    : questionOf(reply)
  find('.ask-name').textContent = first.p.name
  find('.reply-name').textContent = second.p.name
  find('.together').textContent = pair.shared.length
    ? '공통 관심사  ·  ' + pair.shared.join(' · ')
    : '새로운 관점을 나눌 두 사람'
  const waves = ['ask', 'reply'].map((field) =>
    nodes.flatMap((n) => n.p[field].messages.filter((m) => m.invite).map((m) => [n, byId(m.to)])),
  )
  let W,
    H,
    mobile,
    frame,
    closed = false,
    paused = false,
    start = performance.now(),
    elapsed = 0,
    prev = -1
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches
  const duration = reduced ? 5600 : 11200
  const size = () => {
    const rect = stage.getBoundingClientRect()
    W = rect.width
    H = rect.height
    mobile = W < 630
    const dpr = Math.min(devicePixelRatio || 1, 2)
    canvas.width = Math.round(W * dpr)
    canvas.height = Math.round(H * dpr)
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    const cols = mobile ? 4 : 5
    const rows = Math.ceil(nodes.length / cols)
    for (const n of nodes) {
      const { i, seed, chip, ghost } = n
      const seat = chip.getBoundingClientRect()
      n.end = { x: seat.x + seat.width / 2 - rect.x, y: seat.y + seat.height / 2 - rect.y }
      const x = i % cols,
        y = Math.floor(i / cols)
      const rowLength = Math.min(cols, nodes.length - y * cols)
      n.home = { x: ((x + 0.5) * W) / rowLength, y: ((y + 0.5) * H) / rows }
      n.w = ghost.offsetWidth
      n.h = ghost.offsetHeight
      n.amp = Math.min(W / cols, H / rows) * 0.21
      n.angle = seed / 51
    }
    if (paused) paint(elapsed)
  }
  const observer = new ResizeObserver(size)
  const finish = () => {
    if (closed) return
    closed = true
    observer.disconnect()
    cancelAnimationFrame(frame)
    nodes.forEach((n) => n.ghost.remove())
    done()
  }
  const controls = {
    finish,
    pause() {
      paused = !paused
      if (!paused) {
        start = performance.now() - elapsed
        frame = requestAnimationFrame(loop)
      } else cancelAnimationFrame(frame)
      find('[data-act=freeze]').textContent = paused ? '계속 보기' : '잠시 멈춤'
    },
    cancel() {
      closed = true
      observer.disconnect()
      cancelAnimationFrame(frame)
    },
  }
  function paint(ms) {
    const t = reduced ? ms * 2 : ms
    const step = t < 3150 ? 0 : t < 7800 ? 1 : 2
    if (step !== prev) {
      prev = step
      el.dataset.step = step
      find('#stage-title').textContent = [
        room.count + '명의 비서가 만났어요',
        '대화가 통하는 두 사람',
        '잘 맞는 사람끼리 모여요',
      ][step]
      find('.phase-label').textContent = [
        '01  /  03     인사',
        '02  /  03     대화',
        '03  /  03     자리 찾기',
      ][step]
      find('.phase-detail').textContent = [
        '서로의 관심사를 보고 이야기를 건네요.',
        first.p.name + '님과 ' + second.p.name + '님의 비서가 나눈 대화예요.',
        room.result.exchanges + '쌍의 대화와 각자의 자리 취향을 반영해요.',
      ][step]
    }
    find('.film-progress i').style.transform = 'scaleX(' + t / 11200 + ')'
    const focus = reduced ? Number(step === 1) : smooth((t - 2650) / 850) * (1 - smooth((t - 7380) / 820))
    const gather = reduced ? Number(step === 2) : smooth((t - 7900) / 2450)
    const show = t > 3300 && t < 7590
    find('.exchange-story').classList.toggle('on', show)
    find('.answer-story').classList.toggle('on', show && t > 4980)
    find('.together').classList.toggle('on', show && t > 6070)
    stage.style.setProperty('--arrival', reduced ? gather : smooth((t - 8880) / 1380))
    ctx.clearRect(0, 0, W, H)
    for (const n of nodes) {
      const { i, amp, seed, home, end, angle, ghost } = n
      const isPair = n === first || n === second
      const tick = reduced ? 0 : t * 0.0017 + angle
      let x = home.x + amp * Math.sin(tick + i) * 1.08,
        y = home.y + amp * Math.cos(tick * 0.87 - i) * 1.2
      const intro = reduced ? 1 : smooth((t + 350 - seed * 0.33) / 850)
      x = lerp(W * 0.5, x, intro)
      y = lerp(H * 0.5, y, intro)
      const dir = n === first ? -1 : 1
      const side = home.x > W * 0.5 ? 1 : -1
      x = lerp(x, isPair ? W * 0.5 + dir * Math.min(102, W * 0.22) : x + side * W * 0.11, focus)
      y = lerp(y, isPair ? H * 0.53 : y + (y - H * 0.5) * 0.14, focus)
      const settle = reduced ? gather : smooth((t - 7860 - (seed % 600)) / 1970)
      const travel = Math.sin(settle * Math.PI)
      x = lerp(x, end.x, settle) + travel * amp * Math.sin(angle) * 2.3
      y = lerp(y, end.y, settle) + travel * amp * Math.cos(angle) * 1.9
      const alpha = (isPair ? 1 : 1 - 0.84 * focus) * intro * (1 - smooth((settle - 0.89) / 0.11))
      const zoom = (0.76 + 0.24 * intro) * (1 + (isPair ? 0.27 : -0.16) * focus)
      ghost.style.opacity = alpha
      ghost.style.zIndex = isPair ? 4 : 2
      ghost.style.transform =
        'translate3d(' +
        (x - n.w / 2) +
        'px,' +
        (y - n.h / 2) +
        'px,0) scale(' +
        zoom +
        ') rotate(' +
        (reduced ? 0 : (1 - focus) * (1 - settle) * Math.sin(tick) * 5) +
        'deg)'
      n.chip.style.opacity = smooth((settle - 0.86) / 0.14)
      n.pos = { x, y }
    }
    if (!reduced) {
      const routes = waves[step ? 1 : 0]
      const visible = mobile ? 11 : 16
      for (let j = 0; j < visible; j++) {
        const beat = (t + j * 137) / 1440
        const f = beat % 1
        const [u, v] = routes[(j * 7 + Math.floor(beat) * 13) % routes.length]
        const opacity = Math.sin(f * Math.PI) * (1 - focus * 0.94) * (1 - gather) * smooth(t / 850)
        trace(ctx, u.pos, v.pos, (j % 2 ? 1 : -1) * 0.21, f, u.ink, opacity)
      }
      if (focus > 0) {
        const reverse = t >= 4920
        trace(
          ctx,
          reverse ? second.pos : first.pos,
          reverse ? first.pos : second.pos,
          0.12,
          (t % 1170) / 1170,
          first.ink,
          focus,
          true,
        )
      }
    }
  }
  function loop(now) {
    if (closed || paused || !stage.isConnected) return
    // The first rAF timestamp can predate a click handled in the same frame.
    elapsed = Math.max(0, now - start)
    if (elapsed >= duration) return finish()
    paint(elapsed)
    frame = requestAnimationFrame(loop)
  }
  size()
  observer.observe(stage)
  paint(0)
  frame = requestAnimationFrame(loop)
  return controls
}
