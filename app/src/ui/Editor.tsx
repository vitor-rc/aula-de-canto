import { useEffect, useMemo, useRef, useState, type SetStateAction } from 'react';
import { nearestRoot } from '../audio/piano';
import { VocalizePlayer } from '../audio/scheduler';
import {
  MAX_NOTE_BEATS, MAX_PATTERN_OFFSET, MIN_NOTE_BEATS,
  buildPlaybackPlan, expandBlockPlan, expandPattern, getBaseRange, getNoteBeats, getSoundingRange,
  planDurationSeconds,
} from '../audio/vocalize';
import { CATALOG } from '../content/catalog';
import { DEMO_LESSON } from '../content/demo';
import {
  DEFAULT_COUNT_IN_BEATS, DEFAULT_VOLTA_GAP_BEATS, LOWER_DEGREE_OPTIONS, UPPER_DEGREE_OPTIONS, PRESETS,
  URL_CHAR_BUDGET, encodeLesson, formatNoteBR, patternLabel, salvageLesson, uid, validateLesson,
  type Block, type Lesson, type TextBlock, type VocalizeBlock,
} from '../domain/lesson';
import {
  ArrowRightIcon, CheckIcon, ChevronDownIcon, ChevronLeftIcon, ChevronUpIcon, InfoIcon, PlayIcon,
} from './components/icons';

const DRAFT_KEY = 'canto:draft:v1';
// 24–96 = faixa completa aceita pelo schema v1 (Dó0…Dó6 na notação adotada).
const NOTE_OPTIONS = Array.from({ length: 73 }, (_, i) => 24 + i);
const COUNT_IN_OPTIONS = [0, 2, DEFAULT_COUNT_IN_BEATS] as const;
const NOTE_BEAT_OPTIONS = [MIN_NOTE_BEATS, 1, 1.5, 2, 3, MAX_NOTE_BEATS] as const;
const GAP_BEAT_OPTIONS = [0, 1, 2, 3, 4] as const;

function formatBeats(beats: number): string {
  if (beats === 0.5) return '½ tempo';
  if (beats === 1) return '1 tempo';
  return `${String(beats).replace('.', ',')} tempos`;
}

function semitoneLabel(offset: number): string {
  const abs = Math.abs(offset);
  return `${offset > 0 ? '+' : ''}${offset} ${abs === 1 ? 'semitom' : 'semitons'}`;
}

const LOCAL_HOSTNAMES = new Set(['localhost', '127.0.0.1', '0.0.0.0', '[::1]', '::1']);
const PRIVATE_IPV4 = /^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/;
const LINK_LOCAL_IPV4 = /^169\.254\./;

function isLocalHostname(hostname: string): boolean {
  const host = hostname.toLowerCase().replace(/\.$/, '');
  if (LOCAL_HOSTNAMES.has(host)) return true;
  if (host.endsWith('.local')) return true;
  if (PRIVATE_IPV4.test(host) || LINK_LOCAL_IPV4.test(host)) return true;

  const ipv6 = host.replace(/^\[/, '').replace(/\]$/, '').split('%')[0];
  const firstHextet = ipv6.split(':')[0];
  // fc00::/7 (ULA) e fe80::/10 (link-local).
  return /^f[cd][0-9a-f]{2}$/.test(firstHextet) || /^fe[89ab][0-9a-f]$/.test(firstHextet);
}

function cloneDemo(): Lesson {
  return JSON.parse(JSON.stringify(DEMO_LESSON)) as Lesson;
}

function loadDraftInfo(): { lesson: Lesson; recovered: boolean } {
  let raw: string | null = null;
  try { raw = localStorage.getItem(DRAFT_KEY); } catch { raw = null; }
  if (!raw) return { lesson: cloneDemo(), recovered: false };
  let parsed: unknown;
  try { parsed = JSON.parse(raw); } catch { return { lesson: cloneDemo(), recovered: false }; }
  try {
    return { lesson: validateLesson(parsed), recovered: false };
  } catch {
    // Estado intermediário de edição (ex.: padrão recém-limpo): recupera sem perder o trabalho.
    return { lesson: salvageLesson(parsed), recovered: true };
  }
}

