import { useEffect, useRef } from 'react'

// Project a rotating, rippled sphere onto the canvas. Latitude lines and
// individual points share the same surface, so they move together.
export default function AgentCore({ paused }: { paused: boolean }) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const phase = useRef(0)
  useEffect(() => {
    const node = canvas.current!
    const ctx = node.getContext('2d')
    if (!ctx) return
    const reduced = matchMedia('(prefers-reduced-motion: reduce)')
    let frame = 0,
      visible = false,
      last = 0
    const gradient = ctx.createLinearGradient(78, 88, 352, 345)
    ;['#7effff', '#419dff', '#8870ff', '#de76ff'].forEach((c, i) => gradient.addColorStop(i / 3, c))
    function paint(t: number) {
      if (!ctx) return
      ctx.clearRect(0, 0, 440, 440)
      ctx.fillStyle = ctx.strokeStyle = gradient
      ctx.globalCompositeOperation = 'lighter'
      for (let j = 0; j <= 78; j++) {
        const v = Math.PI * (j / 78 - 0.5)
        const h = Math.sin(v),
          r = Math.cos(v)
        ctx.beginPath()
        for (let i = 0; i <= 144; i++) {
          const u = (i * Math.PI) / 72 + t * 0.35
          const z = Math.sin(u) * r
          const d =
            141 +
            12 * Math.cos(4 * u + t + v * 4) * r +
            7 * Math.sin(v * 7 - t) +
            9 * Math.cos(3 * u - 5 * v - t) * r
          const x = d * r * Math.cos(u)
          const y = d * (h * 0.83 + z * 0.55) + 19 * Math.sin(2 * u + v * 4 + t) * r
          const px = 220 + x * 0.89 - y * 0.456,
            py = 220 + x * 0.456 + y * 0.89
          ctx.lineTo(px, py)
          if (i % 2 === 0 && j % 2 === 0) {
            ctx.globalAlpha = 0.48 + 0.4 * z
            const size = 1.65 + z
            ctx.fillRect(px, py, size, size)
          }
        }
        ctx.globalAlpha = 0.36
        ctx.lineWidth = 0.9
        ctx.stroke()
      }
    }
    function tick(time: number) {
      if (time - last >= 40) {
        phase.current += Math.min(time - last, 70) * 0.00058
        paint(phase.current)
        last = time
      }
      frame = requestAnimationFrame(tick)
    }
    function sync() {
      cancelAnimationFrame(frame)
      if (!visible) return
      paint(phase.current)
      if (!paused && !reduced.matches) frame = requestAnimationFrame(tick)
    }
    const observer = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting
      sync()
    })
    observer.observe(node)
    reduced.addEventListener('change', sync)
    return () => {
      cancelAnimationFrame(frame)
      observer.disconnect()
      reduced.removeEventListener('change', sync)
    }
  }, [paused])
  return (
    <div className="af-core" aria-hidden="true">
      <canvas width="440" height="440" ref={canvas} />
    </div>
  )
}
