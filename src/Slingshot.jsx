import { useEffect, useRef, useState } from 'react'
import Matter from 'matter-js'
import { LEVELS, WORLD, damageBlock, daze } from './levels'
import { hasLaunched, predictTrajectory } from './trajectory'
import background from './assets/background.png'
import snowball from './assets/sprites/snowball-flurry.png'
import snowballActive from './assets/sprites/snowball-flurry-active.png'
import launcherIdle from './assets/sprites/launcher-idle.png'
import launcherReleased from './assets/sprites/launcher-released.png'
import impactSmall from './assets/sprites/impact-small.png'
import impactMedium from './assets/sprites/impact-medium.png'
import impactLarge from './assets/sprites/impact-large.png'
import giftDebris from './assets/sprites/gift-debris.png'
import elfDefeatPuff from './assets/sprites/elf-defeat-puff.png'
import { getBest, saveBest } from './highScores'
import { play, setMuted, stop, stopAll } from './sounds'
import Hud from './Hud'

const { Body, Engine, Render, Runner, Events, Constraint, MouseConstraint, Mouse, Composite, Bodies } = Matter

const BIRDS_PER_LEVEL = 5
const HIT_POINTS = 100
const BLOCK_BREAK_POINTS = 250
const ELF_POINTS = 500
const BLOCK_HEALTH = 100
const ELF_HEALTH = 60
const MIN_DAMAGE_SPEED = 3
const DAMAGE_PER_SPEED = 20
const ZOOM = 0.7 // below 1 zooms out past the world bounds
const BIRD_RADIUS = 20
const MAX_PULL_DISTANCE = 180
const SNOWBALL_PAD = 8 // stroke margin in the 2x export
const SNOWBALL_SIZE = 342 // sprite width in the 2x export
const SNOWBALL_FACE = 0.75 // face circle as a fraction of the sprite width
const BG_ASPECT = 2656 / 1494
const BG_FLOOR = 650 / 747 // floor top as a fraction of the image height
const GROUND_MARGIN = 75 // world units from the ground top to the bottom of the world
const SLING_MARGIN = 350 // world units from the left edge of the view
const LAUNCHER_SCALE = 0.635 // world units per launcher sprite px (2x export); puts its base on the ground
const LAUNCHER_POSES = {
  // stemX/pouchY locate the sprite's stem centre and sling pouch in its pixels so poses line up
  idle: { src: launcherIdle, w: 222, h: 354, stemX: 110.5, pouchY: 78 },
  released: { src: launcherReleased, w: 316, h: 354, stemX: 110.5, pouchY: 78 },
}
const RELEASED_MS = 250
const EFFECT_MS = 450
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
const queuedSnowballImage = loadImage(snowball)
const QUEUE_OFFSET = 120 // world units from the sling to the first waiting snowball
const QUEUE_GAP = 6 // world units between waiting snowballs