export function Editor() {
  const [draftInfo] = useState(loadDraftInfo);
  const [lesson, setLessonState] = useState<Lesson>(draftInfo.lesson);
  const [preserveRecoveredDraft, setPreserveRecoveredDraft] = useState(draftInfo.recovered);
  const [copied, setCopied] = useState(false);
  const [copyMsg, setCopyMsg] = useState<string | null>(null);
  const linkRef = useRef<HTMLTextAreaElement>(null);
  const copyTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [previewPlayer] = useState(() => new VocalizePlayer());

  const previewRoots = useMemo(() => {
    const roots = new Set<number>();
    for (const block of lesson.blocks) {
      if (block.type !== 'vocalize') continue;
      try {
        const plan = expandBlockPlan(block);
        for (const event of plan.events) {
          const midis = event.kind === 'note' ? [event.midi] : event.chords.flat();
          for (const midi of midis) roots.add(nearestRoot(midi));
        }
      } catch { /* bloco em edição: preview cai no synth */ }
    }
    return [...roots].sort((a, b) => a - b);
  }, [lesson.blocks]);

  useEffect(() => {
    if (previewRoots.length === 0) return;
    // Preview do professor usa o mesmo piano quando as amostras carregarem;
    // enquanto isso (ou se falhar), o player cai no synth.
    void previewPlayer.preloadPiano(previewRoots).catch(() => undefined);
  }, [previewPlayer, previewRoots]);

  const setLesson = (updater: SetStateAction<Lesson>) => {
    // Só libera o autosave após uma edição explícita: o raw recuperado pode ter mais
    // informação que o salvage e não deve ser sobrescrito na montagem/StrictMode.
    setPreserveRecoveredDraft(false);
    setLessonState(updater);
  };

  useEffect(() => {
    if (preserveRecoveredDraft) return;
    try { localStorage.setItem(DRAFT_KEY, JSON.stringify(lesson)); } catch { /* armazenamento cheio/privado */ }
  }, [lesson, preserveRecoveredDraft]);

  useEffect(() => () => { previewPlayer.dispose(); }, [previewPlayer]);

  useEffect(() => () => {
    if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
  }, []);

  const payload = useMemo(() => {
    try { return encodeLesson(lesson); } catch { return null; }
  }, [lesson]);
  const validationError = useMemo(() => {
    try { validateLesson(lesson); return null; }
    catch (e) { return e instanceof Error ? e.message : 'A lição ainda não é válida.'; }
  }, [lesson]);
  const fullUrl = payload ? `${window.location.origin}${window.location.pathname}#/a/${payload}` : '';
  const overBudget = fullUrl.length > URL_CHAR_BUDGET;
  const isLocalLink = isLocalHostname(window.location.hostname) || window.location.protocol === 'file:';

  const updateBlock = (id: string, patch: Partial<TextBlock> | Partial<VocalizeBlock>) =>
    setLesson((l) => ({
      ...l,
      blocks: l.blocks.map((b) => (b.id === id ? (Object.assign({}, b, patch) as Block) : b)),
    }));

  const moveBlock = (index: number, dir: -1 | 1) => {
    const target = index + dir;
    if (target < 0 || target >= lesson.blocks.length) {
      // Movimento no-op de borda não é edição: não chama setLesson nem libera
      // o autosave de um rascunho recuperado.
      return;
    }
    // Movimento real é edição explícita; passa por setLesson para liberar o autosave.
    setLesson((l) => {
      const blocks = [...l.blocks];
      [blocks[index], blocks[target]] = [blocks[target], blocks[index]];
      return { ...l, blocks };
    });
  };

  const removeBlock = (id: string) =>
    setLesson((l) => ({ ...l, blocks: l.blocks.filter((b) => b.id !== id) }));

  const addText = (exerciseId: string) => {
    const cat = CATALOG.find((c) => c.id === exerciseId);
    if (!cat) return;
    const block: TextBlock = { type: 'text', id: uid(), exerciseId: cat.id, title: cat.title, instruction: cat.instruction };
    setLesson((l) => ({ ...l, blocks: [...l.blocks, block] }));
  };

  const addFreeText = () => {
    const block: TextBlock = { type: 'text', id: uid(), title: 'Novo exercício', instruction: '' };
    setLesson((l) => ({ ...l, blocks: [...l.blocks, block] }));
  };

  const addVocalize = () => {
    const block: VocalizeBlock = {
      type: 'vocalize', id: uid(), title: 'Novo vocalize', exercise: 'vibração de lábios',
      pattern: [0, 2, 4, 2, 0], lowMidi: 48, highMidi: 60, rangeMode: 'sounding',
      stepSemitones: 1, bpm: 72, beatsPerNote: 1,
      voltaGapBeats: DEFAULT_VOLTA_GAP_BEATS, voltaGapChord: true,
      countInBeats: DEFAULT_COUNT_IN_BEATS, direction: 'asc-desc',
    };
    setLesson((l) => ({ ...l, blocks: [...l.blocks, block] }));
  };

  const markCopied = (message: string) => {
    setCopied(true);
    setCopyMsg(message);
    if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
    copyTimerRef.current = setTimeout(() => {
      setCopied(false);
      copyTimerRef.current = null;
    }, 2500);
  };

  const copyLink = async () => {
    setCopyMsg(null);
    try {
      await navigator.clipboard.writeText(fullUrl);
      markCopied('Link copiado para a área de transferência.');
      return;
    } catch {
      setCopied(false);
    }
    // Fallback (contexto não-seguro/iOS antigo): seleciona o link e tenta o comando legado.
    const ta = linkRef.current;
    if (ta) {
      ta.focus();
      ta.select();
      try {
        if (document.execCommand('copy')) {
          markCopied('Link copiado para a área de transferência.');
          return;
        }
      } catch { /* cai na orientação manual abaixo */ }
    }
    setCopyMsg('Não consegui copiar automaticamente: o link ficou selecionado — copie manualmente e cole no WhatsApp do aluno.');
  };

  return (
    <main className="page wide has-editor-bar">
      <header className="lesson-head">
        <p className="eyebrow">Modo professor</p>
        <h1>Montar lição</h1>
        <p className="muted">Defina padrão, extensão e velocidade de cada exercício. O aluno só abre o link e canta — sem escolher tom.</p>
        {preserveRecoveredDraft && (
          <p className="card caution" role="status">
            <InfoIcon size={18} />
            <span>
              Recuperamos o seu rascunho salvo, mas ele estava incompleto (ex.: exercício recém-apagado ou padrão vazio).
              Confira os exercícios abaixo antes de gerar o link. O texto original não será sobrescrito até você fazer uma edição.
            </span>
          </p>
        )}
      </header>

      <section className="card">
        <label className="field">
          Título da lição
          <input value={lesson.title} onChange={(e) => setLesson((l) => ({ ...l, title: e.target.value }))} placeholder="Ex.: Aquecimento — semana 3" />
        </label>
        <label className="field">
          Aluno (opcional)
          <input value={lesson.student ?? ''} onChange={(e) => setLesson((l) => ({ ...l, student: e.target.value || undefined }))} placeholder="Nome do aluno" />
        </label>
      </section>

      {lesson.blocks.map((block, i) => (
        <section key={block.id} className="card block-card editor-block">
          <div className="block-top">
            <span className="step-num">{i + 1}</span>
            <div className="block-heading">
              <span className="block-kind">{block.type === 'text' ? 'Exercício de texto' : 'Vocalize'}</span>
              <strong>{block.title.trim() || 'Sem título'}</strong>
            </div>
            <div className="block-actions">
              <button type="button" className="icon-btn compact" onClick={() => moveBlock(i, -1)} aria-label={`Mover ${block.title} para cima`} title="Mover para cima"><ChevronUpIcon size={18} /></button>
              <button type="button" className="icon-btn compact" onClick={() => moveBlock(i, 1)} aria-label={`Mover ${block.title} para baixo`} title="Mover para baixo"><ChevronDownIcon size={18} /></button>
              <button type="button" className="text-action is-danger" onClick={() => removeBlock(block.id)} aria-label={`Remover ${block.title}`}>Remover</button>
            </div>
          </div>

          {block.type === 'text' ? (
            <>
              <label className="field">
                Exercício do catálogo
                <select
                  value={block.exerciseId ?? ''}
                  onChange={(e) => {
                    const cat = CATALOG.find((c) => c.id === e.target.value);
                    if (cat) updateBlock(block.id, { exerciseId: cat.id, title: cat.title, instruction: cat.instruction });
                    else updateBlock(block.id, { exerciseId: undefined });
                  }}
                >
                  <option value="">(texto livre)</option>
                  {CATALOG.map((c) => <option key={c.id} value={c.id}>{c.category} — {c.title}</option>)}
                </select>
              </label>
              <label className="field">
                Título
                <input value={block.title} onChange={(e) => updateBlock(block.id, { title: e.target.value })} />
              </label>
              <label className="field">
                Instrução para o aluno
                <textarea rows={3} value={block.instruction} onChange={(e) => updateBlock(block.id, { instruction: e.target.value })} />
              </label>
            </>
          ) : (
            <VocalizeEditor block={block} onChange={(patch) => updateBlock(block.id, patch)} player={previewPlayer} />
          )}
        </section>
      ))}

      <div className="add-row">
        <label className="field inline">
          + Exercício de texto
          <select defaultValue="" onChange={(e) => { if (e.target.value) { addText(e.target.value); e.target.value = ''; } }}>
            <option value="">Escolha do catálogo…</option>
            {CATALOG.map((c) => <option key={c.id} value={c.id}>{c.category} — {c.title}</option>)}
          </select>
        </label>
        <button type="button" className="btn ghost" onClick={addFreeText}>+ Texto livre</button>
        <button type="button" className="btn secondary" onClick={addVocalize}>+ Vocalize</button>
      </div>

      <section className="card link-card">
        <h2>Link do aluno</h2>
        {payload === null ? (
          <p className="caution"><InfoIcon size={18} /><span>A lição ainda não é válida: {validationError ?? 'confira os exercícios acima.'}</span></p>
        ) : (
          <>
            <textarea ref={linkRef} className="link-box" readOnly rows={3} aria-label="Link do aluno" value={fullUrl} onFocus={(e) => e.target.select()} />
            {copyMsg && <p className="muted" role="status">{copyMsg}</p>}
            <p className={`muted ${overBudget ? 'warn-text' : ''}`}>
              {fullUrl.length} caracteres na URL completa{overBudget ? ` — acima do orçamento recomendado (${URL_CHAR_BUDGET}). Remova blocos ou use textos mais curtos.` : ` (orçamento: até ${URL_CHAR_BUDGET}).`}
            </p>
            {isLocalLink && (
              <p className="caution" role="alert">
                <InfoIcon size={18} />
                <span>Este endereço é local ou pertence à sua rede e pode não abrir no celular do aluno. Use o endereço público do app antes de copiar o link.</span>
              </p>
            )}
            <div className="link-actions">
              <button type="button" className="btn" onClick={copyLink}>
                {copied ? <><CheckIcon size={18} /> Link copiado!</> : 'Copiar link para o aluno'}
              </button>
              <a className="btn secondary" href={`#/a/${payload}`} target="_blank" rel="noopener noreferrer">Abrir como aluno <ArrowRightIcon size={18} /></a>
            </div>
            <p className="muted">Cole o link no WhatsApp do aluno. O rascunho fica salvo neste navegador.</p>
          </>
        )}
        <button
          type="button" className="btn ghost small"
          onClick={() => { if (window.confirm('Descartar o rascunho e voltar ao exemplo?')) setLesson(cloneDemo()); }}
        >
          Restaurar lição de exemplo
        </button>
      </section>

      <p className="center"><a className="back-link" href="#/"><ChevronLeftIcon size={18} /> Início</a></p>

      <div className="editor-bar">
        <div className="editor-bar-inner">
          <span className="editor-bar-copy">
            <strong>
              {lesson.blocks.length} {lesson.blocks.length === 1 ? 'exercício' : 'exercícios'}
            </strong>
            <span className={validationError ? 'is-danger' : isLocalLink || overBudget ? 'is-warn' : ''}>
              {validationError
                ? 'Revise a lição para gerar o link'
                : isLocalLink
                  ? 'Endereço local — confira antes de copiar'
                  : overBudget ? 'Link longo — confira antes de copiar'
                    : 'Rascunho salvo · link pronto'}
            </span>
          </span>
          <button
            type="button" className="btn" disabled={!payload}
            onClick={copyLink}
          >
            {copied ? <><CheckIcon size={18} /> Copiado</> : 'Copiar link'}
          </button>
        </div>
      </div>
    </main>
  );
}

