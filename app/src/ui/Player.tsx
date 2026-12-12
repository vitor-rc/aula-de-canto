import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { nearestRoot } from '../audio/piano';
import { VocalizePlayer } from '../audio/scheduler';
import { expandPattern, getBaseRange, getSoundingRange, totalDurationSeconds } from '../audio/vocalize';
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
import { VocalizeStaff } from './components/VocalizeStaff';
import { baseOfCurrentVolta, clefForNotes, degreeForOffset, exerciseMeta, voltaInfo } from './musicVisual';

type Phase = 'idle' | 'count-in' | 'playing' | 'ended' | 'interrupted';

interface ActiveNote {
  blockId: string;
  index: number; // -1 durante a contagem preparatória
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
  title, index, total, onBack, volume,
}: {
  title: string;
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
        <p className="eyebrow">Em prática</p>
        <h1 className="practice-title">{title}</h1>
      </div>
      <span className="step-count" aria-label={`Exercício ${index} de ${total}`}>{index} de {total}</span>
      {volume && (
        <details className="volume-menu">
          <summary className="icon-btn" aria-label="Volume do guia">
            <VolumeIcon />
          </summary>
          <div className="volume-popover">
            <label className="volume-label">
              Volume do guia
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

function Footer({
  phase, primaryLabel, primaryIcon, primaryDisabled, onPrimary,
  done, onDone, nextLabel, onNext, textOnly = false,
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
}) {
  return (
    <footer className={`practice-footer ${textOnly ? 'is-text' : ''}`}>
      <div className="practice-footer-inner">
        {!textOnly && (
          <button
            type="button" className={`btn footer-main ${phase === 'ended' ? 'is-accent' : ''}`}
            disabled={primaryDisabled}
            onClick={onPrimary}
          >
            {primaryIcon}
            {primaryLabel}
          </button>
        )}
        <button
          type="button" className={`btn ghost footer-done ${done ? 'is-on' : ''}`}
          aria-pressed={done} onClick={onDone}
        >
          <CheckIcon />
          {done ? 'Feito' : 'Marcar feito'}
        </button>
        <button type="button" className={`btn ${textOnly ? 'footer-main' : 'ghost'} footer-next`} onClick={onNext}>
          {nextLabel}
          <ChevronRightIcon />
        </button>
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
  const allDone = doneCount === lesson.blocks.length;
  const next = lesson.blocks.find((block) => !done[block.id]) ?? lesson.blocks[0];

  const row = (block: TextBlock | VocalizeBlock, index: number) => {
    const detail = blockDetail(block);
    return (
      <button
        key={block.id} type="button"
        className={`lesson-row ${done[block.id] ? 'is-done' : ''}`}
        onClick={() => onOpen(block.id)}
      >
        <span className="row-number">{index + 1}</span>
        <span className="row-copy">
          <strong>{block.title}</strong>
          <span className="row-meta">
            <span className="row-category">{blockCategory(block)}</span>
            {detail && <span className="row-detail">{detail}</span>}
          </span>
        </span>
        <span className="row-tail" aria-hidden="true">
          {done[block.id] && <span className="row-check"><CheckIcon size={15} /></span>}
          <ChevronRightIcon className="row-chevron" />
        </span>
        <span className="sr-only">{done[block.id] ? 'Feito' : 'Não feito'}</span>
      </button>
    );
  };

  return (
    <div className="player-screen overview-screen">
      <header className="overview-header">
        <a className="icon-btn" href="#/" aria-label="Voltar ao início"><ChevronLeftIcon /></a>
        <div className="overview-heading">
          <p className="eyebrow">Sua lição de canto</p>
          <h1 className="overview-title">{lesson.title}</h1>
          {lesson.student && <p className="student-name">Para {lesson.student}</p>}
        </div>
        <span className="step-count">{doneCount} de {lesson.blocks.length}</span>
      </header>

      <main className="overview-main">
        <div
          className="segmented-progress" role="progressbar"
          aria-label={`${doneCount} de ${lesson.blocks.length} exercícios feitos`}
          aria-valuemin={0} aria-valuemax={lesson.blocks.length} aria-valuenow={doneCount}
        >
          {lesson.blocks.map((block) => (
            <span key={block.id} className={done[block.id] ? 'is-done' : ''} />
          ))}
        </div>

        <button type="button" className="continue-btn" onClick={() => onOpen(next.id)}>
          <span>
            <span className="continue-kicker">{allDone ? 'Lição concluída' : 'Continuar'}</span>
            <strong>{allDone ? 'Revisar do início' : next.title}</strong>
          </span>
          <ArrowRightIcon />
        </button>

        {lesson.blocks.length > 0 && (
          <div className="lesson-list">
            {lesson.blocks.map((block, index) => row(block, index))}
          </div>
        )}
      </main>
    </div>
  );
}

export function VocalizePractice({
  block, notes, index, total, done, phase, countdown, curIndex,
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
  const activeIndex = phase === 'playing' && curIndex >= 0 ? Math.min(curIndex, notes.length - 1) : null;
  const info = voltaInfo(notes, pattern, activeIndex ?? 0);
  const currentMidi = phase === 'playing' && activeIndex !== null
    ? notes[activeIndex]
    : phase === 'idle' ? notes[0] : null;
  const currentDegree = currentMidi !== null
    ? degreeForOffset(pattern[info.patternIndex] ?? 0) : null;
  const nextIndex = activeIndex !== null && activeIndex + 1 < notes.length ? activeIndex + 1 : null;
  const nextMidi = nextIndex !== null ? notes[nextIndex] : null;
  const staffNext = nextIndex !== null && nextIndex % pattern.length !== 0 ? nextIndex % pattern.length : null;
  const staffBase = baseOfCurrentVolta(notes, pattern, activeIndex ?? 0);
  const keyboardAnchor = phase === 'playing' && activeIndex !== null
    ? notes[activeIndex]
    : phase === 'ended' ? notes[notes.length - 1] : notes[0];
  const keyboardInteractive = phase === 'idle' || phase === 'ended' || phase === 'interrupted';
  const progress = phase === 'playing' && activeIndex !== null
    ? (activeIndex + 1) / notes.length
    : phase === 'ended' ? 1 : 0;
  const duration = totalDurationSeconds(notes.length, block.bpm, block.beatsPerNote, block.countInBeats);

  const primaryLabel = pianoState === 'loading'
    ? 'Preparando piano…'
    : phase === 'playing' || phase === 'count-in' ? 'Parar'
      : phase === 'ended' ? 'Repetir'
        : phase === 'interrupted' ? 'Recomeçar' : 'Ouvir e cantar';
  const primaryIcon = phase === 'playing' || phase === 'count-in'
    ? <StopIcon /> : phase === 'ended' ? <RepeatIcon /> : <PlayIcon />;
  const primaryAction = phase === 'playing' || phase === 'count-in' ? onStop : onPlay;
  const nextLabel = index < total ? 'Próximo' : 'Concluir';

  return (
    <div className="player-screen practice-screen">
      <PracticeHeader
        title={block.title} index={index} total={total} onBack={onBack}
        volume={{ value: volume, onChange: onVolume }}
      />

      <main className="practice-main">
        <div className="practice-meta">
          <span>{patternLabel(pattern)}</span>
          <span>{exerciseMeta(lowMidi, highMidi, block.bpm, pattern.length, notes.length, duration)}</span>
          {(baseLowMidi !== lowMidi || baseHighMidi !== highMidi) && (
            <span className="range-note">bases {formatNoteBR(baseLowMidi)}–{formatNoteBR(baseHighMidi)}</span>
          )}
        </div>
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
            <VocalizeStaff
              pattern={pattern}
              baseMidi={staffBase}
              clef={clef}
              activePatternIndex={phase === 'playing' ? info.patternIndex : null}
              nextPatternIndex={staffNext}
              beatsPerNote={block.beatsPerNote}
              idleFirst={phase === 'idle'}
              dimmed={phase === 'count-in'}
              title={`Partitura de ${block.title}`}
              description={`Padrão ${patternLabel(pattern)}, uma volta a partir de ${formatNoteBR(staffBase)}.`}
            />
            {phase === 'count-in' && (
              <div className="count-in-overlay" aria-hidden="true">
                <span className="count-in-kicker">Prepare-se</span>
                {countdown !== null
                  ? <span key={countdown} className="count-in-number">{countdown}</span>
                  : <span className="count-in-zero">Começando…</span>}
                <span className="count-in-ring" />
              </div>
            )}
          </section>

          <div className="practice-note">
            {phase === 'count-in' ? (
              <div className="current-note-card is-muted">
                <span className="current-note-name">—</span>
                <span className="current-note-sub">A primeira nota entra depois do “1”.</span>
              </div>
            ) : phase === 'ended' ? (
              <div className="ended-card">
                <span className="ended-icon"><CheckIcon size={22} /></span>
                <div>
                  <strong>Muito bem!</strong>
                  <p>Exercício concluído. Repita ou vá para o próximo.</p>
                </div>
              </div>
            ) : phase === 'interrupted' ? (
              <div className="current-note-card is-muted">
                <span className="current-note-name">Pausado</span>
                <span className="current-note-sub">Use Recomeçar quando estiver pronto.</span>
              </div>
            ) : (
              <div className="current-note-card">
                <div className="current-note-main">
                  <span className="current-note-name">{currentMidi !== null ? formatNoteBR(currentMidi) : '—'}</span>
                  {currentDegree && <span className="degree-badge">grau {currentDegree}</span>}
                </div>
                <span className="current-note-sub">
                  nota {(activeIndex ?? 0) + 1} de {notes.length}
                  {info.totalVoltas > 0 && ` · volta ${info.volta} de ${info.totalVoltas}`}
                </span>
              </div>
            )}
          </div>

          <div className="progress-fine" role="progressbar" aria-label="Progresso do vocalize" aria-valuemin={0} aria-valuemax={notes.length} aria-valuenow={phase === 'ended' ? notes.length : activeIndex !== null ? activeIndex + 1 : 0}>
            <div style={{ transform: `scaleX(${progress})` }} />
          </div>

          <div className="practice-right">
            <PianoKeyboard
              anchorMidi={keyboardAnchor}
              activeMidi={phase === 'playing' && activeIndex !== null ? notes[activeIndex] : null}
              nextMidi={phase === 'playing' ? nextMidi : phase === 'idle' ? notes[0] : null}
              lowMidi={lowMidi}
              highMidi={highMidi}
              interactive={keyboardInteractive}
              onPreview={onPreview}
            />
            <p className="practice-tip">
              {keyboardInteractive ? 'Toque uma tecla para ouvir a nota.' : 'O teclado acompanha a nota que está tocando.'}
            </p>
          </div>
        </div>
      </main>

      <Footer
        phase={phase} primaryLabel={primaryLabel} primaryIcon={primaryIcon}
        primaryDisabled={pianoState === 'loading'} onPrimary={primaryAction}
        done={done} onDone={onDone} nextLabel={nextLabel} onNext={onNext}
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
        <p className="practice-meta"><span>{catalog?.category ?? 'Leitura / respiração'}</span></p>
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
      </main>
      <Footer
        textOnly done={done} onDone={onDone}
        nextLabel={index < total ? 'Próximo' : 'Concluir'} onNext={onNext}
      />
    </div>
  );
}

export function Player({ payload }: { payload: string }) {
  const decoded = useMemo(() => {
    try { return { lesson: decodeLesson(payload), error: null as string | null }; }
    catch (e) { return { lesson: null as Lesson | null, error: e instanceof Error ? e.message : 'Link inválido.' }; }
  }, [payload]);

  const notesById = useMemo(() => {
    const map = new Map<string, { notes: number[]; error: string | null }>();
    if (decoded.lesson) {
      for (const block of decoded.lesson.blocks) {
        if (block.type !== 'vocalize') continue;
        try { map.set(block.id, { notes: expandPattern(block), error: null }); }
        catch (e) { map.set(block.id, { notes: [], error: e instanceof Error ? e.message : 'Exercício inválido.' }); }
      }
    }
    return map;
  }, [decoded.lesson]);

  const requiredRoots = useMemo(() => {
    const roots = new Set<number>();
    for (const info of notesById.values()) {
      for (const midi of info.notes) roots.add(nearestRoot(midi));
    }
    return [...roots].sort((a, b) => a - b);
  }, [notesById]);

  const progressKey = `canto:progress:${shortHash(payload)}`;
  const [done, setDone] = useState<Record<string, boolean>>(() => loadDone(progressKey));
  const [active, setActive] = useState<ActiveNote | null>(null);
  const [announce, setAnnounce] = useState('');
  const [audioError, setAudioError] = useState<string | null>(null);
  const [volume, setVolume] = useState(0.8);
  const [pianoState, setPianoState] = useState<'loading' | 'piano' | 'synth'>(
    requiredRoots.length === 0 ? 'piano' : 'loading',
  );
  const [pianoLoaded, setPianoLoaded] = useState(0);
  const [player] = useState(() => new VocalizePlayer());
  const [screen, setScreen] = useState<'overview' | 'practice'>('overview');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [practiceEnded, setPracticeEnded] = useState(false);
  const [practiceInterrupted, setPracticeInterrupted] = useState(false);
  const [zeroStarting, setZeroStarting] = useState(false);
  const zeroTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    try { localStorage.setItem(progressKey, JSON.stringify(done)); }
    catch { /* modo privado/quota: progresso segue só em memória */ }
  }, [done, progressKey]);

  useEffect(() => () => {
    player.dispose();
    if (zeroTimer.current) clearTimeout(zeroTimer.current);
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
  const selectedNotes = selected?.type === 'vocalize' ? notesById.get(selected.id)?.notes ?? [] : [];
  const selectedInfo = selected?.type === 'vocalize' ? notesById.get(selected.id) : null;

  const resetPracticeFlags = () => {
    if (zeroTimer.current) { clearTimeout(zeroTimer.current); zeroTimer.current = null; }
    setZeroStarting(false);
    setPracticeEnded(false);
    setPracticeInterrupted(false);
  };

  const stopPlayback = () => {
    player.stop();
    setActive(null);
    resetPracticeFlags();
  };

  const openOverview = () => {
    stopPlayback();
    setScreen('overview');
    setSelectedId(null);
    setAudioError(null);
  };

  const openPractice = (id: string) => {
    stopPlayback();
    setSelectedId(id);
    setScreen('practice');
    setAudioError(null);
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
    const info = notesById.get(block.id);
    if (!info || info.error) return;
    stopPlayback();
    setAudioError(null);
    setActive({
      blockId: block.id, index: -1,
      countInBeat: block.countInBeats > 0 ? block.countInBeats : 0,
      countInTotal: block.countInBeats,
    });
    setAnnounce(block.countInBeats > 0 ? `Prepare-se para ${block.title}.` : `Tocando ${block.title}.`);
    if (block.countInBeats === 0) {
      setZeroStarting(true);
      zeroTimer.current = setTimeout(() => {
        zeroTimer.current = null;
        setZeroStarting(false);
      }, 300);
    }
    try {
      player.play(info.notes, block.bpm, block.beatsPerNote, {
        onCountIn: (countdown, total) => setActive({
          blockId: block.id, index: -1, countInBeat: countdown, countInTotal: total,
        }),
        onNote: (index) => setActive({ blockId: block.id, index }),
        onEnd: () => {
          setActive(null);
          setZeroStarting(false);
          if (zeroTimer.current) { clearTimeout(zeroTimer.current); zeroTimer.current = null; }
          setPracticeEnded(true);
          setPracticeInterrupted(false);
          setAnnounce(`Terminou ${block.title}.`);
        },
        onInterrupt: () => {
          setActive(null);
          setZeroStarting(false);
          if (zeroTimer.current) { clearTimeout(zeroTimer.current); zeroTimer.current = null; }
          setPracticeInterrupted(true);
          setPracticeEnded(false);
          setAnnounce(`${block.title} foi interrompido.`);
        },
        onError: (message) => {
          setActive(null);
          setZeroStarting(false);
          if (zeroTimer.current) { clearTimeout(zeroTimer.current); zeroTimer.current = null; }
          setPracticeEnded(false);
          setPracticeInterrupted(false);
          setAnnounce(`Não foi possível tocar ${block.title}.`);
          setAudioError(`${message} Verifique o volume/chave de silencioso, tente outro navegador ou toque em ouvir de novo.`);
        },
      }, block.countInBeats);
    } catch (e) {
      if (zeroTimer.current) { clearTimeout(zeroTimer.current); zeroTimer.current = null; }
      setActive(null);
      setZeroStarting(false);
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
      const phase: Phase = activeForSelected
        ? (activeForSelected.index < 0 || zeroStarting ? 'count-in' : 'playing')
        : practiceEnded ? 'ended' : practiceInterrupted ? 'interrupted' : 'idle';
      const curIndex = activeForSelected?.index ?? -1;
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

  return (
    <div className="player-shell">
      <div className="sr-only" aria-live="polite">{announce}</div>
      {content}
    </div>
  );
}
