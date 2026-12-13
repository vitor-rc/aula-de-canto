import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { nearestRoot } from '../audio/piano';
import { VocalizePlayer } from '../audio/scheduler';
import {
  buildPlaybackPlan, expandBlockPlan, getBaseRange, getNoteBeats, getSoundingRange, planDurationSeconds,
  type PlaybackPlan,
} from '../audio/vocalize';
import { catalogById, type CatalogExercise } from '../content/catalog';
import {
  decodeLesson,
  formatNoteBR,
  patternLabel,
  shortHash,
  type Lesson,
  type TextBlock,
  type VocalizeBlock,
} from '../domain/lesson';
import {
  ArrowRightIcon, CheckIcon, ChevronLeftIcon, ChevronRightIcon, InfoIcon,
  PlayIcon, RepeatIcon, StopIcon, VolumeIcon,
} from './components/icons';
import { PianoKeyboard } from './components/PianoKeyboard';
import { VocalizeStaffStrip } from './components/VocalizeStaffStrip';
import { clefForNotes, degreeForOffset, voltaInfo } from './musicVisual';

type Phase = 'idle' | 'count-in' | 'playing' | 'ended' | 'interrupted';

interface ActiveNote {
  blockId: string;
  index: number; // -1 durante a contagem preparatória
  /** Índice da última nota; a passagem entre voltas não tem nota ativa. */
  gap?: boolean;
  countInBeat?: number;
  countInTotal?: number;
}

function loadDone(progressKey: string): Record<string, boolean> {
  try {
    const parsed: unknown = JSON.parse(localStorage.getItem(progressKey) ?? '{}');
    if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) return {};
    return Object.fromEntries(Object.entries(parsed).filter((entry): entry is [string, boolean] => typeof entry[1] === 'boolean'));
  } catch {
    return {};
  }
}

function blockCategory(block: TextBlock | VocalizeBlock): string {
  if (block.type === 'text') return catalogById(block.exerciseId)?.category ?? 'Leitura / respiração';
  return 'Vocalize';
}

function blockDetail(block: TextBlock | VocalizeBlock): string | null {
  if (block.type === 'vocalize') return `${patternLabel(block.pattern)} · ${block.bpm} BPM`;
  return null;
}

function PracticeHeader({
  title, subtitle, index, total, onBack, volume,
}: {
  title: string;
  subtitle?: string;
  index: number;
  total: number;
  onBack: () => void;
  volume?: { value: number; onChange: (value: number) => void };
}) {
  return (
    <header className="practice-header">
      <button type="button" className="icon-btn" onClick={onBack} aria-label="Voltar para a visão geral">
        <ChevronLeftIcon />
      </button>
      <div className="practice-heading">
        <p className="eyebrow">Exercício {index} de {total}</p>
        <h1 className="practice-title" tabIndex={-1}>{title}</h1>
        {subtitle && <p className="practice-subtitle">{subtitle}</p>}
      </div>
      {volume && (
        <details className="volume-menu">
          <summary className="icon-btn" aria-label={`Volume do guia: ${Math.round(volume.value * 100)}%`}>
            <VolumeIcon />
          </summary>
          <div className="volume-popover">
            <label className="volume-label">
              <span>Volume do guia <span className="volume-value">{Math.round(volume.value * 100)}%</span></span>
              <input
                type="range" min={0} max={1} step={0.05} value={volume.value}
                onChange={(event) => volume.onChange(Number(event.target.value))}
              />
            </label>
          </div>
        </details>
      )}
    </header>
  );
}

function DoneToggle({ done, onDone }: { done: boolean; onDone: () => void }) {
  return (
    <button
      type="button" className={`btn ghost footer-done ${done ? 'is-on' : ''}`}
      aria-pressed={done} onClick={onDone}
    >
      <CheckIcon />
      {done ? 'Feito' : 'Marcar feito'}
    </button>
  );
}

