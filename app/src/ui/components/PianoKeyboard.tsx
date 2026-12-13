import { useRef, useState, type KeyboardEvent } from 'react';
import { formatNoteBR } from '../../domain/lesson';
import {
  BLACK_KEY_OFFSETS, WHITE_KEY_OFFSETS, keyboardOctaveLabel, keyboardWindow,
} from '../musicVisual';

interface PianoKeyboardProps {
  anchorMidi?: number;
  activeMidi?: number | null;
  nextMidi?: number | null;
  lowMidi: number;
  highMidi: number;
  interactive: boolean;
  hint?: string;
  onPreview?: (midi: number) => void;
}

const BLACK_KEY_AFTER_WHITE: Record<number, number> = { 1: 0, 3: 1, 6: 3, 8: 4, 10: 5 };
// Ordem visual de uma oitava: brancas e pretas intercaladas.
const KEY_ORDER = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12];

export function PianoKeyboard({
  anchorMidi, activeMidi = null, nextMidi = null, lowMidi, highMidi, interactive, hint, onPreview,
}: PianoKeyboardProps) {
  const window = keyboardWindow(anchorMidi ?? activeMidi ?? nextMidi ?? lowMidi);
  const inRange = (midi: number) => midi >= lowMidi && midi <= highMidi;
  const keyClass = (midi: number, base: string) => [
    base,
    activeMidi === midi ? 'is-active' : '',
    nextMidi === midi ? 'is-next' : '',
    inRange(midi) ? '' : 'is-outside',
  ].filter(Boolean).join(' ');

  const whiteMidis = WHITE_KEY_OFFSETS.map((offset) => window.startMidi + offset);
  const available = KEY_ORDER
    .map((offset) => window.startMidi + offset)
    .filter(inRange);
  const [focusMidi, setFocusMidi] = useState(window.startMidi);
  const keyboardRef = useRef<HTMLDivElement>(null);
  const focusable = available.includes(focusMidi) ? focusMidi : available[0] ?? window.startMidi;
  const label = hint ?? (interactive ? 'Toque para ouvir' : 'Acompanhe a nota');
  const pianoAriaLabel = activeMidi !== null
    ? `Piano, ${keyboardOctaveLabel(window.startMidi)}. Nota atual ${formatNoteBR(activeMidi)}${nextMidi !== null ? `, próxima ${formatNoteBR(nextMidi)}` : ''}.`
    : `Piano, ${keyboardOctaveLabel(window.startMidi)}. ${label}`;

  const moveFocus = (target: number) => {
    setFocusMidi(target);
    requestAnimationFrame(() => {
      keyboardRef.current
        ?.querySelector<HTMLButtonElement>(`[data-midi="${target}"]`)
        ?.focus();
    });
  };

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (!interactive) return;
    const enabled = available;
    if (enabled.length === 0) return;
    const index = Math.max(0, enabled.indexOf(focusable));
    let next: number | null = null;
    if (event.key === 'ArrowRight' || event.key === 'ArrowDown') next = enabled[Math.min(index + 1, enabled.length - 1)];
    else if (event.key === 'ArrowLeft' || event.key === 'ArrowUp') next = enabled[Math.max(index - 1, 0)];
    else if (event.key === 'Home') next = enabled[0];
    else if (event.key === 'End') next = enabled[enabled.length - 1];
    if (next === null || next === focusable) return;
    event.preventDefault();
    moveFocus(next);
  };

  return (
    <section
      className={`piano-card ${interactive ? 'is-interactive' : 'is-decorative'}`}
      role={interactive ? undefined : 'img'}
      aria-label={interactive ? undefined : pianoAriaLabel}
    >
      <div className="piano-head">
        <div>
          <span className="piano-eyebrow">Piano</span>
          <strong className="piano-octave">{keyboardOctaveLabel(window.startMidi)}</strong>
        </div>
        <span className="piano-hint">{label}</span>
      </div>

      <div
        className="piano-keyboard" ref={keyboardRef} role="group"
        aria-label="Teclado de uma oitava — use as setas para navegar"
        onKeyDown={onKeyDown}
      >
        <div className="piano-white-row">
          {whiteMidis.map((midi) => (
            interactive ? (
              <button
                key={midi}
                type="button"
                className={keyClass(midi, 'piano-key piano-white')}
                data-midi={midi}
                tabIndex={midi === focusable ? 0 : -1}
                aria-label={`Ouvir ${formatNoteBR(midi)}`}
                disabled={!inRange(midi)}
                onFocus={() => setFocusMidi(midi)}
                onClick={() => onPreview?.(midi)}
              >
                <span>{formatNoteBR(midi)}</span>
              </button>
            ) : (
              <span key={midi} className={keyClass(midi, 'piano-key piano-white')} aria-hidden="true">
                <span>{formatNoteBR(midi)}</span>
              </span>
            )
          ))}
        </div>

        {BLACK_KEY_OFFSETS.map((offset) => {
          const midi = window.startMidi + offset;
          const afterWhite = BLACK_KEY_AFTER_WHITE[offset] ?? 0;
          const left = `${((afterWhite + 1) / 8) * 100}%`;
          return interactive ? (
            <button
              key={midi}
              type="button"
              className={keyClass(midi, 'piano-key piano-black')}
              data-midi={midi}
              style={{ left }}
              tabIndex={midi === focusable ? 0 : -1}
              aria-label={`Ouvir ${formatNoteBR(midi)}`}
              disabled={!inRange(midi)}
              onFocus={() => setFocusMidi(midi)}
              onClick={() => onPreview?.(midi)}
            />
          ) : (
            <span
              key={midi}
              className={keyClass(midi, 'piano-key piano-black')}
              style={{ left }}
              aria-hidden="true"
            />
          );
        })}
      </div>
    </section>
  );
}
