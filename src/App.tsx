import { useEffect, useRef, useState } from 'react'
import './App.css'

const beats = 16
const ringCount = 8
const tones = [261.63, 293.66, 329.63, 349.23, 392, 440, 493.88, 523.25]
const toneNames = ['C', 'D', 'E', 'F', 'G', 'A', 'H', "C'"]
const ringInner = 66
const ringStep = 28
const ringOuter = ringInner + (ringCount - 1) * ringStep
const ringRadius = (ring: number) => ringInner + ring * ringStep

const instruments = [
  { id: 'piano', name: 'Piano', icon: '♩', color: '#F2B49B' },
  { id: 'marimba', name: 'Marimba', icon: '▦', color: '#E6C65A' },
  { id: 'bell', name: 'Glockenspiel', icon: '◉', color: '#7FD8DD' },
  { id: 'bass', name: 'Bass', icon: '⌁', color: '#A99AE8' },
  { id: 'organ', name: 'Orgel', icon: '≋', color: '#91CFA1' },
] as const

type InstrumentId = (typeof instruments)[number]['id']
type Notes = (InstrumentId | null)[][]

function polarPoint(cx: number, cy: number, radius: number, angle: number) {
  const radians = (angle - 90) * Math.PI / 180
  return { x: cx + radius * Math.cos(radians), y: cy + radius * Math.sin(radians) }
}

