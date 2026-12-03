import Matter from 'matter-js'

import giftSquare from './assets/sprites/gift-square.png'
import giftTall from './assets/sprites/gift-tall.png'
import giftBeamShort from './assets/sprites/gift-beam-short.png'
import giftBeamLong from './assets/sprites/gift-beam-long.png'
import giftSquareCracked from './assets/sprites/gift-square-cracked.png'
import giftSquareBroken from './assets/sprites/gift-square-broken.png'
import giftTallCracked from './assets/sprites/gift-tall-cracked.png'
import giftTallBroken from './assets/sprites/gift-tall-broken.png'
import giftBeamShortCracked from './assets/sprites/gift-beam-short-cracked.png'
import giftBeamShortBroken from './assets/sprites/gift-beam-short-broken.png'
import giftBeamLongCracked from './assets/sprites/gift-beam-long-cracked.png'
import giftBeamLongBroken from './assets/sprites/gift-beam-long-broken.png'
import scout from './assets/sprites/elf-scout.png'
import scoutDazed from './assets/sprites/elf-scout-dazed.png'
import armored from './assets/sprites/elf-armored.png'
import armoredDazed from './assets/sprites/elf-armored-dazed.png'
import captain from './assets/sprites/elf-captain.png'
import captainDazed from './assets/sprites/elf-captain-dazed.png'

const { Bodies, Composites } = Matter

// Exported PNGs are 2x with a 4px (2x) stroke margin on every side
const SPRITE_PAD = 8
const SPRITES = {
  square: { texture: giftSquare, cracked: giftSquareCracked, broken: giftSquareBroken, w: 248, h: 248 },
  tall: { texture: giftTall, cracked: giftTallCracked, broken: giftTallBroken, w: 168, h: 268 },
  beamShort: { texture: giftBeamShort, cracked: giftBeamShortCracked, broken: giftBeamShortBroken, w: 408, h: 138 },
  beamLong: { texture: giftBeamLong, cracked: giftBeamLongCracked, broken: giftBeamLongBroken, w: 608, h: 108 },
}

const ELF_WIDTH = 50 // drawn width of the artwork
const ELF_ART_WIDTH = 398 // artwork width in the 2x PNGs (~406px wide minus the stroke margin)
const ELVES = {
  scout: { ready: scout, dazed: scoutDazed },
  armored: { ready: armored, dazed: armoredDazed },
  captain: { ready: captain, dazed: captainDazed },
}

// Elf target resting with its feet at (x, floorY)
const elf = (x, floorY, type = 'scout') => {
  const body = Bodies.rectangle(x, floorY - 26, 42, 52, {
    label: 'elf',
    friction: 0.8,
    chamfer: { radius: 10 },
    render: { sprite: { texture: ELVES[type].ready, xScale: ELF_WIDTH / ELF_ART_WIDTH, yScale: ELF_WIDTH / ELF_ART_WIDTH } },
  })
  body.elfType = type
  return body
}

export const daze = (body) => {
  body.render.sprite.texture = ELVES[body.elfType].dazed
}

export const damageBlock = (body, healthFraction) => {
  const s = SPRITES[body.blockKind]
  body.render.sprite.texture = healthFraction <= 0.5 ? s.broken : s.cracked
}

// Stretch a sprite so its artwork exactly covers a w x h body
const sprite = (kind, w, h) => {
  const s = SPRITES[kind]
  return { sprite: { texture: s.texture, xScale: w / (s.w - SPRITE_PAD), yScale: h / (s.h - SPRITE_PAD) } }
}

export const WORLD = { width: 1800, height: 900, groundY: 850 }
const GROUND_TOP = WORLD.groundY - 25

const block = (x, y, w, h, kind = 'square') => {
  const body = Bodies.rectangle(x, y, w, h, { label: 'block', friction: 0.8, render: sprite(kind, w, h) })
  body.blockKind = kind
  return body
}

const beam = (x, y, w, h) => block(x, y, w, h, w / h > 4 ? 'beamLong' : 'beamShort')

const pillar = (x, h, w = 30) => block(x, GROUND_TOP - h / 2, w, h, 'tall')

// Level 1: pyramid stacked on two vertical rectangles
function pyramidOnPillars() {
  const rows = 6
  const size = 40
  const cx = 1400
  const pillarH = 220
  const baseWidth = rows * size
  const left = cx - baseWidth / 2 + 15
  const right = cx + baseWidth / 2 - 15
  const beamH = 20
  const top = GROUND_TOP - pillarH - beamH
  const topBeam = beam(cx, top + beamH / 2, baseWidth + 20, beamH)
  const pyramid = Composites.pyramid(cx - baseWidth / 2, top - rows * size, rows, rows, 0, 0, (x, y) =>
    block(x, y, size, size),
  )
  const pyramidTop = top - rows * size
  return [
    pillar(left, pillarH),
    pillar(right, pillarH),
    topBeam,
    pyramid,
    elf(cx, pyramidTop, 'captain'),
    elf(cx, GROUND_TOP, 'scout'),
  ]
}

// Level 2: three towers of differing height linked by planks
function towers() {
  const bodies = []
  const xs = [1200, 1450, 1700]
  const heights = [3, 5, 4]
  xs.forEach((x, i) => {
    for (let r = 0; r < heights[i]; r++) bodies.push(block(x, GROUND_TOP - 20 - r * 40, 40, 40))
  })
  bodies.push(beam(1325, GROUND_TOP - 3 * 40 - 10, 220, 20))
  bodies.push(beam(1575, GROUND_TOP - 4 * 40 - 10, 220, 20))
  heights.forEach((h, i) => bodies.push(elf(xs[i], GROUND_TOP - h * 40, ['scout', 'armored', 'captain'][i])))
  return bodies
}

// Level 3: a wall of bricks with a floating beam on top
function wall() {
  const grid = Composites.stack(1350, GROUND_TOP - 8 * 40, 5, 8, 0, 0, (x, y) => block(x, y, 60, 40))
  return [
    grid,
    pillar(1250, 160, 40),
    beam(1500, GROUND_TOP - 8 * 40 - 15, 400, 30),
    elf(1250, GROUND_TOP - 160, 'scout'),
    elf(1500, GROUND_TOP - 8 * 40 - 30, 'captain'),
    elf(1180, GROUND_TOP, 'armored'),
  ]
}

export const LEVELS = [
  { name: 'Pyramid', build: pyramidOnPillars },
  { name: 'Three Towers', build: towers },
  { name: 'The Wall', build: wall },
]