function Footer({
  phase, primaryLabel, primaryIcon, primaryDisabled, onPrimary,
  done, onDone, nextLabel, onNext, textOnly = false, onRepeat,
}: {
  phase?: Phase;
  primaryLabel?: string;
  primaryIcon?: ReactNode;
  primaryDisabled?: boolean;
  onPrimary?: () => void;
  done: boolean;
  onDone: () => void;
  nextLabel: string;
  onNext: () => void;
  textOnly?: boolean;
  onRepeat?: () => void;
}) {
  const primaryTone = phase === 'ended'
    ? 'is-accent'
    : phase === 'playing' || phase === 'count-in' ? 'is-stop' : '';

  if (textOnly) {
    return (
      <footer className="practice-footer is-text">
        <div className="practice-footer-inner">
          <DoneToggle done={done} onDone={onDone} />
          <button type="button" className="btn footer-main" onClick={onNext}>
            {nextLabel}
            <ChevronRightIcon />
          </button>
        </div>
      </footer>
    );
  }

  return (
    <footer className={`practice-footer ${phase ? `is-${phase}` : ''}`}>
      <div className="practice-footer-inner">
        <button
          type="button" className={`btn footer-main ${primaryTone}`}
          disabled={primaryDisabled}
          onClick={onPrimary}
        >
          {primaryIcon}
          {primaryLabel}
        </button>
        <div className="footer-side">
          {onRepeat && (
            <button type="button" className="btn ghost footer-side-btn" onClick={onRepeat}>
              <RepeatIcon />
              Repetir
            </button>
          )}
          <DoneToggle done={done} onDone={onDone} />
          {!onRepeat && (
            <button type="button" className="btn ghost footer-next" onClick={onNext}>
              {nextLabel}
              <ChevronRightIcon />
            </button>
          )}
        </div>
      </div>
    </footer>
  );
}

export function LessonOverview({
  lesson, done, onOpen,
}: {
  lesson: Lesson;
  done: Record<string, boolean>;
  onOpen: (id: string) => void;
}) {
  const doneCount = lesson.blocks.filter((block) => done[block.id]).length;
  const allDone = lesson.blocks.length > 0 && doneCount === lesson.blocks.length;
  const next = lesson.blocks.find((block) => !done[block.id]) ?? lesson.blocks[0];
  const nextIndex = next ? lesson.blocks.indexOf(next) : -1;

  if (lesson.blocks.length === 0) {
    return (
      <div className="player-screen overview-screen">
        <header className="overview-header">
          <a className="icon-btn" href="#/" aria-label="Voltar ao início"><ChevronLeftIcon /></a>
          <div className="overview-heading">
            <p className="eyebrow">Sua lição de canto</p>
            <h1 className="overview-title" tabIndex={-1}>{lesson.title}</h1>
          </div>
        </header>
        <main className="overview-main">
          <section className="empty-card">
            <p className="eyebrow">Lição vazia</p>
            <h2>Nada por aqui ainda</h2>
            <p className="muted">Esta lição ainda não tem exercícios. Peça um link novo ao seu professor.</p>
            <a className="btn ghost" href="#/">Voltar ao início</a>
          </section>
        </main>
      </div>
    );
  }

  const row = (block: TextBlock | VocalizeBlock, index: number) => {
    const detail = blockDetail(block);
    const isDone = Boolean(done[block.id]);
    return (
      <button
        key={block.id} type="button"
        className={`lesson-row ${isDone ? 'is-done' : ''}`}
        data-block-id={block.id}
        onClick={() => onOpen(block.id)}
      >
        <span className={`row-number ${isDone ? 'is-done' : ''}`}>
          {isDone ? <CheckIcon size={15} /> : index + 1}
        </span>
        <span className="row-copy">
          <strong>{block.title}</strong>
          <span className="row-meta">
            <span className="row-category">{blockCategory(block)}</span>
            {detail && <span className="row-detail">{detail}</span>}
          </span>
        </span>
        <span className="row-tail" aria-hidden="true">
          <ChevronRightIcon className="row-chevron" />
        </span>
        <span className="sr-only">{isDone ? 'Feito' : 'Não feito'}</span>
      </button>
    );
  };

  const pct = Math.round((doneCount / lesson.blocks.length) * 100);

  return (
    <div className="player-screen overview-screen">
      <header className="overview-header">
        <a className="icon-btn" href="#/" aria-label="Voltar ao início"><ChevronLeftIcon /></a>
        <div className="overview-heading">
          <p className="eyebrow">Sua lição de canto</p>
          <h1 className="overview-title" tabIndex={-1}>{lesson.title}</h1>
          {lesson.student && <p className="student-name">Para {lesson.student}</p>}
        </div>
      </header>

      <main className="overview-main">
        <div className="overview-progress">
          <div
            className="segmented-progress" role="progressbar"
            aria-label={`${doneCount} de ${lesson.blocks.length} exercícios feitos`}
            aria-valuemin={0} aria-valuemax={lesson.blocks.length} aria-valuenow={doneCount}
          >
            {lesson.blocks.map((block) => (
              <span key={block.id} className={done[block.id] ? 'is-done' : ''} />
            ))}
          </div>
          <p className="segmented-caption">
            <span>{doneCount} de {lesson.blocks.length} feitos</span>
            <span className={allDone ? 'is-complete' : ''}>{allDone ? 'Lição concluída' : `${pct}%`}</span>
          </p>
        </div>

        <button
          type="button" className={`continue-btn ${allDone ? 'is-complete' : ''}`}
          onClick={() => onOpen(next.id)}
        >
          <span className="continue-copy">
            <span className="continue-kicker">{allDone ? 'Tudo feito' : 'Continuar'}</span>
            <strong>{allDone ? 'Revisar do início' : next.title}</strong>
            {allDone ? (
              <span className="continue-meta">Você concluiu todos os exercícios.</span>
            ) : (
              <span className="continue-meta">
                {nextIndex + 1} de {lesson.blocks.length} · {blockCategory(next)}
              </span>
            )}
          </span>
          <span className="continue-icon" aria-hidden="true">
            {allDone ? <RepeatIcon /> : <ArrowRightIcon />}
          </span>
        </button>

        <div className="lesson-list">
          {lesson.blocks.map((block, index) => row(block, index))}
        </div>

        <p className="overview-note">Seu progresso fica salvo só neste aparelho.</p>
      </main>
    </div>
  );
}