export function VocalizeEditor({
  block, onChange, player,
}: {
  block: VocalizeBlock;
  onChange: (patch: Partial<VocalizeBlock>) => void;
  player: VocalizePlayer;
}) {
  let notes: number[] = [];
  let error: string | null = null;
  try { notes = expandPattern(block); } catch (e) { error = e instanceof Error ? e.message : 'Inválido.'; }
  const baseRange = getBaseRange(block);
  const soundingRange = getSoundingRange(block);
  const noteBeats = getNoteBeats(block);
  const [customOffsetText, setCustomOffsetText] = useState('18');
  const customOffset = Number(customOffsetText);
  const gapBeats = block.voltaGapBeats ?? 0;
  const chordStyle: 'silence' | 'one' | 'two' = gapBeats === 0 || !block.voltaGapChord
    ? 'silence'
    : block.voltaGapChordHits === 2 ? 'two' : 'one';
  const standardGap = GAP_BEAT_OPTIONS.some((value) => value === gapBeats);
  const totalSeconds = error
    ? 0
    : planDurationSeconds(expandBlockPlan(block), block.bpm, block.countInBeats);
  const roundedSeconds = Math.round(totalSeconds);
  const roundCount = block.pattern.length > 0 ? notes.length / block.pattern.length : 0;
  const standardCountIn = COUNT_IN_OPTIONS.some((value) => value === block.countInBeats);
  const rangesDiffer = baseRange.low !== soundingRange.low || baseRange.high !== soundingRange.high;

  // O link só carrega noteBeats quando alguma nota foge da duração padrão.
  const noteBeatsPatch = (beats: number[]) => (
    beats.every((value) => value === block.beatsPerNote) ? undefined : beats
  );
  const updatePattern = (pattern: number[], beats: number[]) => onChange({
    pattern,
    noteBeats: noteBeatsPatch(beats),
  });
  const removeNote = (index: number) => updatePattern(
    block.pattern.filter((_, i) => i !== index),
    noteBeats.filter((_, i) => i !== index),
  );
  const addDegree = (offset: number) => {
    if (block.pattern.length >= 16) return;
    updatePattern([...block.pattern, offset], [...noteBeats, block.beatsPerNote]);
  };
  const customOffsetValid = customOffsetText.trim() !== ''
    && Number.isInteger(customOffset)
    && customOffset >= -MAX_PATTERN_OFFSET
    && customOffset <= MAX_PATTERN_OFFSET;
  const applyPreset = (offsets: number[]) => updatePattern(
    [...offsets],
    offsets.map(() => block.beatsPerNote),
  );
  const applyDefaultBeats = (beats: number) => {
    // Notas com duração própria são preservadas; a nova padrão vale para as demais.
    const previousDefault = block.beatsPerNote;
    const next = block.noteBeats
      ? block.noteBeats.map((value) => (value === previousDefault ? beats : value))
      : undefined;
    onChange({
      beatsPerNote: beats,
      noteBeats: next && next.some((value) => value !== beats) ? next : undefined,
    });
  };

  const preview = () => {
    if (block.pattern.length === 0) return;
    // Duas voltas quando a extensão permite: dá para ouvir a passagem e a entrada.
    const firstBase = baseRange.low;
    const secondBase = baseRange.high > baseRange.low
      ? Math.min(firstBase + block.stepSemitones, baseRange.high)
      : null;
    const bases = secondBase !== null && secondBase !== firstBase ? [firstBase, secondBase] : [firstBase];
    const withGap = bases.length > 1;
    player.playPlan(buildPlaybackPlan({
      notes: bases.flatMap((base) => block.pattern.map((offset) => base + offset)),
      pattern: block.pattern,
      noteBeats,
      gapBeats: withGap ? gapBeats : 0,
      gapChord: withGap && Boolean(block.voltaGapChord),
      gapChordHits: block.voltaGapChordHits ?? 1,
    }), block.bpm, {});
  };

  return (
    <>
      <label className="field">
        Título
        <input value={block.title} onChange={(e) => onChange({ title: e.target.value })} />
      </label>
      <label className="field">
        Som/exercício (ex.: vibração de lábios / brrr, contagem)
        <input value={block.exercise ?? ''} onChange={(e) => onChange({ exercise: e.target.value })} />
      </label>

      <div className="field">
        <label htmlFor={`preset-${block.id}`}>Padrão pronto (graus da escala)</label>
        <select
          id={`preset-${block.id}`}
          value=""
          onChange={(e) => {
            const p = PRESETS.find((x) => x.id === e.target.value);
            if (p) applyPreset(p.offsets);
          }}
        >
          <option value="">Usar padrão pronto…</option>
          {PRESETS.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
        </select>
        <small className="muted">Trocar o padrão reinicia as durações por nota.</small>
        <div className="pattern-row" role="group" aria-label={`Padrão atual: ${patternLabel(block.pattern)}`}>
          {block.pattern.map((off, idx) => (
            <button
              key={idx} type="button" className="pattern-chip"
              aria-label={`Remover nota ${idx + 1} (${patternLabel([off])}) do padrão`}
              title={`${formatBeats(noteBeats[idx])} — clique para remover esta nota`}
              onClick={() => removeNote(idx)}
            >
              {patternLabel([off])} ×
            </button>
          ))}
        </div>
        <div className="degree-groups">
          <div className="degree-group">
            <span className="muted">Abaixo da base</span>
            <div className="degree-row">
              {LOWER_DEGREE_OPTIONS.map((degree) => (
                <button
                  key={degree.offset} type="button" className="degree-btn"
                  aria-label={`Adicionar ${degree.label} (${semitoneLabel(degree.offset)}) ao padrão`}
                  title={`${degree.label} — ${semitoneLabel(degree.offset)} da base`}
                  disabled={block.pattern.length >= 16}
                  onClick={() => addDegree(degree.offset)}
                >
                  {degree.label}
                </button>
              ))}
            </div>
          </div>
          <div className="degree-group">
            <span className="muted">Base, oitava e acima</span>
            <div className="degree-row">
              {UPPER_DEGREE_OPTIONS.map((degree) => (
                <button
                  key={degree.offset} type="button" className="degree-btn"
                  aria-label={`Adicionar ${degree.label} (${semitoneLabel(degree.offset)}) ao padrão`}
                  title={`${degree.label} — ${semitoneLabel(degree.offset)} da base`}
                  disabled={block.pattern.length >= 16}
                  onClick={() => addDegree(degree.offset)}
                >
                  {degree.label}
                </button>
              ))}
            </div>
          </div>
        </div>
        <p className="muted degree-help">
          7↓ é o 7º grau abaixo da base (1 semitom); 2↓ é a segunda da oitava abaixo,
          que soa uma sétima abaixo. 9 é a nona e 12 é a décima segunda (uma oitava
          e uma quinta acima).
        </p>
        <details className="advanced-note">
          <summary>Outra nota (fora dos graus)</summary>
          <div className="advanced-note-row">
            <label className="field inline">
              Semitons a partir da base
              <input
                type="number" min={-MAX_PATTERN_OFFSET} max={MAX_PATTERN_OFFSET} step={1}
                value={customOffsetText}
                onChange={(e) => setCustomOffsetText(e.target.value)}
              />
            </label>
            <button
              type="button" className="degree-btn"
              disabled={!customOffsetValid || block.pattern.length >= 16}
              onClick={() => { if (customOffsetValid) addDegree(customOffset); }}
            >
              Adicionar nota
            </button>
          </div>
          <small className="muted">
            Ex.: +18 = uma oitava e meia cromática; −10 = uma sétima abaixo. O link aceita −{MAX_PATTERN_OFFSET} a +{MAX_PATTERN_OFFSET}.
          </small>
        </details>
        <div className="pattern-actions">
          <button
            type="button" className="btn small ghost"
            title="Volta ao padrão mínimo 1·2"
            onClick={() => updatePattern([0, 2], [block.beatsPerNote, block.beatsPerNote])}
          >
            Recomeçar
          </button>
          <button type="button" className="btn small" onClick={preview}>
            <PlayIcon size={16} />
            {gapBeats > 0 && baseRange.high > baseRange.low ? 'Ouvir com passagem' : 'Ouvir padrão'}
          </button>
        </div>
        {block.pattern.length >= 16 && (
          <p className="muted">Máximo de 16 notas no padrão — remova uma nota para adicionar outra.</p>
        )}

        <div className="note-duration-block">
          <span className="note-duration-title">Duração nota a nota</span>
          <p className="muted">
            O padrão se repete em todas as voltas. Segure uma nota específica sem alongar as outras.
          </p>
          <div className="note-duration-row">
            {block.pattern.map((offset, index) => {
              const value = noteBeats[index];
              const standard = NOTE_BEAT_OPTIONS.some((option) => option === value);
              return (
                <label key={index} className="note-duration">
                  <span>{index + 1}ª · {patternLabel([offset])}</span>
                  <select
                    value={value}
                    aria-label={`Duração da ${index + 1}ª nota (${patternLabel([offset])})`}
                    onChange={(e) => {
                      const next = noteBeats.map((beats, i) => (i === index ? Number(e.target.value) : beats));
                      onChange({ noteBeats: noteBeatsPatch(next) });
                    }}
                  >
                    {NOTE_BEAT_OPTIONS.map((option) => (
                      <option key={option} value={option}>{formatBeats(option)}</option>
                    ))}
                    {!standard && <option value={value}>{formatBeats(value)} (legado)</option>}
                  </select>
                </label>
              );
            })}
          </div>
        </div>
      </div>

      <label className="field">
        O que os limites da extensão representam?
        <select value={block.rangeMode} onChange={(e) => onChange({ rangeMode: e.target.value as VocalizeBlock['rangeMode'] })}>
          <option value="sounding">Só notas cantadas</option>
          <option value="base">Bases das voltas</option>
        </select>
        <small className="muted">
          {block.rangeMode === 'sounding'
            ? 'Mais direto para delimitar a região vocal: a nota mais grave e a mais aguda ouvidas serão exatamente estas.'
            : 'Comum em vocalizes com oitava, nona ou arpejos: você define a primeira e a última tônica; o desenho do exercício pode ir além delas.'}
        </small>
      </label>

      <div className="grid-2">
        <label className="field">
          {block.rangeMode === 'sounding' ? 'Nota cantada mais grave' : 'Primeira nota-base'}
          <select value={block.lowMidi} onChange={(e) => onChange({ lowMidi: Number(e.target.value) })}>
            {NOTE_OPTIONS.map((m) => <option key={m} value={m}>{formatNoteBR(m)}</option>)}
          </select>
        </label>
        <label className="field">
          {block.rangeMode === 'sounding' ? 'Nota cantada mais aguda' : 'Última nota-base'}
          <select value={block.highMidi} onChange={(e) => onChange({ highMidi: Number(e.target.value) })}>
            {NOTE_OPTIONS.map((m) => <option key={m} value={m}>{formatNoteBR(m)}</option>)}
          </select>
        </label>
        <label className="field">
          Sobe de quanto em quanto?
          <select value={block.stepSemitones} onChange={(e) => onChange({ stepSemitones: Number(e.target.value) })}>
            <option value={1}>Meio tom em meio tom (cromático)</option>
            <option value={2}>Tom em tom</option>
          </select>
        </label>
        <label className="field">
          Direção
          <select value={block.direction} onChange={(e) => onChange({ direction: e.target.value as VocalizeBlock['direction'] })}>
            <option value="asc-desc">Sobe até o topo e desce</option>
            <option value="asc">Sobe e termina no topo</option>
          </select>
        </label>
        <label className="field">
          Velocidade: {block.bpm} BPM
          <input type="range" min={40} max={160} step={1} value={block.bpm} onChange={(e) => onChange({ bpm: Number(e.target.value) })} />
        </label>
        <label className="field">
          Duração padrão (sem ajuste por nota)
          <select value={block.beatsPerNote} onChange={(e) => applyDefaultBeats(Number(e.target.value))}>
            <option value={0.5}>½ tempo (rápido)</option>
            <option value={1}>1 tempo</option>
            <option value={1.5}>1,5 tempos (nota pontuada)</option>
            <option value={2}>2 tempos (nota longa)</option>
            <option value={3}>3 tempos (nota pontuada)</option>
            <option value={4}>4 tempos (nota bem longa)</option>
            {!NOTE_BEAT_OPTIONS.some((value) => value === block.beatsPerNote) && (
              <option value={block.beatsPerNote}>{formatBeats(block.beatsPerNote)} (legado)</option>
            )}
          </select>
          <small className="muted">As notas com duração própria são preservadas.</small>
        </label>
        <label className="field">
          Contagem preparatória
          <select value={block.countInBeats} onChange={(e) => onChange({ countInBeats: Number(e.target.value) })}>
            {COUNT_IN_OPTIONS.map((value) => (
              <option key={value} value={value}>{value === 0 ? 'Sem contagem' : `${value} tempos`}</option>
            ))}
            {!standardCountIn && (
              <option value={block.countInBeats}>{block.countInBeats} tempos (legado)</option>
            )}
          </select>
        </label>
        <label className="field">
          Respiração entre voltas
          <select
            value={gapBeats}
            onChange={(e) => {
              const beats = Number(e.target.value);
              onChange({
                voltaGapBeats: beats,
                ...(beats === 0 ? { voltaGapChord: false, voltaGapChordHits: undefined } : {}),
              });
            }}
          >
            {GAP_BEAT_OPTIONS.map((value) => (
              <option key={value} value={value}>
                {value === 0 ? 'Sem pausa (emenda direta)' : `${value} ${value === 1 ? 'tempo' : 'tempos'} de passagem`}
              </option>
            ))}
            {!standardGap && <option value={gapBeats}>{gapBeats} tempos (legado)</option>}
          </select>
          <small className="muted">Dá tempo de respirar e preparar a entrada da próxima volta.</small>
        </label>
        <label className="field">
          Acorde na passagem
          <select
            value={chordStyle}
            disabled={gapBeats === 0}
            onChange={(e) => {
              const style = e.target.value as 'silence' | 'one' | 'two';
              if (style === 'silence') onChange({ voltaGapChord: false, voltaGapChordHits: undefined });
              else if (style === 'two') onChange({ voltaGapChord: true, voltaGapChordHits: 2 });
              else onChange({ voltaGapChord: true, voltaGapChordHits: undefined });
            }}
          >
            <option value="silence">Sem acorde (só pausa)</option>
            <option value="one">Um acorde sustentado</option>
            <option value="two">Dois ataques (tchan, tchan)</option>
          </select>
          <small className="muted">
            Um ataque sustenta a base da próxima volta; dois fazem a transição da base anterior para a próxima, com o segundo durando o dobro do primeiro (o “tchan, tchan” cantarolado pelo Bruno).
          </small>
        </label>
      </div>

      {error ? (
        <p className="caution"><InfoIcon size={18} /><span>{error}</span></p>
      ) : (
        <div className="muted">
          <p>
            Sequência completa: {notes.length} notas em {roundCount} {roundCount === 1 ? 'volta' : 'voltas'}
            {gapBeats > 0 && roundCount > 1
              ? ` · ${roundCount - 1} ${roundCount - 1 === 1 ? 'passagem' : 'passagens'} de ${formatBeats(gapBeats)}`
              : ''}
            {' '}· {block.countInBeats} cliques, ≈{Math.floor(roundedSeconds / 60)}min {String(roundedSeconds % 60).padStart(2, '0')}s
          </p>
          <p>
            Extensão cantada: <strong>{formatNoteBR(soundingRange.low)} → {formatNoteBR(soundingRange.high)}</strong>
            {rangesDiffer && ` · bases ${formatNoteBR(baseRange.low)} → ${formatNoteBR(baseRange.high)}`}
          </p>
          {baseRange.low === baseRange.high && (
            <p>O padrão já ocupa toda a extensão. Aumente o agudo se quiser repetir o exercício em outras bases.</p>
          )}
        </div>
      )}
    </>
  );
}
