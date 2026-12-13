import { useEffect, useRef, useState, type CSSProperties, type KeyboardEvent } from 'react';
import { formatNoteBR } from '../../domain/lesson';
import { keyboardStrip } from '../musicVisual';

interface PianoKeyboardProps {
  anchorMidi?: number;
  activeMidi?: number | null;
  nextMidi?: number | null;
  lowMidi: number;
  highMidi: number;
  interactive: boolean;
  hint?: string;
  /** Muda quando o estado da prática muda; força o auto-follow no início da contagem. */
  followToken?: string;
  onPreview?: (midi: number) => void;
}

const KEY_MIN_WIDTH = 34;

export function PianoKeyboard({
  anchorMidi, activeMidi = null, nextMidi = null, lowMidi, highMidi, interactive, hint, followToken, onPreview,
}: PianoKeyboardProps) {
  // Fora da execução o aluno pode explorar várias oitavas ao redor da lição.
  const strip = keyboardStrip(lowMidi, highMidi, 2);
  const allMidis = [...strip.whites, ...strip.blacks].sort((a, b) => a - b);
  const inRange = (midi: number) => midi >= lowMidi && midi <= highMidi;
  const available = allMidis;
  const [focusMidi, setFocusMidi] = useState(anchorMidi ?? lowMidi);
  const [canPan, setCanPan] = useState(false);
  const focusTouchedRef = useRef(false);
  const focusable = available.includes(focusMidi) ? focusMidi : available[0] ?? allMidis[0] ?? lowMidi;
  const scrollRef = useRef<HTMLDivElement>(null);
  const mountedRef = useRef(false);
  const rangeLabel = `${formatNoteBR(lowMidi)} a ${formatNoteBR(highMidi)}`;
  const baseLabel = hint ?? (interactive ? 'Toque para ouvir' : 'Acompanhe a nota');
  const label = interactive && canPan && baseLabel === 'Toque para ouvir'
    ? 'Toque para ouvir · deslize'
    : baseLabel;
  const pianoAriaLabel = activeMidi !== null
    ? `Piano, ${rangeLabel} com notas ao redor. Nota atual ${formatNoteBR(activeMidi)}${nextMidi !== null ? `, próxima ${formatNoteBR(nextMidi)}` : ''}.`
    : `Piano, ${rangeLabel} com notas ao redor. ${label}`;

  const keyClass = (midi: number, base: string) => [
    base,
    activeMidi === midi ? 'is-active' : '',
    nextMidi === midi ? 'is-next' : '',
    inRange(midi) ? '' : 'is-outside',
  ].filter(Boolean).join(' ');

  const stripStyle: CSSProperties = {
    gridTemplateColumns: `repeat(${Math.max(1, strip.whites.length)}, minmax(${KEY_MIN_WIDTH}px, 1fr))`,
    width: `max(100%, ${Math.max(1, strip.whites.length) * KEY_MIN_WIDTH}px)`,
  };

  const blackStyle = (midi: number): CSSProperties => {
    const whitesBefore = strip.whites.filter((white) => white < midi).length;
    const whiteCount = Math.max(1, strip.whites.length);
    return {
      left: `${(whitesBefore / whiteCount) * 100}%`,
      width: `${(0.58 / whiteCount) * 100}%`,
    };
  };

  useEffect(() => {
    const scroller = scrollRef.current;
    if (!scroller) return;
    const update = () => setCanPan(scroller.scrollWidth - scroller.clientWidth > 2);
    update();
    const observer = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(update) : null;
    observer?.observe(scroller);
    window.addEventListener('resize', update);
    return () => {
      observer?.disconnect();
      window.removeEventListener('resize', update);
    };
  }, [lowMidi, highMidi]);

  // Ao voltar ao piano ocioso, o tab stop acompanha a nota onde a lição parou.
  useEffect(() => {
    if (!interactive) {
      focusTouchedRef.current = false;
      return;
    }
    if (!focusTouchedRef.current && anchorMidi !== undefined) setFocusMidi(anchorMidi);
  }, [interactive, anchorMidi]);

  useEffect(() => {
    const scroller = scrollRef.current;
    if (!scroller) return;
    const targetMidi = activeMidi ?? anchorMidi;
    if (targetMidi === null || targetMidi === undefined) return;
    const key = scroller.querySelector<HTMLElement>(`[data-midi="${targetMidi}"]`);
    if (!key) return;
    const scrollerRect = scroller.getBoundingClientRect();
    const keyRect = key.getBoundingClientRect();
    const margin = Math.min(64, scrollerRect.width * 0.14);
    const left = keyRect.left - scrollerRect.left;
    const right = left + keyRect.width;
    const needsScroll = !mountedRef.current || left < margin || right > scrollerRect.width - margin;
    if (!needsScroll) return;
    const target = scroller.scrollLeft + left + keyRect.width / 2 - scrollerRect.width / 2;
    const reduceMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
    scroller.scrollTo({
      left: Math.max(0, target),
      behavior: !mountedRef.current || reduceMotion ? 'auto' : 'smooth',
    });
    mountedRef.current = true;
  }, [anchorMidi, activeMidi, followToken]);

  const moveFocus = (target: number) => {
    focusTouchedRef.current = true;
    setFocusMidi(target);
    requestAnimationFrame(() => {
      scrollRef.current
        ?.querySelector<HTMLButtonElement>(`[data-midi="${target}"]`)
        ?.focus();
    });
  };

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (!interactive) return;
    if (available.length === 0) return;
    const index = Math.max(0, available.indexOf(focusable));
    let next: number | null = null;
    if (event.key === 'ArrowRight' || event.key === 'ArrowDown') next = available[Math.min(index + 1, available.length - 1)];
    else if (event.key === 'ArrowLeft' || event.key === 'ArrowUp') next = available[Math.max(index - 1, 0)];
    else if (event.key === 'Home') next = available[0];
    else if (event.key === 'End') next = available[available.length - 1];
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
          <strong className="piano-octave">{rangeLabel}</strong>
        </div>
        <span className="piano-hint">{label}</span>
      </div>

      <div
        className={`piano-scroll ${canPan ? 'is-overflowing' : ''}`} ref={scrollRef}
        role={interactive ? 'group' : undefined}
        tabIndex={interactive ? undefined : -1}
        aria-label={interactive
          ? `Teclado de ${rangeLabel} com notas ao redor.${canPan ? ' Deslize para navegar;' : ''} use as setas para mover o foco.`
          : undefined}
        onKeyDown={onKeyDown}
      >
        <div className="piano-strip" style={stripStyle}>
          {strip.whites.map((midi) => (
            interactive ? (
              <button
                key={midi}
                type="button"
                className={keyClass(midi, 'piano-key piano-white')}
                data-midi={midi}
                tabIndex={midi === focusable ? 0 : -1}
                aria-label={`Ouvir ${formatNoteBR(midi)}${inRange(midi) ? '' : ' (fora da extensão)'}`}
                onFocus={() => {
                  focusTouchedRef.current = true;
                  setFocusMidi(midi);
                }}
                onClick={() => onPreview?.(midi)}
              >
                <span>{formatNoteBR(midi)}</span>
              </button>
            ) : (
              <span key={midi} className={keyClass(midi, 'piano-key piano-white')} data-midi={midi} aria-hidden="true">
                <span>{formatNoteBR(midi)}</span>
              </span>
            )
          ))}

          {strip.blacks.map((midi) => (
            interactive ? (
              <button
                key={midi}
                type="button"
                className={keyClass(midi, 'piano-key piano-black')}
                data-midi={midi}
                style={blackStyle(midi)}
                tabIndex={midi === focusable ? 0 : -1}
                aria-label={`Ouvir ${formatNoteBR(midi)}${inRange(midi) ? '' : ' (fora da extensão)'}`}
                onFocus={() => {
                  focusTouchedRef.current = true;
                  setFocusMidi(midi);
                }}
                onClick={() => onPreview?.(midi)}
              />
            ) : (
              <span
                key={midi}
                className={keyClass(midi, 'piano-key piano-black')}
                data-midi={midi}
                style={blackStyle(midi)}
                aria-hidden="true"
              />
            )
          ))}
        </div>
      </div>
    </section>
  );
}
