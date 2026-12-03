import '@fontsource/inter/400.css'
import '@fontsource/inter/700.css'
import '@fontsource/lilita-one/400.css'
import './Hud.css'
import snowball from './assets/sprites/snowball-flurry.png'
import elf from './assets/sprites/elf-scout.png'
import iconSound from './assets/start/icon-sound.svg'

export default function Hud({
  level,
  levelName,
  score,
  best,
  birdsLeft,
  elvesLeft,
  muted,
  hasNextLevel,
  onRetry,
  onNextLevel,
  onToggleMute,
}) {
  return (
    <div className="hud">
      <div className="hud__panel">
        <p className="hud__level">
          LEVEL {level} <span className="hud__level-name">· {levelName}</span>
        </p>
        <div className="hud__main">
          <div className="hud__score">
            <span className="hud__label">SCORE</span>
            <span className="hud__score-value">{score.toLocaleString()}</span>
            <span className="hud__best">BEST {best.toLocaleString()}</span>
          </div>
          <div className="hud__stats">
            <span className="hud__stat" title="Snowballs left">
              <img src={snowball} alt="Snowballs left" draggable={false} />
              {birdsLeft}
            </span>
            <span className="hud__stat" title="Elves left">
              <img src={elf} alt="Elves left" draggable={false} />
              {elvesLeft}
            </span>
          </div>
        </div>
      </div>
      <div className="hud__actions">
        <button type="button" className="hud__button" onClick={onRetry}>
          Retry
        </button>
        <button type="button" className="hud__button" disabled={!hasNextLevel} onClick={onNextLevel}>
          Next
        </button>
        <button
          type="button"
          className={`hud__button hud__button--icon${muted ? ' hud__button--muted' : ''}`}
          aria-label={muted ? 'Turn sound on' : 'Turn sound off'}
          aria-pressed={muted}
          onClick={onToggleMute}
        >
          <img src={iconSound} alt="" width="22" height="22" />
        </button>
      </div>
    </div>
  )
}
