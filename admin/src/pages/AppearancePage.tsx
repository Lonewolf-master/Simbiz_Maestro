import { THEMES } from '@simbiz/ui-theme/themes'
import { Icon } from '@simbiz/ui-theme/icons-outlined'
import { BRIGHT_MODE, DARK_MODE, usePreferences, type TextScale } from '../lib/prefs.ts'
import { Card, PageHeader, Segmented } from '../components/ui.tsx'

type Mode = 'bright' | 'dark' | 'device'

const MODES: { id: Mode; label: string; description: string }[] = [
  { id: 'bright', label: 'Bright', description: 'White with blue accents' },
  { id: 'dark', label: 'Dark', description: 'Charcoal with pale-blue accents' },
  { id: 'device', label: 'Match device', description: 'Bright or dark, as your device is set' },
]

const SWATCH = {
  bright: { bg: '#ffffff', card: '#f0f4f9', accent: '#0b57d0', text: '#1f1f1f' },
  dark: { bg: '#131314', card: '#1e1f20', accent: '#a8c7fa', text: '#e3e3e3' },
}

function ModePreview({ mode }: { mode: Mode }) {
  const card = (tone: 'bright' | 'dark') => (
    <span className="theme-option__card" style={{ background: SWATCH[tone].card, color: SWATCH[tone].text }}>
      <span className="theme-option__bar" style={{ background: SWATCH[tone].accent }} />
      <span className="theme-option__line" />
      <span className="theme-option__line theme-option__line--short" />
    </span>
  )
  if (mode === 'device') {
    return (
      <span className="theme-option__preview theme-option__preview--split" aria-hidden="true">
        <span style={{ background: SWATCH.bright.bg }}>{card('bright')}</span>
        <span style={{ background: SWATCH.dark.bg }}>{card('dark')}</span>
      </span>
    )
  }
  return (
    <span className="theme-option__preview" style={{ background: SWATCH[mode].bg }} aria-hidden="true">
      {card(mode)}
    </span>
  )
}

/** Bright and dark modes (Google's Material colours) and the web app's themes; saved on this device only. */
export default function AppearancePage() {
  const { prefs, update } = usePreferences()
  const mode: Mode | null = prefs.followDevice ? 'device' : prefs.theme === BRIGHT_MODE ? 'bright' : prefs.theme === DARK_MODE ? 'dark' : null

  const chooseMode = (next: Mode) => {
    if (next === 'device') update({ followDevice: true })
    else update({ followDevice: false, theme: next === 'bright' ? BRIGHT_MODE : DARK_MODE })
  }

  return (
    <div className="page page--narrow">
      <PageHeader title="Appearance" description="How the portal looks on this device. Your choice is saved here only." />
      <Card title="Bright and dark mode" subtitle="Google's Material colours: clean white or soft charcoal, with blue accents.">
        <div className="theme-grid theme-grid--modes" role="radiogroup" aria-label="Mode">
          {MODES.map((option) => {
            const selected = mode === option.id
            return (
              <button
                key={option.id}
                type="button"
                role="radio"
                aria-checked={selected}
                className={`theme-option${selected ? ' is-selected' : ''}`}
                onClick={() => chooseMode(option.id)}
              >
                <ModePreview mode={option.id} />
                <span className="theme-option__text">
                  <span className="theme-option__name">{option.label}{selected && <Icon name="check" size={16} />}</span>
                  <span className="theme-option__desc">{option.description}</span>
                </span>
              </button>
            )
          })}
        </div>
      </Card>
      <Card title="Colour themes" subtitle="The same themes as the SiMBBiZ app.">
        <div className="theme-grid" role="radiogroup" aria-label="Theme">
          {THEMES.map((theme) => {
            const selected = !prefs.followDevice && prefs.theme === theme.id
            return (
              <button
                key={theme.id}
                type="button"
                role="radio"
                aria-checked={selected}
                className={`theme-option${selected ? ' is-selected' : ''}`}
                onClick={() => update({ followDevice: false, theme: theme.id })}
              >
                <span className="theme-option__preview" style={{ background: theme.swatch[0] }} aria-hidden="true">
                  <span className="theme-option__card" style={{ background: theme.swatch[1], color: theme.tone === 'light' ? '#1f1f1f' : '#e3e3e3' }}>
                    <span className="theme-option__bar" style={{ background: theme.swatch[2] }} />
                    <span className="theme-option__line" />
                    <span className="theme-option__line theme-option__line--short" />
                  </span>
                </span>
                <span className="theme-option__text">
                  <span className="theme-option__name">{theme.label}{selected && <Icon name="check" size={16} />}</span>
                  <span className="theme-option__desc">{theme.description}</span>
                </span>
              </button>
            )
          })}
        </div>
      </Card>
      <Card title="Reading">
        <div className="settings">
          <div className="setting">
            <div className="setting__text">
              <p className="setting__label">Text size</p>
              <p className="muted small">Makes all text in the portal larger.</p>
            </div>
            <Segmented<TextScale>
              label="Text size"
              value={prefs.textScale}
              onChange={(value) => update({ textScale: value })}
              options={[{ value: 'default', label: 'Default' }, { value: 'large', label: 'Large' }, { value: 'larger', label: 'Larger' }]}
            />
          </div>
          <div className="setting">
            <div className="setting__text">
              <label className="setting__label" htmlFor="reduce-motion">Reduce motion</label>
              <p className="muted small">Turns off animations and transitions.</p>
            </div>
            <button
              id="reduce-motion"
              type="button"
              role="switch"
              aria-checked={prefs.reduceMotion}
              className={`switch${prefs.reduceMotion ? ' is-on' : ''}`}
              onClick={() => update({ reduceMotion: !prefs.reduceMotion })}
            >
              <span className="switch__thumb" />
            </button>
          </div>
        </div>
      </Card>
    </div>
  )
}
