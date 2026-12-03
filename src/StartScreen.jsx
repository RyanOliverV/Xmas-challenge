import { useEffect, useState } from 'react'
import '@fontsource/inter/400.css'
import '@fontsource/inter/700.css'
import '@fontsource/lilita-one/400.css'
import './StartScreen.css'
import { LEVELS } from './levels'
import { getBest } from './highScores'
import { play } from './sounds'
import backdrop from './assets/start/backdrop.svg'
import presentLeft from './assets/start/present-left.svg'
import presentTall from './assets/start/present-tall.svg'
import presentRight from './assets/start/present-right.svg'
import elfCheeky from './assets/start/elf-cheeky.svg'
import elfCaptain from './assets/start/elf-captain.svg'
import snowballFlurry from './assets/start/snowball-flurry.svg'
import snowballSplitter from './assets/start/snowball-splitter.svg'
import missileToe from './assets/start/missile-toe.svg'
import iconPlay from './assets/start/icon-play.svg'
import iconSound from './assets/start/icon-sound.svg'
import iconSettings from './assets/start/icon-settings.svg'

const STAGE = { width: 1328, height: 747 }

// x/y/w/h are the exported SVG bounds in stage pixels
const SPRITES = [
  { src: presentLeft, x: 34.37, y: 550.37, w: 102, h: 102 },
  { src: presentTall, x: 140.58, y: 555.95, w: 60, h: 96 },
  { src: elfCheeky, x: 212.06, y: 488.08, w: 150, h: 164 },
  { src: snowballFlurry, x: 403.86, y: 581.99, w: 75, h: 70 },
  { src: snowballSplitter, x: 855.81, y: 595.24, w: 69, h: 56 },
  { src: elfCaptain, x: 1018.21, y: 499.33, w: 140, h: 153 },
  { src: presentRight, x: 1163.53, y: 560.53, w: 91, h: 91 },
  { src: missileToe, x: 1038.33, y: 253.13, w: 178, h: 127 },
]

// Scale the fixed-size design to fit the viewport while keeping its aspect ratio
function useStageScale() {
  const [scale, setScale] = useState(() => Math.min(window.innerWidth / STAGE.width, window.innerHeight / STAGE.height))
  useEffect(() => {
    const onResize = () => setScale(Math.min(window.innerWidth / STAGE.width, window.innerHeight / STAGE.height))
    window.addEventListener('resize', onResize)
    return () => window.removeEventListener('resize', onResize)
  }, [])
  return scale
}

export default function StartScreen({ onPlay }) {
  const scale = useStageScale()
  const [choosing, setChoosing] = useState(false)
  const pick = (action) => () => {
    play('click')
    action()
  }

  return (
    <div className="start">
      <div
        className="start__stage"
        style={{
          width: STAGE.width,
          height: STAGE.height,
          transform: `translate(-50%, -50%) scale(${scale})`,
        }}
      >
        <img className="start__backdrop" src={backdrop} alt="" draggable={false} />

        <main className="start__menu">
          <header className="start__title">
            <p className="start__eyebrow">A FESTIVE SLINGSHOT ADVENTURE</p>
            <h1 className="start__logo">sh'elf life</h1>
            <p className="start__tagline">Tiny elves. Big trouble.</p>
          </header>
          {choosing ? (
            <div className="start__actions">
              {LEVELS.map((level, i) => (
                <button
                  key={level.name}
                  type="button"
                  className="start__button start__button--level start__button--pick"
                  onClick={pick(() => onPlay(i))}
                >
                  <span>
                    {i + 1}. {level.name}
                  </span>
                  <span className="start__best">Best {getBest(i).toLocaleString()}</span>
                </button>
              ))}
              <button type="button" className="start__back" onClick={pick(() => setChoosing(false))}>
                Back
              </button>
            </div>
          ) : (
            <div className="start__actions">
              <button type="button" className="start__button start__button--play" onClick={pick(() => onPlay(0))}>
                <img src={iconPlay} alt="" width="26" height="26" />
                Play
              </button>
              <button
                type="button"
                className="start__button start__button--level"
                onClick={pick(() => setChoosing(true))}
              >
                Choose a level
              </button>
            </div>
          )}
          <p className="start__hint">Pull back. Let the mischief fly.</p>
        </main>

        {SPRITES.map(({ src, x, y, w, h }) => (
          <img
            key={src}
            className="start__sprite"
            src={src}
            alt=""
            draggable={false}
            style={{ left: x, top: y, width: w, height: h }}
          />
        ))}

        <div className="start__controls">
          <button type="button" className="start__icon-button" aria-label="Sound on">
            <img src={iconSound} alt="" width="26" height="26" />
          </button>
          <button type="button" className="start__icon-button" aria-label="Settings">
            <img src={iconSettings} alt="" width="26" height="26" />
          </button>
        </div>
      </div>
    </div>
  )
}