function VoltaRail({
  notes, pattern, curIndex, inGap, phase,
}: {
  notes: number[];
  pattern: number[];
  curIndex: number;
  inGap: boolean;
  phase: Phase;
}) {
  if (notes.length === 0) return null;
  const perVolta = Math.max(1, pattern.length);
  const totalVoltas = Math.max(1, Math.ceil(notes.length / perVolta));
  const playedNotes = phase === 'ended' ? notes.length : inGap ? curIndex + 1 : Math.max(curIndex + 1, 0);
  const voltaIndex = phase === 'ended'
    ? totalVoltas
    : Math.min(totalVoltas, Math.floor(Math.max(playedNotes - 1, 0) / perVolta) + 1);
  const segmented = totalVoltas <= 24;
  const overall = notes.length === 0 ? 0 : playedNotes / notes.length;

  return (
    <div className={`practice-rail ${segmented ? 'is-segmented' : ''}`}>
      {segmented ? (
        <div
          className="volta-segments" role="progressbar"
          aria-label={`Volta ${voltaIndex} de ${totalVoltas}`}
          aria-valuemin={0} aria-valuemax={totalVoltas} aria-valuenow={voltaIndex}
        >
          {Array.from({ length: totalVoltas }, (_, index) => {
            const state = phase === 'ended' || index + 1 < voltaIndex
              ? 'is-done'
              : index + 1 === voltaIndex ? 'is-current' : '';
            return (
              <span key={index} className={`volta-seg ${state}`}>
                <i />
              </span>
            );
          })}
        </div>
      ) : (
        <div
          className="progress-fine" role="progressbar"
          aria-label="Progresso do vocalize"
          aria-valuemin={0} aria-valuemax={notes.length} aria-valuenow={playedNotes}
        >
          <div style={{ transform: `scaleX(${Math.max(overall, overall > 0 ? 0.008 : 0)})` }} />
        </div>
      )}
      <p className="practice-rail-caption">
        <span>
          {inGap
            ? `a seguir · volta ${Math.min(totalVoltas, voltaIndex + 1)} de ${totalVoltas}`
            : `volta ${voltaIndex} de ${totalVoltas}`}
        </span>
        <span>
          {phase === 'ended'
            ? 'concluído'
            : phase === 'idle'
              ? 'pronto'
              : phase === 'count-in'
                ? 'preparando'
                : phase === 'interrupted'
                  ? 'pausado'
                  : inGap
                    ? 'respire'
                    : `nota ${Math.min(Math.max(playedNotes, 1), notes.length)} de ${notes.length}`}
        </span>
      </p>
    </div>
  );
}

