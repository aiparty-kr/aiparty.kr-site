import { icon } from './match.js'

const palette = ['#1868d6', '#e06926', '#834ad1', '#018777', '#cd3b79', '#ab690b', '#4656c0', '#087eaf']
const clamp = (x, a, b) => Math.max(a, Math.min(b, x))
const tau = Math.PI * 2
const mix = (a, b, t) => a + (b - a) * t
const style = (el, x, y, zoom) =>
  (el.style.transform = 'translate3d(' + x + 'px,' + y + 'px,0) translate(-50%,-50%) scale(' + zoom + ')')
function clusterSlots(n, narrow) {
  if (n === 1) return [[0.5, 0.5]]
  if (n === 2)
    return narrow
      ? [
          [0.5, 0.37],
          [0.5, 0.78],
        ]
      : [
          [0.42, 0.5],
          [0.82, 0.5],
        ]
  if (n === 3)
    return narrow
      ? [
          [0.5, 0.5],
          [0.51, 0.15],
          [0.51, 0.85],
        ]
      : [
          [0.5, 0.5],
          [0.15, 0.31],
          [0.85, 0.69],
        ]
  if (n === 4)
    return narrow
      ? [
          [0.5, 0.51],
          [0.5, 0.15],
          [0.22, 0.84],
          [0.78, 0.84],
        ]
      : [
          [0.5, 0.56],
          [0.17, 0.5],
          [0.5, 0.17],
          [0.83, 0.5],
        ]
  if (n === 5)
    return [
      [0.5, 0.5],
      [0.23, 0.21],
      [0.77, 0.21],
      [0.79, 0.79],
      [0.21, 0.79],
    ]
  if (n === 6)
    return narrow
      ? [
          [0.5, 0.49],
          [0.24, 0.16],
          [0.76, 0.16],
          [0.78, 0.68],
          [0.5, 0.865],
          [0.22, 0.68],
        ]
      : [
          [0.5, 0.55],
          [0.165, 0.27],
          [0.5, 0.16],
          [0.835, 0.27],
          [0.78, 0.76],
          [0.22, 0.76],
        ]
  return [
    [0.5, 0.5],
    ...Array.from({ length: n - 1 }, (_, i) => [
      0.5 + 0.374 * Math.sin((tau * i) / (n - 1)),
      0.5 - 0.36 * Math.cos((tau * i) / (n - 1)),
    ]),
  ]
}
function connection(ctx, u, v, ink, alpha, width, clock, bend = 0) {
  const mx = (u.x + v.x) / 2 - (v.y - u.y) * bend
  const my = (u.y + v.y) / 2 + (v.x - u.x) * bend
  ctx.globalAlpha = alpha
  ctx.strokeStyle = ink
  ctx.lineWidth = width
  ctx.beginPath()
  ctx.moveTo(u.x, u.y)
  ctx.quadraticCurveTo(mx, my, v.x, v.y)
  ctx.stroke()
  if (clock == null) return
  const f = clock % 1,
    g = 1 - f
  const x = g * g * u.x + 2 * f * g * mx + f * f * v.x,
    y = g * g * u.y + 2 * f * g * my + f * f * v.y
  const a = Math.atan2(g * (my - u.y) + f * (v.y - my), g * (mx - u.x) + f * (v.x - mx))
  ctx.save()
  ctx.translate(x, y)
  ctx.rotate(a)
  ctx.fillStyle = ink
  ctx.globalAlpha = Math.min(1, alpha * 3.1) * Math.sin(Math.PI * f)
  ctx.beginPath()
  ctx.moveTo(4.5, 0)
  ctx.lineTo(-3.5, -2.6)
  ctx.lineTo(-2, 0)
  ctx.lineTo(-3.5, 2.6)
  ctx.closePath()
  ctx.fill()
  ctx.restore()
}
export function mountGraph(stage, room, owner, update, details) {
  const layer = stage.querySelector('.constellation'),
    canvas = layer.querySelector('canvas')
  const ctx = canvas.getContext('2d')
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches
  const tables = room.result.tables
  const people = new Map(room.people.map((p) => [p.id, p]))
  const mine = tables.findIndex((t) => t.ids.includes(owner))
  const home =
    mine >= 0 ? mine : tables.reduce((best, t, i) => (t.ids.length > tables[best].ids.length ? i : best), 0)
  const groups = [],
    members = new Map()
  let w,
    h,
    narrow,
    zoom = 1,
    dx = 0,
    dy = 0,
    active = home,
    run = false,
    raf = 0,
    last = 0,
    drag,
    ignore = false
  function point(cls, txt, what, i, color) {
    const el = document.createElement('button')
    el.type = 'button'
    el.className = cls
    el.textContent = txt
    el.style.setProperty('--tone', color)
    el.setAttribute('aria-label', what)
    el.addEventListener('click', () => {
      if (ignore) return
      if (i === active) details(i)
      else focus(i)
    })
    layer.append(el)
    return { el, x: 0, y: 0, tx: 0, ty: 0, k: 1, scale: 1 }
  }
  for (const [i, t] of tables.entries()) {
    const color = palette[i % palette.length]
    const hub = point('hub', '', t.no + '번 ' + t.topic + ' 테이블 ' + t.ids.length + '명', i, color)
    hub.el.dataset.hub = i
    hub.el.dataset.count = t.ids.length
    hub.el.innerHTML = icon(t.topic) + '<div><small></small><strong></strong></div>'
    hub.el.querySelector('small').textContent =
      (i === mine ? '내 자리 · ' : '') + String(t.no).padStart(2, '0') + '  /  ' + t.ids.length + '명'
    hub.el.querySelector('strong').textContent = t.topic
    const nodes = t.ids.map((id, index) => {
      const name = people.get(id).name
      const node = point(
        'satellite' + (id === owner ? ' viewer' : ''),
        name,
        name + ' · ' + t.topic,
        i,
        color,
      )
      node.el.dataset.seat = id
      node.el.title = name
      node.index = index
      node.id = id
      members.set(id, node)
      return node
    })
    groups.push({ hub, nodes, color, i })
  }
  // Only the simulated room exposes every offer. Real rooms draw seat membership only.
  const edges = []
  if (room.demo)
    for (const p of room.people)
      for (const offer of p.reply.messages) {
        if (!offer.invite) continue
        const back = people.get(offer.to).reply.messages.find((m) => m.to === p.id)
        if (back?.invite && p.id > offer.to) continue
        edges.push([members.get(p.id), members.get(offer.to), !!back?.invite])
      }
  let order = [home, ...groups.map((g) => g.i).filter((i) => i !== home)]
  function layout(snap = false) {
    const n = groups.length
    const slots = clusterSlots(n, narrow)
    const density = n <= 6 ? 1 : Math.max(0.5, 6.6 / n)
    const small = narrow ? Math.min(1, w / 365, h / 473) : Math.min(1, h / 465, w / 930)
    for (const g of groups) {
      const { hub, nodes, i } = g
      const here = i === active
      const slot = order.indexOf(i)
      const [x, y] = slots[slot]
      hub.tx = x * w
      hub.ty = y * (h - (w < 630 ? 36 : 16))
      hub.k =
        (here ? (narrow ? 1 : 1.15) : narrow ? 0.87 : 0.94) *
        Math.min(1.0, small + 0.14) *
        (here ? 1 : density)
      hub.el.classList.toggle('chosen', here)
      hub.el.setAttribute('aria-pressed', here)
      const factor = small * (here ? 1 : density)
      const rx = (narrow ? (here ? 102 : 56) : here ? 158 : 102) * factor
      const ry = (narrow ? (here ? 69 : 48) : here ? 94 : 62) * factor
      const turn =
        nodes.length === 2
          ? 0.55
          : nodes.length === 4
            ? Math.PI / 4
            : nodes.length === 3
              ? -Math.PI / 2
              : Math.PI / 6
      nodes.forEach((node, j) => {
        const a = turn + (j * tau) / nodes.length + (slot % 2 ? 0.065 : -0.065)
        node.tx = hub.tx + rx * Math.cos(a)
        node.ty = hub.ty + ry * Math.sin(a)
        node.k = (here ? 1 : 0.91) * Math.min(1, small + 0.14) * (here ? 1 : Math.max(0.7, density))
        node.el.classList.toggle('local', here)
      })
    }
    // Relax label collisions while keeping the selected table anchored.
    const nodes = groups.flatMap((g) => [g.hub, ...g.nodes])
    for (const p of nodes) {
      p.hw = (p.el.offsetWidth * p.k) / 2 + 4
      p.hh = (p.el.offsetHeight * p.k) / 2 + 4
    }
    for (let step = 0; step < 22; step++) {
      for (const [i, a] of nodes.entries()) {
        for (let j = 0; j < i; j++) {
          const b = nodes[j],
            ox = a.tx - b.tx,
            oy = a.ty - b.ty
          const x = a.hw + b.hw - Math.abs(ox),
            y = a.hh + b.hh - Math.abs(oy)
          if (x <= 0 || y <= 0) continue
          const axis = x < y ? 'tx' : 'ty'
          const push = (axis === 'tx' ? Math.sign(ox || 1) * x : Math.sign(oy || 1) * y) * 0.62
          if (a !== groups[active].hub) a[axis] += push
          if (b !== groups[active].hub) b[axis] -= push
        }
        a.tx = clamp(a.tx, a.hw + 3, w - a.hw - 3)
        a.ty = clamp(a.ty, a.hh + 5, h - a.hh - (a.tx + a.hw > w - 141 ? 46 : 7))
      }
    }
    if (snap || reduced)
      for (const p of nodes) {
        p.x = p.tx
        p.y = p.ty
        p.scale = p.k
      }
    paint(performance.now(), true)
  }
  function resize() {
    w = stage.clientWidth
    h = stage.clientHeight
    narrow = w < 630
    const d = Math.min(2, devicePixelRatio || 1)
    canvas.width = Math.round(w * d)
    canvas.height = Math.round(h * d)
    ctx.setTransform(d, 0, 0, d, 0, 0)
    layout(true)
  }
  function focus(i) {
    const j = order.indexOf(i)
    order[j] = active
    order[0] = active = i
    dx = dy = 0
    zoom = 1
    layout()
    update(tables[i], i === mine, i)
  }
  function paint(now, force = false) {
    if (!force && (!run || !stage.isConnected)) return
    if (!force && now - last < 32) return
    last = now
    const time = now * 0.001
    const motion = reduced || !run ? 0 : 1
    const k = reduced ? 1 : 0.155
    ctx.clearRect(0, 0, w, h)
    ctx.save()
    ctx.translate(dx + ((1 - zoom) * w) / 2, dy + ((1 - zoom) * h) / 2)
    ctx.scale(zoom, zoom)
    for (const { hub, nodes, i, color } of groups) {
      const angle = time * 0.77 + i * 2.3
      for (const [j, p] of [hub, ...nodes].entries()) {
        const wave = (narrow ? 2.5 : 4.6) * motion
        const targetX = p.tx + wave * (Math.cos(angle) + Math.sin(time * 0.94 + j * 2 + i))
        const targetY = p.ty + wave * (Math.sin(angle) + Math.cos(time * 0.82 + j * 3 - i))
        p.x = mix(p.x, targetX, k)
        p.y = mix(p.y, targetY, k)
        p.scale = mix(p.scale, p.k, k)
        style(p.el, (p.x - w / 2) * zoom + w / 2 + dx, (p.y - h / 2) * zoom + h / 2 + dy, p.scale * zoom)
      }
      const radius = (narrow ? 105 : 183) * hub.scale
      const fog = ctx.createRadialGradient(hub.x, hub.y, 5, hub.x, hub.y, radius)
      fog.addColorStop(0, color + (i === active ? '58' : '31'))
      fog.addColorStop(1, color + '00')
      ctx.globalAlpha = 1
      ctx.fillStyle = fog
      ctx.fillRect(hub.x - radius, hub.y - radius, radius * 2, radius * 2)
    }
    for (const [i, [a, b, mutual]] of edges.entries()) {
      connection(
        ctx,
        a,
        b,
        mutual ? '#4b6398' : '#7c8cb9',
        mutual ? 0.19 : 0.155,
        mutual ? 1.25 : 0.9,
        motion && !mutual ? time * 0.26 + i * 0.22 : null,
        i % 2 ? 0.19 : -0.16,
      )
    }
    for (const { hub, nodes, i, color } of groups)
      for (const [j, node] of nodes.entries()) {
        connection(
          ctx,
          hub,
          node,
          color,
          i === active ? 0.71 : 0.5,
          i === active ? 2 : 1.5,
          motion ? time * 0.48 + j * 0.28 + i * 0.36 : null,
          j % 2 ? 0.14 : -0.14,
        )
      }
    ctx.restore()
  }
  function tick(time) {
    if (!stage.isConnected || !run) return
    if (!document.hidden && !document.querySelector('dialog[open]')) paint(time)
    if (!reduced) raf = requestAnimationFrame(tick)
  }
  function magnify(factor) {
    zoom = clamp(zoom * factor, 0.72, 2.25)
    dx = clamp(dx, (-w * zoom) / 2, (w * zoom) / 2)
    dy = clamp(dy, (-h * zoom) / 2, (h * zoom) / 2)
    paint(performance.now(), true)
  }
  layer.addEventListener('pointerdown', (e) => {
    if (e.button !== 0) return
    ignore = false
    drag = { x: e.clientX, y: e.clientY, dx, dy, id: e.pointerId }
  })
  layer.addEventListener('pointermove', (e) => {
    if (drag?.id !== e.pointerId) return
    const x = e.clientX - drag.x,
      y = e.clientY - drag.y
    if (Math.abs(x) + Math.abs(y) < 6 && !ignore) return
    ignore = true
    layer.setPointerCapture(e.pointerId)
    dx = clamp(drag.dx + x, -w * 0.5 * zoom, w * 0.5 * zoom)
    dy = clamp(drag.dy + y, -h * 0.5 * zoom, h * 0.5 * zoom)
    paint(performance.now(), true)
  })
  const release = () => {
    drag = null
    setTimeout(() => (ignore = false), 0)
  }
  layer.addEventListener('pointerup', release)
  layer.addEventListener('pointercancel', release)
  const observer = new ResizeObserver(resize)
  resize()
  observer.observe(stage)
  return {
    start() {
      run = true
      members.forEach((p) => (p.el.style.opacity = ''))
      update(tables[active], active === mine, active)
      tick(performance.now())
    },
    home: () => focus(home),
    magnify,
    destroy() {
      run = false
      observer.disconnect()
      cancelAnimationFrame(raf)
    },
  }
}
