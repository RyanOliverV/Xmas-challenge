import musicSrc from './assets/sounds/background music - loop.mp3'
import launchSrc from './assets/sounds/cannon.wav'
import flightSrc from './assets/sounds/in-flight.mp3'
import hitBlockSrc from './assets/sounds/mario_hit_block.mp3'
import hitElfSrc from './assets/sounds/hit_elf.wav'
import deathSrc from './assets/sounds/death_sound.mp3'
import winSrc from './assets/sounds/win.mp3'
import loseSrc from './assets/sounds/lose.mp3'
import missionFailedSrc from './assets/sounds/mission-failed.mp3'
import missSrc from './assets/sounds/miss.mp3'
import clickSrc from './assets/sounds/sparkle.mp3'

const SOUNDS = {
  launch: { src: launchSrc, volume: 0.6 },
  flight: { src: flightSrc, volume: 0.4 },
  hitBlock: { src: hitBlockSrc, volume: 0.5 },
  hitElf: { src: hitElfSrc, volume: 0.7 },
  death: { src: deathSrc, volume: 0.7 },
  win: { src: winSrc, volume: 0.7 },
  lose: { src: loseSrc, volume: 0.7 },
  missionFailed: { src: missionFailedSrc, volume: 0.7 },
  miss: { src: missSrc, volume: 0.6 },
  click: { src: clickSrc, volume: 0.6 },
}
const MUSIC_VOLUME = 0.3
const MIN_GAP_MS = 80 // stops a pile of collisions in one frame turning into noise

const base = Object.fromEntries(
  Object.entries(SOUNDS).map(([name, { src, volume }]) => {
    const audio = new Audio(src)
    audio.preload = 'auto'
    audio.volume = volume
    return [name, audio]
  }),
)
const playing = Object.fromEntries(Object.keys(SOUNDS).map((name) => [name, new Set()]))
const lastPlayed = {}

const music = new Audio(musicSrc)
music.loop = true
music.volume = MUSIC_VOLUME

let muted = false

// Browsers block audio until the page has been interacted with
const startMusic = () => {
  if (!muted) music.play().catch(() => {})
}
for (const type of ['pointerdown', 'keydown']) {
  window.addEventListener(type, startMusic, { once: true })
}

// Plays a fresh copy so the same sound can overlap itself
export function play(name) {
  if (muted) return
  const now = performance.now()
  if (name !== 'click' && now - (lastPlayed[name] ?? 0) < MIN_GAP_MS) return
  lastPlayed[name] = now
  const audio = base[name].cloneNode()
  audio.volume = base[name].volume
  playing[name].add(audio)
  audio.addEventListener('ended', () => playing[name].delete(audio))
  audio.play().catch(() => playing[name].delete(audio))
}

export function stop(...names) {
  for (const name of names) {
    for (const audio of playing[name]) audio.pause()
    playing[name].clear()
  }
}

export const stopAll = () => stop(...Object.keys(SOUNDS))

export function setMuted(value) {
  muted = value
  if (muted) {
    music.pause()
    stopAll()
  } else {
    music.play().catch(() => {})
  }
}