export function VocalizePractice({
  block, notes, index, total, done, phase, countdown, curIndex, inGap,
  pianoState, pianoLoaded, pianoTotal, volume, lowMidi, highMidi, baseLowMidi, baseHighMidi, error,
  onBack, onPlay, onStop, onDone, onNext, onPreview, onVolume,
}: {
  block: VocalizeBlock;
  notes: number[];
  index: number;
  total: number;
  done: boolean;
  phase: Phase;
  countdown: number | null;
  curIndex: number;
  inGap: boolean;
  pianoState: 'loading' | 'piano' | 'synth';
  pianoLoaded: number;
  pianoTotal: number;
  volume: number;
  lowMidi: number;
  highMidi: number;
  baseLowMidi: number;
  baseHighMidi: number;
  error: string | null;
  onBack: () => void;
  onPlay: () => void;
  onStop: () => void;
  onDone: () => void;
  onNext: () => void;
  onPreview: (midi: number) => void;
  onVolume: (value: number) => void;
}) {
  const pattern = block.pattern;
  const clef = clefForNotes(notes);
  const [previewMidi, setPreviewMidi] = useState<number | null>(null);
  const previewTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => () => {
    if (previewTimerRef.current) clearTimeout(previewTimerRef.current);
    previewTimerRef.current = null;
  }, []);

  const handlePreview = (midi: number) => {
    onPreview(midi);
    setPreviewMidi(midi);
    if (previewTimerRef.current) clearTimeout(previewTimerRef.current);
    previewTimerRef.current = setTimeout(() => {
      setPreviewMidi(null);
      previewTimerRef.current = null;
    }, 460);
  };

  const activeIndex = phase === 'playing' && curIndex >= 0 && !inGap
    ? Math.min(curIndex, notes.length - 1)
    : null;
  const info = voltaInfo(notes, pattern, activeIndex ?? curIndex ?? 0);
  const currentMidi = phase === 'playing' && activeIndex !== null
    ? notes[activeIndex]
    : phase === 'idle' || (phase === 'playing' && curIndex < 0) ? notes[0] : null;
  const currentDegree = currentMidi !== null
    ? degreeForOffset(pattern[info.patternIndex] ?? 0) : null;
  const nextIndex = activeIndex !== null && activeIndex + 1 < notes.length
    ? activeIndex + 1
    : inGap && curIndex + 1 < notes.length ? curIndex + 1 : null;
  const nextMidi = nextIndex !== null ? notes[nextIndex] : null;
  const patternLength = Math.max(1, pattern.length);
  const totalVoltas = Math.max(1, Math.ceil(notes.length / patternLength));
  const staffNext = nextIndex !== null && nextIndex % patternLength !== 0 ? nextIndex % patternLength : null;
  // Na passagem, a pauta já mostra a próxima volta; no fim, mantém a última.
  const displayVolta = phase === 'ended'
    ? totalVoltas
    : inGap
      ? Math.min(totalVoltas, Math.floor((curIndex + 1) / patternLength) + 1)
      : phase === 'interrupted'
        ? Math.min(totalVoltas, Math.floor(Math.max(curIndex, 0) / patternLength) + 1)
        : activeIndex !== null
          ? Math.min(totalVoltas, Math.floor(activeIndex / patternLength) + 1)
          : 1;
  const keyboardAnchor = phase === 'playing' && activeIndex !== null
    ? notes[activeIndex]
    : inGap ? nextMidi ?? notes[curIndex] ?? notes[0]
      : phase === 'ended' ? notes[notes.length - 1]
        : phase === 'interrupted' && curIndex >= 0 ? notes[curIndex] : notes[0];
  const previewVoltaStart = (displayVolta - 1) * patternLength;
  const previewIndexInVolta = previewMidi !== null
    ? notes.slice(previewVoltaStart, previewVoltaStart + patternLength).indexOf(previewMidi)
    : -1;
  const previewDegree = previewIndexInVolta >= 0 ? degreeForOffset(pattern[previewIndexInVolta]) : null;
  const cardMidi = previewMidi ?? currentMidi;
  const cardDegree = previewMidi !== null ? previewDegree : currentDegree;
  const keyboardInteractive = phase === 'idle' || phase === 'ended' || phase === 'interrupted';
  const noteBeats = getNoteBeats(block);
  const duration = planDurationSeconds(
    buildPlaybackPlan({
      notes,
      pattern,
      noteBeats,
      gapBeats: block.voltaGapBeats ?? 0,
      gapChord: block.voltaGapChord ?? false,
      gapChordHits: block.voltaGapChordHits ?? 1,
    }),
    block.bpm,
    block.countInBeats,
  );
  const rangesDiffer = baseLowMidi !== lowMidi || baseHighMidi !== highMidi;
  const prepDegree = pattern[0] !== undefined ? degreeForOffset(pattern[0]) : null;

  const playing = phase === 'playing' || phase === 'count-in';
  const primaryLabel = pianoState === 'loading'
    ? 'Preparando piano…'
    : playing ? 'Parar'
      : phase === 'ended' ? (index < total ? 'Próximo exercício' : 'Concluir lição')
        : phase === 'interrupted' ? 'Recomeçar' : 'Ouvir e cantar';
  const primaryIcon = playing
    ? <StopIcon /> : phase === 'ended' ? <ChevronRightIcon /> : phase === 'interrupted' ? <RepeatIcon /> : <PlayIcon />;
  const primaryAction = playing ? onStop : phase === 'ended' ? onNext : onPlay;
  const nextLabel = index < total ? 'Próximo' : 'Concluir lição';
  const titleLower = block.title.trim().toLocaleLowerCase('pt-BR');
  const cue = block.exercise?.trim();
  const cueLower = cue?.toLocaleLowerCase('pt-BR') ?? '';
  const showCue = Boolean(cue && !titleLower.includes(cueLower) && !cueLower.includes(titleLower));
  const keyboardHint = phase === 'count-in'
    ? 'Prepare-se'
    : phase === 'playing' && inGap
      ? `Próxima: ${nextMidi !== null ? formatNoteBR(nextMidi) : '—'}`
      : keyboardInteractive ? 'Toque para ouvir' : 'Acompanhe a nota';

  return (
    <div className="player-screen practice-screen">
      <PracticeHeader
        title={block.title} subtitle={showCue ? cue : undefined}
        index={index} total={total} onBack={onBack}
        volume={{ value: volume, onChange: onVolume }}
      />

      <main className="practice-main">
        <div className="practice-body">
          <div className="practice-chips">
            <span className="chip chip-pattern">{patternLabel(pattern)}</span>
            <span className="chip">{formatNoteBR(lowMidi)} → {formatNoteBR(highMidi)}</span>
            <span className="chip">{block.bpm} BPM</span>
          </div>
          <p className="practice-submeta">
            <span>≈{Math.round(duration)} s</span>
            {rangesDiffer && <span>bases {formatNoteBR(baseLowMidi)}–{formatNoteBR(baseHighMidi)}</span>}
          </p>
          {pianoState === 'loading' && (
            <p className="piano-status" role="status">Preparando piano… {pianoLoaded}/{pianoTotal}</p>
          )}
          {pianoState === 'synth' && (
            <p className="piano-status" role="status">Piano indisponível; usando som sintetizado.</p>
          )}
          {error && <p className="practice-error"><InfoIcon /> {error}</p>}
          {phase === 'interrupted' && (
            <div className="interrupted-banner" role="status">
              <InfoIcon />
              <span>Pausado porque você saiu do app.</span>
              <button type="button" className="text-action" onClick={onPlay}>Recomeçar</button>
            </div>
          )}

          <div className="practice-grid">
            <section className={`staff-card ${phase === 'count-in' ? 'is-counting' : ''}`}>
              {notes.length > 0 && <VocalizeStaffStrip
                pattern={pattern}
                notes={notes}
                noteBeats={noteBeats}
                clef={clef}
                bpm={block.bpm}
                displayVolta={displayVolta}
                activePatternIndex={phase === 'playing' && !inGap && activeIndex !== null ? info.patternIndex : null}
                nextPatternIndex={inGap ? 0 : staffNext}
                idleFirst={phase === 'idle'}
                title={`Partitura de ${block.title}`}
                followToken={phase}
                interactive={keyboardInteractive}
                onPreview={handlePreview}
              />}
              {phase === 'count-in' && (
                <div className="count-in-overlay" aria-hidden="true">
                  <span className="count-in-kicker">Prepare-se</span>
                  <span className="count-in-disc">
                    {countdown !== null && <span key={countdown} className="count-in-number">{countdown}</span>}
                    <span className="count-in-ring" />
                  </span>
                </div>
              )}
            </section>

            <div className="practice-transport">
              <div className="practice-note">
                {phase === 'count-in' ? (
                  <div className="now-card is-prep">
                    <div className="now-main">
                      <span className="now-name is-small">
                        Entra em {notes[0] !== undefined ? formatNoteBR(notes[0]) : '—'}
                      </span>
                      {prepDegree && <span className="degree-badge">grau {prepDegree}</span>}
                    </div>
                    <span className="now-sub">A primeira nota entra depois do “1”.</span>
                  </div>
                ) : phase === 'playing' && inGap ? (
                  <div className="now-card is-breath">
                    <span className="now-name">Respire</span>
                    <span className="now-sub">
                      prepare a próxima volta
                      {nextMidi !== null && <> · <strong>{formatNoteBR(nextMidi)}</strong></>}
                    </span>
                  </div>
                ) : phase === 'ended' ? (
                  <div className="now-card is-done">
                    <span className="now-check"><CheckIcon size={20} /></span>
                    <div className="now-done-copy">
                      <strong>Muito bem!</strong>
                      <span>Exercício concluído.</span>
                    </div>
                  </div>
                ) : phase === 'interrupted' ? (
                  <div className="now-card is-muted">
                    <span className="now-name is-small">Pausado</span>
                    <span className="now-sub">Use Recomeçar quando estiver pronto.</span>
                  </div>
                ) : (
                  <div className="now-card">
                    <div className="now-main">
                      <span className="now-name" key={cardMidi ?? 'idle'}>
                        {cardMidi !== null ? formatNoteBR(cardMidi) : '—'}
                      </span>
                      {cardDegree && <span className="degree-badge">grau {cardDegree}</span>}
                    </div>
                  </div>
                )}
              </div>

              <VoltaRail
                notes={notes} pattern={pattern} curIndex={activeIndex ?? curIndex}
                inGap={inGap} phase={phase}
              />
            </div>

            <div className="practice-right">
              <PianoKeyboard
                anchorMidi={keyboardAnchor}
                activeMidi={phase === 'playing' && activeIndex !== null ? notes[activeIndex] : previewMidi}
                nextMidi={phase === 'playing' ? nextMidi : phase === 'idle' && previewMidi === null ? notes[0] : null}
                lowMidi={lowMidi}
                highMidi={highMidi}
                interactive={keyboardInteractive}
                hint={keyboardHint}
                followToken={phase}
                onPreview={handlePreview}
              />
            </div>
          </div>
        </div>
      </main>

      <Footer
        phase={phase} primaryLabel={primaryLabel} primaryIcon={primaryIcon}
        primaryDisabled={pianoState === 'loading' || notes.length === 0} onPrimary={primaryAction}
        done={done} onDone={onDone} nextLabel={nextLabel} onNext={onNext}
        onRepeat={phase === 'ended' ? onPlay : undefined}
      />
    </div>
  );
}

