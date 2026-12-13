import { useEffect, useRef } from 'react';
import { formatNoteBR, patternLabel } from '../../domain/lesson';
import type { Clef } from '../musicVisual';
import { VocalizeStaff } from './VocalizeStaff';

interface VocalizeStaffStripProps {
  pattern: number[];
  notes: number[];
  noteBeats: number[];
  clef: Clef;
  /** BPM do exercício; define a duração visual da nota ativa. */
  bpm: number;
  /** 1-based; a volta que deve ficar centralizada. */
  displayVolta: number;
  activePatternIndex: number | null;
  nextPatternIndex: number | null;
  idleFirst: boolean;
  title: string;
  /** Muda quando o estado da prática muda; recentraliza a volta atual. */
  followToken?: string;
  /** Fora da execução, as notas da volta atual tocam o som ao serem clicadas. */
  interactive?: boolean;
  onPreview?: (midi: number) => void;
}

/** Quantas voltas renderizar de cada lado antes de virtualizar a partitura. */
const MAX_RENDERED_VOLTAS = 40;

export function VocalizeStaffStrip({
  pattern, notes, noteBeats, clef, bpm, displayVolta, activePatternIndex, nextPatternIndex, idleFirst, title, followToken,
  interactive = false, onPreview,
}: VocalizeStaffStripProps) {
  const patternLength = Math.max(1, pattern.length);
  const totalVoltas = Math.max(1, Math.ceil(notes.length / patternLength));
  const current = Math.min(Math.max(displayVolta, 1), totalVoltas);
  const bases = Array.from({ length: totalVoltas }, (_, index) => (
    notes[index * patternLength] - pattern[0]
  ));
  const voltaNumbers = totalVoltas <= MAX_RENDERED_VOLTAS
    ? Array.from({ length: totalVoltas }, (_, index) => index + 1)
    : [current - 1, current, current + 1].filter((volta) => volta >= 1 && volta <= totalVoltas);
  const scrollRef = useRef<HTMLDivElement>(null);
  const initialRef = useRef(true);

  useEffect(() => {
    const scroller = scrollRef.current;
    if (!scroller) return;
    const segment = scroller.querySelector<HTMLElement>(`[data-volta="${current}"]`);
    if (!segment) return;
    const scrollerRect = scroller.getBoundingClientRect();
    const segmentRect = segment.getBoundingClientRect();
    const target = scroller.scrollLeft
      + (segmentRect.left - scrollerRect.left)
      + segmentRect.width / 2
      - scroller.clientWidth / 2;
    const reduceMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
    scroller.scrollTo({
      left: Math.max(0, target),
      behavior: initialRef.current || reduceMotion ? 'auto' : 'smooth',
    });
    initialRef.current = false;
  }, [current, followToken]);

  return (
    <div className="staff-viewport">
      <span className="staff-base-label" key={current}>base {formatNoteBR(bases[current - 1])}</span>
      {interactive && <span className="staff-tap-hint">toque nas notas</span>}
      <div
        className="staff-scroll" ref={scrollRef} role="group"
        aria-label={`Partitura, volta ${current} de ${totalVoltas}.${totalVoltas > 1 ? ' Deslize para ver as voltas vizinhas.' : ''}`}
      >
        <div className="staff-spacer" aria-hidden="true" />
        {voltaNumbers.map((volta) => {
          const isCurrent = volta === current;
          return (
            <div
              key={volta}
              className={`staff-volta-seg ${isCurrent ? 'is-current' : 'is-neighbor'}`}
              data-volta={volta}
              aria-hidden={isCurrent ? undefined : true}
            >
              <VocalizeStaff
                pattern={pattern}
                baseMidi={bases[volta - 1]}
                clef={clef}
                bpm={bpm}
                activePatternIndex={isCurrent ? activePatternIndex : null}
                nextPatternIndex={isCurrent ? nextPatternIndex : null}
                noteBeats={noteBeats}
                idleFirst={isCurrent && idleFirst}
                compactLeading={volta === current + 1}
                interactive={isCurrent && interactive}
                onPreview={isCurrent ? onPreview : undefined}
                title={`${title} — volta ${volta}`}
                description={`Volta ${volta} de ${totalVoltas}, padrão ${patternLabel(pattern)}, uma volta a partir de ${formatNoteBR(bases[volta - 1])}.`}
              />
            </div>
          );
        })}
        <div className="staff-spacer" aria-hidden="true" />
      </div>
    </div>
  );
}