export default function Slingshot({ startLevel = 0 }) {
  const containerRef = useRef(null)
  const bgRef = useRef(null)
  const launcherRef = useRef(null)
  const [levelIndex, setLevelIndex] = useState(startLevel)
  const [attempt, setAttempt] = useState(0)
  const [score, setScore] = useState(0)
  const [birdsLeft, setBirdsLeft] = useState(BIRDS_PER_LEVEL)
  const [elvesLeft, setElvesLeft] = useState(0)
  const [lost, setLost] = useState(false)
  const [cleared, setCleared] = useState(false)
  const [best, setBest] = useState(() => getBest(startLevel))
  const [newBest, setNewBest] = useState(false)
  const [muted, setMutedState] = useState(false)
  const scoreAtLevelStart = useRef(0)
  const scoreRef = useRef(0)

  useEffect(() => {
    scoreRef.current = scoreAtLevelStart.current
    setScore(scoreAtLevelStart.current)
    setBirdsLeft(BIRDS_PER_LEVEL)
    setElvesLeft(0)
    setLost(false)
    setCleared(false)
    setNewBest(false)
    setBest(getBest(levelIndex))
    let flying = null // the launched snowball whose flight sound is playing
    let loseTimer = null
    let missTimer = null
    let launchedHitTarget = false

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

    const spriteScale = (BIRD_RADIUS * 2) / SNOWBALL_FACE / (SNOWBALL_SIZE - SNOWBALL_PAD)
    // fresh options per bird so swapping one bird's texture doesn't affect the next
    const birdOptions = () => ({ label: 'bird', density: 0.004, collisionFilter: { category: 0x0002 }, render: { sprite: { texture: snowball, xScale: spriteScale, yScale: spriteScale } } })
    let bird = Bodies.circle(ANCHOR.x, ANCHOR.y, BIRD_RADIUS, birdOptions())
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

    const health = new Map()
    for (const body of Composite.allBodies(world)) {
      if (body.label !== 'block' && body.label !== 'elf') continue
      const max = body.label === 'elf' ? ELF_HEALTH : BLOCK_HEALTH
      health.set(body.id, { body, current: max, max })
    }
    const scoredBlocks = new Set()
    const brokenBlocks = new Set()
    const timers = new Set()
    let damageEnabled = false
    const schedule = (callback, delay) => {
      const timer = setTimeout(() => {
        timers.delete(timer)
        callback()
      }, delay)
      timers.add(timer)
    }
    const removeLater = (body, delay) => schedule(() => {
      Composite.remove(world, body, true)
      health.delete(body.id)
    }, delay)

    Events.on(engine, 'collisionStart', (event) => {
      if (!damageEnabled) return
      for (const { bodyA, bodyB, collision } of event.pairs) {
        const contact = collision.supports[0]
        const velocityAtContact = (body) => {
          const velocity = Body.getVelocity(body)
          const angular = Body.getAngularVelocity(body)
          return {
            x: velocity.x - angular * (contact.y - body.position.y),
            y: velocity.y + angular * (contact.x - body.position.x),
          }
        }
        const velocityA = velocityAtContact(bodyA)
        const velocityB = velocityAtContact(bodyB)
        const speed = -(
          (velocityA.x - velocityB.x) * collision.normal.x +
          (velocityA.y - velocityB.y) * collision.normal.y
        )
        if (speed <= MIN_DAMAGE_SPEED) continue

        const hitBird = bodyA.label === 'bird' ? bodyA : bodyB.label === 'bird' ? bodyB : null
        if (flying && (bodyA === flying || bodyB === flying)) {
          stop('flight')
          flying = null
        }
        if (hitBird && [bodyA, bodyB].some((body) => body.label === 'block' || body.label === 'elf')) {
          spawnEffect(impactSize(speed), contact.x, contact.y)
        }
        if (hitBird && [bodyA, bodyB].some((body) => body.label === 'block')) {
          launchedHitTarget = true
          play('hitBlock')
        }
        if (hitBird && [bodyA, bodyB].some((body) => body.label === 'elf')) {
          launchedHitTarget = true
        }

        const damage = (speed - MIN_DAMAGE_SPEED) * DAMAGE_PER_SPEED
        for (const [body, other] of [[bodyA, bodyB], [bodyB, bodyA]]) {
          const target = health.get(body.id)
          if (!target || target.current <= 0) continue
          target.current = Math.max(0, target.current - damage)
          if (body.label === 'block') {
            damageBlock(body, target.current / target.max)
            if (other.label === 'bird' && !scoredBlocks.has(body.id)) {
              scoredBlocks.add(body.id)
              scoreRef.current += HIT_POINTS
            }
            if (target.current === 0 || (other.label === 'bird' && speed > 7)) {
              spawnEffect('debris', body.position.x, body.position.y)
            }
          }
          if (target.current > 0) continue

          if (body.label === 'elf') {
            scoreRef.current += ELF_POINTS
            elves -= 1
            play(Math.random() < 0.5 ? 'hitElf' : 'death')
            daze(body)
            spawnEffect('puff', body.position.x, body.position.y)
            removeLater(body, 800)
            if (elves === 0) {
              clearTimeout(loseTimer)
              stop('flight')
              play('win')
              setCleared(true)
            }
          } else {
            scoreRef.current += BLOCK_BREAK_POINTS
            brokenBlocks.add(body)
          }
        }
      }
      setScore(scoreRef.current)
      setElvesLeft(elves)
      // Points scored in this level only; the running score carries over between levels
      const levelScore = scoreRef.current - scoreAtLevelStart.current
      if (elves === 0 && saveBest(levelIndex, levelScore)) {
        setBest(levelScore)
        setNewBest(true)
      }
    })

    // Reload the sling once the current bird has been released
    Events.on(engine, 'afterUpdate', () => {
      if (mouseConstraint.body === bird && mouseConstraint.mouse.button === 0) {
        const dx = bird.position.x - ANCHOR.x
        const dy = bird.position.y - ANCHOR.y
        const distance = Math.hypot(dx, dy)
        if (distance > MAX_PULL_DISTANCE) {
          Body.setPosition(bird, {
            x: ANCHOR.x + dx / distance * MAX_PULL_DISTANCE,
            y: ANCHOR.y + dy / distance * MAX_PULL_DISTANCE,
          })
          Body.setVelocity(bird, { x: 0, y: 0 })
        }
      }
      for (const body of brokenBlocks) {
        Composite.remove(world, body, true)
        health.delete(body.id)
      }
      brokenBlocks.clear()
      if (
        remaining >= 0 &&
        mouseConstraint.mouse.button === -1 &&
        hasLaunched(bird, ANCHOR)
      ) {
        damageEnabled = true
        const spent = bird
        stop('flight')
        play('launch')
        play('flight')
        launchedHitTarget = false
        flying = spent
        spent.render.sprite.texture = snowballActive
        setLauncherPose('released')
        schedule(() => setLauncherPose('idle'), RELEASED_MS)
        removeLater(spent, 6000)
        clearTimeout(missTimer)
        missTimer = setTimeout(() => {
          if (!launchedHitTarget) play('miss')
        }, 2500)
        if (remaining === 0) {
          remaining = -1
          elastic.bodyB = null
          loseTimer = setTimeout(() => {
            if (elves === 0) return
            stop('flight')
            play(Math.random() < 0.5 ? 'lose' : 'missionFailed')
            setLost(true)
          }, LOSE_DELAY_MS)
        } else {
          bird = Bodies.circle(ANCHOR.x, ANCHOR.y, BIRD_RADIUS, birdOptions())
          Composite.add(world, bird)
          elastic.bodyB = bird
          remaining -= 1
        }
        setBirdsLeft(Math.max(remaining + 1, 0))
      }
    })

    let launcherPose = 'idle'
    let launcherView = null
    const setLauncherPose = (name) => {
      launcherPose = name
      const img = launcherRef.current
      if (!img || !launcherView) return
      const pose = LAUNCHER_POSES[name]
      const k = LAUNCHER_SCALE * launcherView.scale
      img.src = pose.src
      Object.assign(img.style, {
        width: `${pose.w * k}px`,
        height: `${pose.h * k}px`,
        left: `${launcherView.x - pose.stemX * k}px`,
        top: `${launcherView.y - pose.pouchY * k}px`,
      })
    }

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
    Events.on(engine, 'beforeSolve', () => {
      if (mouseConstraint.body !== bird || mouse.button !== 0) return
      const dx = mouse.position.x - ANCHOR.x
      const dy = mouse.position.y - ANCHOR.y
      const distance = Math.hypot(dx, dy)
      if (distance <= MAX_PULL_DISTANCE) return
      mouseConstraint.constraint.pointA = {
        x: ANCHOR.x + dx / distance * MAX_PULL_DISTANCE,
        y: ANCHOR.y + dy / distance * MAX_PULL_DISTANCE,
      }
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

      context.strokeStyle = '#3b2630'
      context.lineWidth = 2
      context.setLineDash([6, 6])
      context.stroke()
      context.restore()
    }
    Events.on(render, 'afterRender', drawTrajectory)
    const drawHealth = () => {
      const context = render.context
      context.save()
      Render.startViewTransform(render)
      for (const { body, current, max } of health.values()) {
        if (current <= 0 || current === max) continue
        const x = body.position.x - 20
        const y = body.bounds.min.y - 12
        context.fillStyle = '#3b2630'
        context.fillRect(x, y, 40, 5)
        context.fillStyle = current > max / 2 ? '#a6e3a1' : '#f38ba8'
        context.fillRect(x, y, 40 * current / max, 5)
      }
      context.restore()
    }
    Events.on(render, 'afterRender', drawHealth)
    // Waiting snowballs line up on the floor behind the sling
    const drawQueue = () => {
      const img = queuedSnowballImage
      if (remaining <= 0 || !img.complete || !img.naturalWidth) return
      const size = SNOWBALL_SIZE * spriteScale
      const step = BIRD_RADIUS * 2 + QUEUE_GAP
      const context = render.context
      context.save()
      Render.startViewTransform(render)
      for (let i = 0; i < remaining; i++) {
        const x = ANCHOR.x - QUEUE_OFFSET - i * step
        const y = WORLD.groundY - 25 - BIRD_RADIUS
        context.drawImage(img, x - size / 2, y - size / 2, size, size * (img.naturalHeight / img.naturalWidth))
      }
      context.restore()
    }
    Events.on(render, 'afterRender', drawQueue)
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
      launcherView = { scale, x: (ANCHOR.x - (WORLD.width - viewW)) * scale, y: (ANCHOR.y - (WORLD.height - viewH)) * scale }
      setLauncherPose(launcherPose)
      Render.lookAt(render, {
        min: { x: WORLD.width - viewW, y: WORLD.height - viewH },
        max: { x: WORLD.width, y: WORLD.height },
      })
    }
    fit()
    window.addEventListener('resize', fit)

    return () => {
      clearTimeout(loseTimer)
      clearTimeout(missTimer)
      stopAll()
      window.removeEventListener('resize', fit)
      Events.off(render, 'afterRender', drawTrajectory)
      Events.off(render, 'afterRender', drawEffects)
      Events.off(render, 'afterRender', drawHealth)
      Events.off(render, 'afterRender', drawQueue)
      for (const timer of timers) clearTimeout(timer)
      Render.stop(render)
      Runner.stop(runner)
      Composite.clear(world, false)
      Engine.clear(engine)
      render.canvas.remove()
      render.textures = {}
    }
  }, [levelIndex, attempt])

  const goToLevel = (i) => {
    scoreAtLevelStart.current = i === levelIndex ? scoreAtLevelStart.current : scoreRef.current
    setLevelIndex(i)
    setAttempt((a) => a + 1)
    setTimeout(() => play('click'), 0)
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
      <Hud
        level={levelIndex + 1}
        levelName={LEVELS[levelIndex].name}
        score={score}
        best={best}
        birdsLeft={birdsLeft}
        elvesLeft={elvesLeft}
        muted={muted}
        hasNextLevel={levelIndex < LEVELS.length - 1}
        onRetry={() => goToLevel(levelIndex)}
        onNextLevel={() => goToLevel(levelIndex + 1)}
        onToggleMute={toggleMute}
      />
      {cleared && <div className="hud-banner">Level cleared!{newBest && ' New best!'}</div>}
      {lost && <div className="hud-banner">Out of snowballs!</div>}
    </div>
  )
}