function App() {
  const [notes, setNotes] = useState<Notes>(() =>
    Array.from({ length: ringCount }, () => Array<InstrumentId | null>(beats).fill(null)),
  )
  const [bpm, setBpm] = useState(112)
  const [instrument, setInstrument] = useState<InstrumentId>('piano')
  const [playing, setPlaying] = useState(false)
  const [currentBeat, setCurrentBeat] = useState(-1)
  const [dragging, setDragging] = useState<{
    instrument: InstrumentId
    fromRing: number | null
    fromBeat: number | null
    x: number
    y: number
  } | null>(null)
  const [isFullscreen, setIsFullscreen] = useState(false)
  const audioRef = useRef<AudioContext | null>(null)
  const timerRef = useRef<number | null>(null)
  const orbitRef = useRef<SVGSVGElement | null>(null)

  const playTone = (frequency: number, toneInstrument: InstrumentId = instrument) => {
    const context = audioRef.current ?? new AudioContext()
    audioRef.current = context
    if (context.state === 'suspended') void context.resume()

    const now = context.currentTime
    const master = context.createGain()
    master.connect(context.destination)

    const addOscillator = (
      type: OscillatorType,
      frequencyMultiplier: number,
      volume: number,
      attack: number,
      decay: number,
    ) => {
      const oscillator = context.createOscillator()
      const gain = context.createGain()
      oscillator.type = type
      oscillator.frequency.value = frequency * frequencyMultiplier
      gain.gain.setValueAtTime(0.0001, now)
      gain.gain.exponentialRampToValueAtTime(volume, now + attack)
      gain.gain.exponentialRampToValueAtTime(0.0001, now + decay)
      oscillator.connect(gain)
      gain.connect(master)
      oscillator.start(now)
      oscillator.stop(now + decay + 0.05)
    }

    if (toneInstrument === 'bell') {
      master.gain.setValueAtTime(0.34, now)
      master.gain.exponentialRampToValueAtTime(0.0001, now + 1.15)
      addOscillator('sine', 1, 0.7, 0.002, 1.12)
      addOscillator('sine', 2.01, 0.22, 0.002, 0.72)
      addOscillator('sine', 3.97, 0.12, 0.002, 0.48)
    } else if (toneInstrument === 'bass') {
      master.gain.setValueAtTime(0.32, now)
      master.gain.exponentialRampToValueAtTime(0.0001, now + 0.38)
      const filter = context.createBiquadFilter()
      filter.type = 'lowpass'
      filter.frequency.setValueAtTime(900, now)
      filter.frequency.exponentialRampToValueAtTime(180, now + 0.35)
      filter.connect(master)
      const oscillator = context.createOscillator()
      const gain = context.createGain()
      oscillator.type = 'sawtooth'
      oscillator.frequency.value = frequency / 2
      gain.gain.setValueAtTime(0.0001, now)
      gain.gain.exponentialRampToValueAtTime(0.7, now + 0.012)
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.38)
      oscillator.connect(gain)
      gain.connect(filter)
      oscillator.start(now)
      oscillator.stop(now + 0.42)
    } else if (toneInstrument === 'organ') {
      master.gain.setValueAtTime(0.28, now)
      master.gain.exponentialRampToValueAtTime(0.0001, now + 0.62)
      addOscillator('sine', 1, 0.42, 0.018, 0.62)
      addOscillator('sine', 2, 0.15, 0.018, 0.62)
      addOscillator('sine', 3, 0.08, 0.018, 0.62)
    } else if (toneInstrument === 'marimba') {
      master.gain.setValueAtTime(0.38, now)
      master.gain.exponentialRampToValueAtTime(0.0001, now + 0.48)
      addOscillator('triangle', 1, 0.58, 0.002, 0.44)
      addOscillator('sine', 3.98, 0.12, 0.002, 0.15)
    } else {
      master.gain.setValueAtTime(0.34, now)
      master.gain.exponentialRampToValueAtTime(0.0001, now + 0.75)
      addOscillator('triangle', 1, 0.52, 0.008, 0.72)
      addOscillator('sine', 2, 0.12, 0.006, 0.28)
      addOscillator('sine', 3, 0.04, 0.004, 0.16)
    }
  }

  useEffect(() => {
    if (!playing) {
      if (timerRef.current !== null) window.clearInterval(timerRef.current)
      setCurrentBeat(-1)
      return
    }

    const step = (beat: number) => {
      setCurrentBeat(beat)
      notes.forEach((ring, ringIndex) => {
        const toneInstrument = ring[beat]
        if (toneInstrument) playTone(tones[ringIndex], toneInstrument)
      })
    }

    let beat = 0
    step(beat)
    const interval = (60 / bpm / 4) * 1000
    timerRef.current = window.setInterval(() => {
      beat = (beat + 1) % beats
      step(beat)
    }, interval)

    return () => {
      if (timerRef.current !== null) window.clearInterval(timerRef.current)
    }
  }, [playing, bpm, notes, instrument])

  const toggleNote = (ring: number, beat: number) => {
    setNotes((previous) => previous.map((row, rowIndex) =>
      rowIndex === ring
        ? row.map((value, beatIndex) => beatIndex === beat ? (value ? null : instrument) : value)
        : row,
    ))
    if (!notes[ring][beat]) playTone(tones[ring])
  }

  type FullscreenDocument = Document & {
    webkitFullscreenElement?: Element | null
    webkitExitFullscreen?: () => Promise<void> | void
    webkitFullscreenEnabled?: boolean
  }
  type FullscreenElement = HTMLElement & { webkitRequestFullscreen?: () => Promise<void> | void }

  const fullscreenDoc = document as FullscreenDocument
  const canFullscreen = Boolean(document.fullscreenEnabled || fullscreenDoc.webkitFullscreenEnabled)

  useEffect(() => {
    const update = () => setIsFullscreen(Boolean(document.fullscreenElement || fullscreenDoc.webkitFullscreenElement))
    document.addEventListener('fullscreenchange', update)
    document.addEventListener('webkitfullscreenchange', update)
    return () => {
      document.removeEventListener('fullscreenchange', update)
      document.removeEventListener('webkitfullscreenchange', update)
    }
  }, [fullscreenDoc])

  const toggleFullscreen = () => {
    if (document.fullscreenElement || fullscreenDoc.webkitFullscreenElement) {
      if (document.exitFullscreen) void document.exitFullscreen()
      else void fullscreenDoc.webkitExitFullscreen?.()
      return
    }
    const root = document.documentElement as FullscreenElement
    if (root.requestFullscreen) void root.requestFullscreen()
    else void root.webkitRequestFullscreen?.()
  }

  const clear = () => {
    setNotes(Array.from({ length: ringCount }, () => Array<InstrumentId | null>(beats).fill(null)))
  }


  const cx = 300
  const cy = 300

  const getGridPosition = (clientX: number, clientY: number) => {
    const svg = orbitRef.current
    if (!svg) return null
    const rect = svg.getBoundingClientRect()
    const x = ((clientX - rect.left) / rect.width) * 600
    const y = ((clientY - rect.top) / rect.height) * 600
    const dx = x - cx
    const dy = y - cy
    const distance = Math.sqrt(dx * dx + dy * dy)
    if (distance < ringInner - 18 || distance > ringOuter + 18) return null

    const ring = Math.max(0, Math.min(ringCount - 1,
      Math.round((distance - ringInner) / ringStep),
    ))
    let angle = Math.atan2(dy, dx) * 180 / Math.PI + 90
    if (angle < 0) angle += 360
    const beat = Math.max(0, Math.min(beats - 1,
      Math.round(angle / (360 / beats)) % beats,
    ))
    return { ring, beat }
  }

  const dragRef = useRef<{
    instrument: InstrumentId
    fromRing: number | null
    fromBeat: number | null
    startX: number
    startY: number
    moved: boolean
    tapOnly: boolean
  } | null>(null)

  const startBallDrag = (
    event: React.PointerEvent,
    toneInstrument: InstrumentId,
    fromRing: number | null = null,
    fromBeat: number | null = null,
    tapOnly = false,
  ) => {
    if (event.pointerType === 'mouse' && event.button !== 0) return
    event.preventDefault()
    event.currentTarget.setPointerCapture?.(event.pointerId)
    dragRef.current = {
      instrument: toneInstrument,
      fromRing,
      fromBeat,
      startX: event.clientX,
      startY: event.clientY,
      moved: false,
      tapOnly,
    }
  }

  const moveBallDrag = (event: React.PointerEvent) => {
    const drag = dragRef.current
    if (!drag) return
    if (!drag.moved) {
      const distance = Math.hypot(event.clientX - drag.startX, event.clientY - drag.startY)
      if (distance < 8) return
      drag.moved = true
    }
    if (drag.tapOnly) return
    setDragging({
      instrument: drag.instrument,
      fromRing: drag.fromRing,
      fromBeat: drag.fromBeat,
      x: event.clientX,
      y: event.clientY,
    })
  }

  const endBallDrag = (event: React.PointerEvent, onTap?: () => void) => {
    const drag = dragRef.current
    dragRef.current = null
    setDragging(null)
    if (!drag) return

    if (!drag.moved) {
      onTap?.()
      return
    }
    if (drag.tapOnly) return

    const target = getGridPosition(event.clientX, event.clientY)
    const fromGrid = drag.fromRing !== null && drag.fromBeat !== null
    // Aus dem Kreis gezogen: Kugel aus dem Raster verschwindet einfach.
    if (!target && !fromGrid) return

    setNotes((previous) => previous.map((row, ringIndex) =>
      row.map((value, beatIndex) => {
        if (target && target.ring === ringIndex && target.beat === beatIndex) return drag.instrument
        if (drag.fromRing === ringIndex && drag.fromBeat === beatIndex) return null
        return value
      }),
    ))
    if (target && (target.ring !== drag.fromRing || target.beat !== drag.fromBeat)) {
      playTone(tones[target.ring], drag.instrument)
    }
  }

  const cancelBallDrag = () => {
    dragRef.current = null
    setDragging(null)
  }

  return (
    <main className="app-shell">
      <header className="topbar">
        <div className="brand">
          <img className="brand-logo" src={`${import.meta.env.BASE_URL}pg3-logo.svg`} alt="PG3" />
          <span>PG3 Sequenzer</span>
        </div>
        <div className="header-controls">
          <div className="bpm-control">
            <label htmlFor="bpm">BPM</label>
            <button aria-label="Decrease BPM" onClick={() => setBpm((value) => Math.max(40, value - 4))}>−</button>
            <input id="bpm" type="number" min="40" max="240" value={bpm} onChange={(event) => setBpm(Math.min(240, Math.max(40, Number(event.target.value))))} />
            <button aria-label="Increase BPM" onClick={() => setBpm((value) => Math.min(240, value + 4))}>+</button>
          </div>
        </div>
        <div className="header-actions">
          <button className="clear-button" onClick={clear}>CLEAR</button>
          {canFullscreen && (
            <button
              className="fullscreen-button"
              onClick={toggleFullscreen}
              aria-label={isFullscreen ? 'Vollbild beenden' : 'Vollbild'}
              title={isFullscreen ? 'Vollbild beenden' : 'Vollbild'}
            >
              <svg viewBox="0 0 24 24" aria-hidden="true">
                {isFullscreen
                  ? <path d="M9 4v5H4M15 4v5h5M9 20v-5H4M15 20v-5h5" />
                  : <path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5" />}
              </svg>
            </button>
          )}
        </div>
      </header>

      <section className="sequencer-layout">
        <aside className="instrument-palette" aria-label="Instrument-Kugeln">
          {instruments.map((item) => (
            <button
              key={item.id}
              type="button"
              className={instrument === item.id ? 'instrument-ball active' : 'instrument-ball'}
              style={{ '--ball-color': item.color } as React.CSSProperties}
              onClick={() => setInstrument(item.id)}
              onPointerDown={(event) => {
                setInstrument(item.id)
                startBallDrag(event, item.id)
              }}
              onPointerMove={moveBallDrag}
              onPointerUp={(event) => endBallDrag(event)}
              onPointerCancel={cancelBallDrag}
              aria-label={item.name}
              title={item.name}
            />
          ))}
          <span className="palette-name">{instruments.find((item) => item.id === instrument)?.name}</span>
        </aside>

        <div className="orbit-wrap">
          <svg className="orbit" viewBox="0 0 600 600" role="grid" aria-label="Circular 16-step sequencer" ref={orbitRef}>
            {Array.from({ length: ringCount }, (_, ring) => {
              const radius = ringRadius(ring)
              return <circle key={`ring-${ring}`} cx={cx} cy={cy} r={radius} className="ring-line" />
            })}

            {Array.from({ length: beats }, (_, beat) => {
              const angle = beat * (360 / beats)
              const start = polarPoint(cx, cy, ringInner, angle)
              const end = polarPoint(cx, cy, ringOuter + 12, angle)
              const label = polarPoint(cx, cy, ringOuter + 26, angle)
              const active = currentBeat === beat
              return (
                <g key={`beat-${beat}`}>
                  <line x1={start.x} y1={start.y} x2={end.x} y2={end.y} className={active ? 'beat-line active' : 'beat-line'} />
                  <text x={label.x} y={label.y} className={active ? 'beat-number active' : 'beat-number'}>{String(beat + 1).padStart(2, '0')}</text>
                </g>
              )
            })}

            {[0, 180].flatMap((angle) => toneNames.map((name, ring) => {
              const point = polarPoint(cx, cy, ringRadius(ring), angle)
              return (
                <g key={`tone-${angle}-${ring}`} className="tone-label">
                  <circle cx={point.x} cy={point.y} r="8" />
                  <text x={point.x} y={point.y}>{name}</text>
                </g>
              )
            }))}

            {notes.flatMap((ring, ringIndex) => ring.map((active, beatIndex) => {
              if (!active) return null
              if (dragging && dragging.fromRing === ringIndex && dragging.fromBeat === beatIndex) return null
              const radius = ringRadius(ringIndex)
              const point = polarPoint(cx, cy, radius, beatIndex * (360 / beats))
              const size = ringIndex === ringCount - 1 ? 13 : 12
              const ballColor = instruments.find((item) => item.id === active)?.color ?? '#acd7cb'
              return <circle key={`${ringIndex}-${beatIndex}`} cx={point.x} cy={point.y} r={size} className="note-ball" style={{ fill: ballColor }} />
            }))}

            {Array.from({ length: ringCount * beats }, (_, index) => {
              const ring = Math.floor(index / beats)
              const beat = index % beats
              const radius = ringRadius(ring)
              const point = polarPoint(cx, cy, radius, beat * (360 / beats))
              return (
                <circle
                  key={`hit-${ring}-${beat}`}
                  cx={point.x}
                  cy={point.y}
                  r="14"
                  className="hit-target"
                  role="button"
                  aria-label={`Ring ${ring + 1}, beat ${beat + 1}`}
                  tabIndex={0}
                  onKeyDown={(event) => {
                    if (event.key === 'Enter' || event.key === ' ') toggleNote(ring, beat)
                  }}
                  onPointerDown={(event) => {
                    const existing = notes[ring][beat]
                    // Leere Felder: nur Tippen; belegte Felder: Tippen oder Ziehen.
                    if (existing) startBallDrag(event, existing, ring, beat)
                    else startBallDrag(event, instrument, null, null, true)
                  }}
                  onPointerMove={moveBallDrag}
                  onPointerUp={(event) => endBallDrag(event, () => toggleNote(ring, beat))}
                  onPointerCancel={cancelBallDrag}
                />
              )
            })}

            <circle cx={cx} cy={cy} r="32" className="center-core" />
            <text x={cx} y={cy - 2} className="center-label">{String(currentBeat + 1).padStart(2, '0')}</text>
            <text x={cx} y={cy + 18} className="center-sub">STEP</text>
          </svg>
        </div>

        <div className="transport">
          <button className={playing ? 'play-button playing' : 'play-button'} onClick={() => setPlaying((value) => !value)} aria-label={playing ? 'Stop sequencer' : 'Play sequencer'}>
            <span>{playing ? '■' : '▶'}</span>
          </button>
        </div>
      </section>

      {dragging && (
        <div
          className="drag-ghost"
          style={{
            left: dragging.x,
            top: dragging.y,
            '--ghost-color': instruments.find((item) => item.id === dragging.instrument)?.color,
          } as React.CSSProperties}
        />
      )}
    </main>
  )
}

export default App
