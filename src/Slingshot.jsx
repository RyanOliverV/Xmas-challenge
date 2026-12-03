import { useEffect, useRef, useState } from 'react'
import Matter from 'matter-js'
import { LEVELS, WORLD, daze } from './levels'
import { hasLaunched, predictTrajectory } from './trajectory'
import background from './assets/background.png'
import snowball from './assets/sprites/snowball-flurry.png'
import launcherIdle from './assets/sprites/launcher-idle.png'
import launcherReleased from './assets/sprites/launcher-released.png'
import impactSmall from './assets/sprites/impact-small.png'
import impactMedium from './assets/sprites/impact-medium.png'
import impactLarge from './assets/sprites/impact-large.png'
import giftDebris from './assets/sprites/gift-debris.png'
import elfDefeatPuff from './assets/sprites/elf-defeat-puff.png'
import { play, setMuted, stop, stopAll } from './sounds'

const { Body, Engine, Render, Runner, Events, Constraint, MouseConstraint, Mouse, Composite, Bodies } = Matter

const BIRDS_PER_LEVEL = 5
const HIT_POINTS = 100
const ELF_POINTS = 500
const ELF_HIT_SPEED = 5 // a flying block this fast also dazes an elf
const ZOOM = 0.7 // below 1 zooms out past the world bounds
const BIRD_RADIUS = 20
const SNOWBALL_PAD = 10 // stroke margin in the 2x export
const SNOWBALL_FACE = 0.63 // face circle as a fraction of the sprite width
const BG_ASPECT = 2656 / 1494
const BG_FLOOR = 650 / 747 // floor top as a fraction of the image height
const GROUND_MARGIN = 75 // world units from the ground top to the bottom of the world
const SLING_MARGIN = 350 // world units from the left edge of the view
const LAUNCHER_SCALE = 1.3 // world units per launcher sprite px (2x export); puts its base on the ground
const LAUNCHER_POUCH = { x: 103 / 206, y: 70 / 338 } // pouch position as a fraction of the idle sprite
const RELEASED_MS = 250
const EFFECT_MS = 450
const BIG_HIT_SPEED = 14 // matches the large impact effect
const HIT_SOUND_SPEED = 2 // slower bumps are silent
const LOSE_DELAY_MS = 6000 // time for the last snowball to finish knocking things over

const loadImage = (src) => Object.assign(new Image(), { src })
// width is the drawn width in world units
const EFFECTS = {
  small: { src: impactSmall, width: 80 },
  medium: { src: impactMedium, width: 110 },
  large: { src: impactLarge, width: 150 },
  debris: { src: giftDebris, width: 120 },
  puff: { src: elfDefeatPuff, width: 120 },
}
const effectImages = Object.fromEntries(Object.entries(EFFECTS).map(([k, e]) => [k, loadImage(e.src)]))
const impactSize = (speed) => (speed > 14 ? 'large' : speed > 7 ? 'medium' : 'small')