export function TextPractice({
  block, index, total, done, onBack, onDone, onNext,
}: {
  block: TextBlock;
  index: number;
  total: number;
  done: boolean;
  onBack: () => void;
  onDone: () => void;
  onNext: () => void;
}) {
  const catalog: CatalogExercise | undefined = catalogById(block.exerciseId);
  return (
    <div className="player-screen practice-screen text-practice-screen">
      <PracticeHeader title={block.title} index={index} total={total} onBack={onBack} />
      <main className="practice-main">
        <div className="practice-body">
          <div className="practice-chips">
            <span className="chip chip-pattern">{catalog?.category ?? 'Leitura / respiração'}</span>
          </div>
          <article className="text-practice-card">
            <p className="text-instruction">{block.instruction}</p>
            {catalog && catalog.instruction !== block.instruction && (
              <p className="catalog-note"><span>Do catálogo</span>{catalog.instruction}</p>
            )}
            {catalog && (
              <ol className="text-steps">
                {catalog.steps.map((step) => <li key={step}>{step}</li>)}
              </ol>
            )}
            {catalog?.caution && <p className="text-caution"><InfoIcon /> {catalog.caution}</p>}
          </article>
        </div>
      </main>
      <Footer
        textOnly done={done} onDone={onDone}
        nextLabel={index < total ? 'Próximo' : 'Concluir lição'} onNext={onNext}
      />
    </div>
  );
}

