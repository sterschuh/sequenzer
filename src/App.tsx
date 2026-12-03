import { useEffect, useRef, useState } from 'react'
import './App.css'

const beats = 16
const ringCount = 8
const tones = [261.63, 293.66, 329.63, 349.23, 392, 440, 493.88, 523.25]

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
  const audioRef = useRef<AudioContext | null>(null)
  const timerRef = useRef<number | null>(null)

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

  const clear = () => {
    setNotes(Array.from({ length: ringCount }, () => Array<InstrumentId | null>(beats).fill(null)))
  }

  const cx = 300
  const cy = 300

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
        <button className="clear-button" onClick={clear}>CLEAR</button>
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
              aria-label={item.name}
              title={item.name}
            />
          ))}
          <span className="palette-name">{instruments.find((item) => item.id === instrument)?.name}</span>
        </aside>

        <div className="orbit-wrap">
          <svg className="orbit" viewBox="0 0 600 600" role="grid" aria-label="Circular 16-step sequencer">
            {Array.from({ length: ringCount }, (_, ring) => {
              const radius = 58 + ring * 25
              return <circle key={`ring-${ring}`} cx={cx} cy={cy} r={radius} className="ring-line" />
            })}

            {Array.from({ length: beats }, (_, beat) => {
              const angle = beat * (360 / beats)
              const start = polarPoint(cx, cy, 58, angle)
              const end = polarPoint(cx, cy, 235, angle)
              const label = polarPoint(cx, cy, 254, angle)
              const active = currentBeat === beat
              return (
                <g key={`beat-${beat}`}>
                  <line x1={start.x} y1={start.y} x2={end.x} y2={end.y} className={active ? 'beat-line active' : 'beat-line'} />
                  <text x={label.x} y={label.y} className={active ? 'beat-number active' : 'beat-number'}>{String(beat + 1).padStart(2, '0')}</text>
                </g>
              )
            })}

            {notes.flatMap((ring, ringIndex) => ring.map((active, beatIndex) => {
              if (!active) return null
              const radius = 58 + ringIndex * 25
              const point = polarPoint(cx, cy, radius, beatIndex * (360 / beats))
              const size = ringIndex === ringCount - 1 ? 11 : 10
              const ballColor = instruments.find((item) => item.id === active)?.color ?? '#acd7cb'
              return <circle key={`${ringIndex}-${beatIndex}`} cx={point.x} cy={point.y} r={size} className="note-ball" style={{ fill: ballColor }} />
            }))}

            {Array.from({ length: ringCount * beats }, (_, index) => {
              const ring = Math.floor(index / beats)
              const beat = index % beats
              const radius = 58 + ring * 25
              const point = polarPoint(cx, cy, radius, beat * (360 / beats))
              return (
                <circle
                  key={`hit-${ring}-${beat}`}
                  cx={point.x}
                  cy={point.y}
                  r="13"
                  className="hit-target"
                  role="button"
                  aria-label={`Ring ${ring + 1}, beat ${beat + 1}`}
                  tabIndex={0}
                  onClick={() => toggleNote(ring, beat)}
                  onKeyDown={(event) => {
                    if (event.key === 'Enter' || event.key === ' ') toggleNote(ring, beat)
                  }}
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
    </main>
  )
}

export default App