export default function Slingshot() {
  const containerRef = useRef(null)
  const bgRef = useRef(null)
  const launcherRef = useRef(null)
  const [levelIndex, setLevelIndex] = useState(0)
  const [attempt, setAttempt] = useState(0)
  const [score, setScore] = useState(0)
  const [birdsLeft, setBirdsLeft] = useState(BIRDS_PER_LEVEL)
  const [elvesLeft, setElvesLeft] = useState(0)
  const [lost, setLost] = useState(false)
  const [muted, setMutedState] = useState(false)
  const scoreAtLevelStart = useRef(0)
  const scoreRef = useRef(0)

  useEffect(() => {
    scoreRef.current = scoreAtLevelStart.current
    setScore(scoreAtLevelStart.current)
    setBirdsLeft(BIRDS_PER_LEVEL)
    setElvesLeft(0)
    setLost(false)
    let flying = null // the launched snowball whose flight sound is playing
    let loseTimer = null

    const engine = Engine.create()
    const world = engine.world
    const container = containerRef.current

    const render = Render.create({
      element: container,
      engine,
      options: {
        width: window.innerWidth,
        height: window.innerHeight,
        background: 'transparent',
        wireframes: false,
      },
    })
    Render.run(render)
    const runner = Runner.create()
    Runner.run(runner, engine)

    const ANCHOR = { x: SLING_MARGIN, y: 650 }
    const viewBounds = () => {
      const scale = Math.min(window.innerWidth / WORLD.width, window.innerHeight / WORLD.height) * ZOOM
      return { scale, viewW: window.innerWidth / scale, viewH: window.innerHeight / scale }
    }
    ANCHOR.x = WORLD.width - viewBounds().viewW + SLING_MARGIN

    const ground = Bodies.rectangle(WORLD.width / 2, WORLD.groundY, WORLD.width * 3, 50, {
      isStatic: true,
      label: 'ground',
      render: { visible: false },
    })

    const spriteScale = (BIRD_RADIUS * 2) / SNOWBALL_FACE / (326 - SNOWBALL_PAD)
    const birdOptions = { label: 'bird', density: 0.004, collisionFilter: { category: 0x0002 }, render: { sprite: { texture: snowball, xScale: spriteScale, yScale: spriteScale } } }
    let bird = Bodies.circle(ANCHOR.x, ANCHOR.y, BIRD_RADIUS, birdOptions)
    let remaining = BIRDS_PER_LEVEL - 1
    const elastic = Constraint.create({
      pointA: ANCHOR,
      bodyB: bird,
      length: 0.01,
      damping: 0.01,
      stiffness: 0.05,
      render: { type: 'line' },
    })

    const levelBodies = LEVELS[levelIndex].build()
    let elves = levelBodies.filter((b) => b.label === 'elf').length
    setElvesLeft(elves)
    Composite.add(world, [ground, bird, elastic, ...levelBodies])

    // Score the first time a bird touches each block
    const scored = new Set()
    Events.on(engine, 'collisionStart', (event) => {
      for (const pair of event.pairs) {
        const { bodyA, bodyB } = pair
        const hitBird = bodyA.label === 'bird' ? bodyA : bodyB.label === 'bird' ? bodyB : null
        const target = bodyA.label === 'block' ? bodyA : bodyB.label === 'block' ? bodyB : null
        if (flying && (bodyA === flying || bodyB === flying)) {
          stop('flight')
          flying = null
        }
        if (hitBird && target && hitBird.speed > HIT_SOUND_SPEED) {
          play(hitBird.speed > BIG_HIT_SPEED ? 'bigHit' : 'hitBlock')
        }
        if (hitBird && (target || bodyA.label === 'elf' || bodyB.label === 'elf')) {
          const { x, y } = pair.collision.supports[0] ?? hitBird.position
          spawnEffect(impactSize(hitBird.speed), x, y)
          if (target && hitBird.speed > 7) spawnEffect('debris', target.position.x, target.position.y)
        }
        for (const [elf, other] of [[bodyA, bodyB], [bodyB, bodyA]]) {
          if (elf.label !== 'elf' || scored.has(elf.id)) continue
          if (other.label !== 'bird' && !(other.label === 'block' && other.speed > ELF_HIT_SPEED)) continue
          scored.add(elf.id)
          scoreRef.current += ELF_POINTS
          setScore(scoreRef.current)
          elves -= 1
          setElvesLeft(elves)
          play('hitElf')
          if (elves === 0) {
            clearTimeout(loseTimer)
            stop('flight')
            play('win')
          }
          daze(elf)
          spawnEffect('puff', elf.position.x, elf.position.y)
          setTimeout(() => Composite.remove(world, elf), 800)
        }
        if (hitBird && target && !scored.has(target.id)) {
          scored.add(target.id)
          scoreRef.current += HIT_POINTS
          setScore(scoreRef.current)
        }
      }
    })

    // Reload the sling once the current bird has been released
    Events.on(engine, 'afterUpdate', () => {
      if (
        remaining >= 0 &&
        mouseConstraint.mouse.button === -1 &&
        hasLaunched(bird, ANCHOR)
      ) {
        const spent = bird
        stop('flight')
        play('launch')
        play('flight')
        flying = spent
        launcherRef.current.src = launcherReleased
        setTimeout(() => {
          if (launcherRef.current) launcherRef.current.src = launcherIdle
        }, RELEASED_MS)
        setTimeout(() => Composite.remove(world, spent), 6000)
        if (remaining === 0) {
          remaining = -1
          elastic.bodyB = null
          loseTimer = setTimeout(() => {
            if (elves === 0) return
            stop('flight')
            play('lose')
            setLost(true)
          }, LOSE_DELAY_MS)
        } else {
          bird = Bodies.circle(ANCHOR.x, ANCHOR.y, BIRD_RADIUS, birdOptions)
          Composite.add(world, bird)
          elastic.bodyB = bird
          remaining -= 1
        }
        setBirdsLeft(Math.max(remaining + 1, 0))
      }
    })

    const effects = []
    const spawnEffect = (kind, x, y) => effects.push({ kind, x, y, start: performance.now() })
    const drawEffects = () => {
      if (!effects.length) return
      const now = performance.now()
      const bounds = render.bounds
      const context = render.context
      context.save()
      context.scale(
        render.options.width / (bounds.max.x - bounds.min.x),
        render.options.height / (bounds.max.y - bounds.min.y),
      )
      context.translate(-bounds.min.x, -bounds.min.y)
      for (let i = effects.length - 1; i >= 0; i--) {
        const fx = effects[i]
        const t = (now - fx.start) / EFFECT_MS
        if (t >= 1) {
          effects.splice(i, 1)
          continue
        }
        const img = effectImages[fx.kind]
        if (!img.complete || !img.naturalWidth) continue
        const w = EFFECTS[fx.kind].width * (0.6 + 0.5 * Math.sqrt(t))
        const h = w * (img.naturalHeight / img.naturalWidth)
        context.globalAlpha = 1 - t * t
        context.drawImage(img, fx.x - w / 2, fx.y - h / 2, w, h)
      }
      context.restore()
    }
    Events.on(render, 'afterRender', drawEffects)

    const mouse = Mouse.create(render.canvas)
    const mouseConstraint = MouseConstraint.create(engine, {
      mouse,
      collisionFilter: { mask: 0x0002 },
      constraint: { stiffness: 0.2, render: { visible: false } },
    })
    const drawTrajectory = () => {
      if (mouseConstraint.body !== bird || mouse.button !== 0) return

      const pullX = ANCHOR.x - bird.position.x
      const pullY = ANCHOR.y - bird.position.y
      const pullDistance = Math.hypot(pullX, pullY)
      if (pullDistance < 10) return

      const points = predictTrajectory(
        bird,
        elastic,
        engine,
        runner.delta,
        Composite.allBodies(world).filter((body) => body !== bird && body.label !== 'bird'),
      )
      const bounds = render.bounds
      const context = render.context

      context.save()
      context.scale(
        render.options.width / (bounds.max.x - bounds.min.x),
        render.options.height / (bounds.max.y - bounds.min.y),
      )
      context.translate(-bounds.min.x, -bounds.min.y)
      context.beginPath()
      context.moveTo(ANCHOR.x, ANCHOR.y)

      for (const { x, y } of points) {
        context.lineTo(x, y)
      }

      context.strokeStyle = '#f9e2af'
      context.lineWidth = 2
      context.setLineDash([6, 6])
      context.stroke()
      context.restore()
    }
    Events.on(render, 'afterRender', drawTrajectory)
    Composite.add(world, mouseConstraint)
    render.mouse = mouse

    // Fit the whole world to the window, keeping aspect ratio
    const fit = () => {
      const w = window.innerWidth
      const h = window.innerHeight
      render.canvas.width = w
      render.canvas.height = h
      render.options.width = w
      render.options.height = h
      const { viewW, viewH } = viewBounds()
      const newX = WORLD.width - viewW + SLING_MARGIN
      const held = Math.abs(bird.position.x - ANCHOR.x) < 5 && Math.abs(bird.position.y - ANCHOR.y) < 5
      ANCHOR.x = newX
      elastic.pointA = ANCHOR
      if (held) Body.setPosition(bird, { x: ANCHOR.x, y: ANCHOR.y })
      // Line the painted floor up with the top of the physics ground
      const { scale } = viewBounds()
      const floorY = h - GROUND_MARGIN * scale
      const bgH = Math.max(floorY / BG_FLOOR, w / BG_ASPECT)
      Object.assign(bgRef.current.style, {
        width: `${bgH * BG_ASPECT}px`,
        height: `${bgH}px`,
        top: `${floorY - bgH * BG_FLOOR}px`,
      })
      // Pin the launcher so its pouch sits on the anchor
      const lw = 206 * LAUNCHER_SCALE * scale
      const lh = 338 * LAUNCHER_SCALE * scale
      Object.assign(launcherRef.current.style, {
        width: `${lw}px`,
        height: `${lh}px`,
        left: `${(ANCHOR.x - (WORLD.width - viewW)) * scale - lw * LAUNCHER_POUCH.x}px`,
        top: `${(ANCHOR.y - (WORLD.height - viewH)) * scale - lh * LAUNCHER_POUCH.y}px`,
      })
      Render.lookAt(render, {
        min: { x: WORLD.width - viewW, y: WORLD.height - viewH },
        max: { x: WORLD.width, y: WORLD.height },
      })
    }
    fit()
    window.addEventListener('resize', fit)

    return () => {
      clearTimeout(loseTimer)
      stopAll()
      window.removeEventListener('resize', fit)
      Events.off(render, 'afterRender', drawTrajectory)
      Events.off(render, 'afterRender', drawEffects)
      Render.stop(render)
      Runner.stop(runner)
      Composite.clear(world, false)
      Engine.clear(engine)
      render.canvas.remove()
      render.textures = {}
    }
  }, [levelIndex, attempt])

  const goToLevel = (i) => {
    play('click')
    scoreAtLevelStart.current = i === levelIndex ? scoreAtLevelStart.current : scoreRef.current
    setLevelIndex(i)
    setAttempt((a) => a + 1)
  }

  const toggleMute = () => {
    setMuted(!muted)
    play('click') // only heard when turning sound back on
    setMutedState(!muted)
  }

  return (
    <div style={{ position: 'fixed', inset: 0, overflow: 'hidden', background: '#c6a075' }}>
      <div
        ref={bgRef}
        style={{ position: 'absolute', left: 0, background: `url(${background}) center / 100% 100% no-repeat` }}
      />
      <img ref={launcherRef} src={launcherIdle} alt="" draggable={false} style={{ position: 'absolute', pointerEvents: 'none' }} />
      <div ref={containerRef} style={{ position: 'absolute', inset: 0, lineHeight: 0 }} />
      <div style={hudStyle}>
        <strong>Level {levelIndex + 1}: {LEVELS[levelIndex].name}</strong>
        <span>Score: {score}</span>
        <span>Birds: {birdsLeft}</span>
        <span>Elves: {elvesLeft}</span>
        <button onClick={() => goToLevel(levelIndex)}>Retry</button>
        <button disabled={levelIndex === LEVELS.length - 1} onClick={() => goToLevel(levelIndex + 1)}>
          Next level
        </button>
        <button onClick={toggleMute}>{muted ? 'Sound off' : 'Sound on'}</button>
      </div>
      {elvesLeft === 0 && <div style={bannerStyle}>Level cleared!</div>}
      {lost && <div style={bannerStyle}>Out of snowballs!</div>}
    </div>
  )
}

const hudStyle = {
  position: 'absolute',
  top: 12,
  left: 12,
  display: 'flex',
  gap: 16,
  alignItems: 'center',
  color: '#fff',
  font: '16px sans-serif',
  background: 'rgba(0,0,0,0.5)',
  padding: '8px 14px',
  borderRadius: 8,
}

const bannerStyle = {
  ...hudStyle,
  top: '40%',
  left: '50%',
  transform: 'translateX(-50%)',
  font: 'bold 32px sans-serif',
}