export function Player({ payload }: { payload: string }) {
  const decoded = useMemo(() => {
    try { return { lesson: decodeLesson(payload), error: null as string | null }; }
    catch (e) { return { lesson: null as Lesson | null, error: e instanceof Error ? e.message : 'Link inválido.' }; }
  }, [payload]);

  const planById = useMemo(() => {
    const map = new Map<string, { plan: PlaybackPlan | null; error: string | null }>();
    if (decoded.lesson) {
      for (const block of decoded.lesson.blocks) {
        if (block.type !== 'vocalize') continue;
        try { map.set(block.id, { plan: expandBlockPlan(block), error: null }); }
        catch (e) { map.set(block.id, { plan: null, error: e instanceof Error ? e.message : 'Exercício inválido.' }); }
      }
    }
    return map;
  }, [decoded.lesson]);

  const requiredRoots = useMemo(() => {
    const roots = new Set<number>();
    for (const info of planById.values()) {
      for (const event of info.plan?.events ?? []) {
        const midis = event.kind === 'note' ? [event.midi] : event.chords.flat();
        for (const midi of midis) roots.add(nearestRoot(midi));
      }
    }
    return [...roots].sort((a, b) => a - b);
  }, [planById]);

  // O progresso pertence ao conteúdo, não aos bytes do link: regenerar o mesmo
  // payload (ex.: outra compressão) não pode apagar os "feito" do aluno.
  const progressKey = useMemo(
    () => `canto:progress:${shortHash(decoded.lesson ? JSON.stringify(decoded.lesson) : payload)}`,
    [decoded.lesson, payload],
  );
  const legacyProgressKey = useMemo(() => `canto:progress:${shortHash(payload)}`, [payload]);
  const [done, setDone] = useState<Record<string, boolean>>(() => {
    const current = loadDone(progressKey);
    if (Object.keys(current).length > 0) return current;
    return legacyProgressKey === progressKey ? current : loadDone(legacyProgressKey);
  });
  const [active, setActive] = useState<ActiveNote | null>(null);
  const [announce, setAnnounce] = useState('');
  const [audioError, setAudioError] = useState<string | null>(null);
  const [volume, setVolume] = useState(0.8);
  const [pianoState, setPianoState] = useState<'loading' | 'piano' | 'synth'>(
    requiredRoots.length === 0 ? 'piano' : 'loading',
  );
  const [pianoLoaded, setPianoLoaded] = useState(0);
  const [player] = useState(() => new VocalizePlayer());
  const screenSwapRef = useRef<HTMLDivElement>(null);
  const shouldFocusScreenRef = useRef(false);
  const lastOpenedIdRef = useRef<string | null>(null);
  const [screen, setScreen] = useState<'overview' | 'practice'>('overview');
  const [navDir, setNavDir] = useState<'forward' | 'back'>('forward');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [practiceEnded, setPracticeEnded] = useState(false);
  const [practiceInterrupted, setPracticeInterrupted] = useState(false);
  const [pausedAt, setPausedAt] = useState(-1);
  const lastNoteIndexRef = useRef(-1);

  useEffect(() => {
    try { localStorage.setItem(progressKey, JSON.stringify(done)); }
    catch { /* modo privado/quota: progresso segue só em memória */ }
  }, [done, progressKey]);

  useEffect(() => () => {
    player.dispose();
  }, [player]);

  useEffect(() => {
    if (!decoded.lesson || requiredRoots.length === 0) return;

    let cancelled = false;
    player.preloadPiano(requiredRoots, (progress) => {
      if (!cancelled) setPianoLoaded(progress.loaded);
    }).then((result) => {
      if (!cancelled) setPianoState(result.failed.length === 0 ? 'piano' : 'synth');
    }).catch(() => {
      if (!cancelled) setPianoState('synth');
    });

    return () => { cancelled = true; };
  }, [decoded.lesson, player, requiredRoots]);

  useEffect(() => {
    window.scrollTo(0, 0);
  }, [screen, selectedId]);

  useEffect(() => {
    if (!shouldFocusScreenRef.current) return;
    shouldFocusScreenRef.current = false;
    const root = screenSwapRef.current;
    if (!root) return;
    const row = screen === 'overview' && lastOpenedIdRef.current
      ? [...root.querySelectorAll<HTMLElement>('[data-block-id]')]
        .find((element) => element.dataset.blockId === lastOpenedIdRef.current)
      : null;
    const target = row ?? root.querySelector<HTMLElement>('h1');
    target?.focus();
  }, [screen, selectedId]);

  if (decoded.error || !decoded.lesson) {
    return (
      <main className="page">
        <div className="card error-card">
          <p className="eyebrow">Link inválido</p>
          <h1>Não consegui abrir esta lição</h1>
          <p>{decoded.error}</p>
          <p className="muted">Confira se copiou o link inteiro (ele é longo) e tente de novo — ou peça um link novo ao seu professor.</p>
          <a className="btn" href="#/">Voltar ao início</a>
        </div>
      </main>
    );
  }

  const lesson = decoded.lesson;
  const selected = selectedId ? lesson.blocks.find((block) => block.id === selectedId) : null;
  const selectedIndex = selected ? lesson.blocks.findIndex((block) => block.id === selected.id) : -1;
  const selectedInfo = selected?.type === 'vocalize' ? planById.get(selected.id) : null;
  const selectedNotes = selectedInfo?.plan?.notes ?? [];

  const resetPracticeFlags = () => {
    setPracticeEnded(false);
    setPracticeInterrupted(false);
    setPausedAt(-1);
    lastNoteIndexRef.current = -1;
  };

  const stopPlayback = () => {
    player.stop();
    setActive(null);
    resetPracticeFlags();
  };

  const openOverview = () => {
    stopPlayback();
    shouldFocusScreenRef.current = true;
    setNavDir('back');
    setScreen('overview');
    setSelectedId(null);
    setAudioError(null);
    setAnnounce('Visão geral da lição.');
  };

  const openPractice = (id: string) => {
    stopPlayback();
    lastOpenedIdRef.current = id;
    shouldFocusScreenRef.current = true;
    setNavDir('forward');
    setSelectedId(id);
    setScreen('practice');
    setAudioError(null);
    const block = lesson.blocks.find((item) => item.id === id);
    if (block) {
      setAnnounce(`Exercício ${lesson.blocks.indexOf(block) + 1} de ${lesson.blocks.length}: ${block.title}.`);
    }
  };

  const goNext = () => {
    if (!selected) return;
    const next = lesson.blocks[selectedIndex + 1];
    if (next) openPractice(next.id);
    else openOverview();
  };

  const handleStop = (block: VocalizeBlock) => {
    player.stop();
    setActive(null);
    resetPracticeFlags();
    setAnnounce(`Parou ${block.title}.`);
  };

  const handlePlay = (block: VocalizeBlock) => {
    if (pianoState === 'loading') return;
    if (active?.blockId === block.id) {
      handleStop(block);
      return;
    }
    const info = planById.get(block.id);
    if (!info?.plan || info.error) return;
    stopPlayback();
    setAudioError(null);
    setActive({
      blockId: block.id, index: -1,
      countInBeat: block.countInBeats > 0 ? block.countInBeats : 0,
      countInTotal: block.countInBeats,
    });
    setAnnounce(block.countInBeats > 0 ? `Prepare-se para ${block.title}.` : `Tocando ${block.title}.`);
    try {
      player.playPlan(info.plan, block.bpm, {
        onCountIn: (countdown, total) => setActive({
          blockId: block.id, index: -1, countInBeat: countdown, countInTotal: total,
        }),
        onNote: (index) => {
          lastNoteIndexRef.current = index;
          setActive({ blockId: block.id, index });
        },
        onGap: (afterNoteIndex) => {
          lastNoteIndexRef.current = afterNoteIndex;
          setActive({ blockId: block.id, index: afterNoteIndex, gap: true });
          const nextMidi = info.plan?.notes[afterNoteIndex + 1];
          const patternLength = Math.max(1, block.pattern.length);
          const totalVoltas = Math.max(1, Math.ceil((info.plan?.notes.length ?? 0) / patternLength));
          const volta = Math.min(totalVoltas, Math.floor((afterNoteIndex + 1) / patternLength) + 1);
          setAnnounce(nextMidi === undefined
            ? 'Respire para terminar.'
            : `Respire. Próxima nota ${formatNoteBR(nextMidi)}. Volta ${volta} de ${totalVoltas}.`);
        },
        onEnd: () => {
          setActive(null);
          setPracticeEnded(true);
          setPracticeInterrupted(false);
          setDone((current) => (current[block.id] ? current : { ...current, [block.id]: true }));
          setAnnounce(`Terminou ${block.title}.`);
        },
        onInterrupt: () => {
          setActive(null);
          setPausedAt(lastNoteIndexRef.current);
          setPracticeInterrupted(true);
          setPracticeEnded(false);
          setAnnounce(`${block.title} foi interrompido.`);
        },
        onError: (message) => {
          setActive(null);
          setPracticeEnded(false);
          setPracticeInterrupted(false);
          setAnnounce(`Não foi possível tocar ${block.title}.`);
          setAudioError(`${message} Verifique o volume/chave de silencioso, tente outro navegador ou toque em ouvir de novo.`);
        },
      }, block.countInBeats);
    } catch (e) {
      setActive(null);
      setPracticeEnded(false);
      setPracticeInterrupted(false);
      setAnnounce(`Não foi possível tocar ${block.title}.`);
      setAudioError(e instanceof Error ? e.message : 'Não foi possível tocar o exercício.');
    }
  };

  const toggleDone = (id: string) => setDone((current) => ({ ...current, [id]: !current[id] }));

  let content: ReactNode;
  if (screen === 'practice' && selected) {
    if (selected.type === 'text') {
      content = (
        <TextPractice
          block={selected} index={selectedIndex + 1} total={lesson.blocks.length}
          done={Boolean(done[selected.id])} onBack={openOverview}
          onDone={() => toggleDone(selected.id)} onNext={goNext}
        />
      );
    } else {
      const activeForSelected = active?.blockId === selected.id ? active : null;
      // "Sem contagem" não inventa um count-in visual: as primeiras notas já começam.
      const phase: Phase = activeForSelected
        ? (activeForSelected.index < 0 && selected.countInBeats > 0 ? 'count-in' : 'playing')
        : practiceEnded ? 'ended' : practiceInterrupted ? 'interrupted' : 'idle';
      const curIndex = activeForSelected?.index ?? (practiceInterrupted ? pausedAt : -1);
      const countdown = phase === 'count-in' && selected.countInBeats > 0
        ? (activeForSelected?.countInBeat || selected.countInBeats) : null;
      const sounding = getSoundingRange(selected);
      const base = getBaseRange(selected);
      content = (
        <VocalizePractice
          block={selected}
          notes={selectedNotes}
          index={selectedIndex + 1}
          total={lesson.blocks.length}
          done={Boolean(done[selected.id])}
          phase={phase}
          countdown={countdown}
          curIndex={curIndex}
          inGap={Boolean(activeForSelected?.gap)}
          pianoState={pianoState}
          pianoLoaded={pianoLoaded}
          pianoTotal={requiredRoots.length}
          volume={volume}
          lowMidi={sounding.low}
          highMidi={sounding.high}
          baseLowMidi={base.low}
          baseHighMidi={base.high}
          error={audioError ?? selectedInfo?.error ?? null}
          onBack={openOverview}
          onPlay={() => handlePlay(selected)}
          onStop={() => handleStop(selected)}
          onDone={() => toggleDone(selected.id)}
          onNext={goNext}
          onPreview={(midi) => player.previewNote(midi)}
          onVolume={(value) => { setVolume(value); player.setVolume(value); }}
        />
      );
    }
  } else {
    content = <LessonOverview lesson={lesson} done={done} onOpen={openPractice} />;
  }

  const screenKey = screen === 'practice' && selected ? `practice:${selected.id}` : 'overview';

  return (
    <div className="player-shell">
      <div className="sr-only" aria-live="polite">{announce}</div>
      <div className={`screen-swap is-${navDir}`} key={screenKey} ref={screenSwapRef}>
        {content}
      </div>
    </div>
  );
}
