import { useEffect, useMemo, useRef, useState, type SetStateAction } from 'react';
import { nearestRoot } from '../audio/piano';
import { VocalizePlayer } from '../audio/scheduler';
import {
  MAX_NOTE_BEATS, MAX_PATTERN_OFFSET, MIN_NOTE_BEATS,
  buildPlaybackPlan, expandBlockPlan, expandPattern, getBaseRange, getNoteBeats, getSoundingRange,
  planDurationSeconds, type PlaybackPlan,
} from '../audio/vocalize';
import { CATALOG, catalogById, type CatalogExercise } from '../content/catalog';
import { DEMO_LESSON } from '../content/demo';
import {
  DEFAULT_COUNT_IN_BEATS, DEFAULT_VOLTA_GAP_BEATS, LOWER_DEGREE_OPTIONS, UPPER_DEGREE_OPTIONS, PRESETS,
  URL_CHAR_BUDGET, encodeLesson, formatNoteBR, patternLabel, salvageLesson, uid, validateLesson,
  type Block, type Lesson, type TextBlock, type VocalizeBlock,
} from '../domain/lesson';
import {
  ArrowRightIcon, CheckIcon, ChevronDownIcon, ChevronLeftIcon, ChevronUpIcon, InfoIcon, PlayIcon, StopIcon, VolumeIcon,
} from './components/icons';

const DRAFT_KEY = 'canto:draft:v1';
// 24–96 = faixa completa aceita pelo schema v1 (Dó0…Dó6 na notação adotada).
const NOTE_OPTIONS = Array.from({ length: 73 }, (_, i) => 24 + i);
const COUNT_IN_OPTIONS = [0, 2, DEFAULT_COUNT_IN_BEATS] as const;
const NOTE_BEAT_OPTIONS = [MIN_NOTE_BEATS, 1, 1.5, 2, 3, MAX_NOTE_BEATS] as const;
const GAP_BEAT_OPTIONS = [0, 1, 2, 3, 4] as const;

type CatalogTarget = { mode: 'add' } | { mode: 'swap'; blockId: string };

function formatBeats(beats: number): string {
  if (beats === 0.5) return '½ tempo';
  if (beats === 1) return '1 tempo';
  return `${String(beats).replace('.', ',')} tempos`;
}

function formatApproxDuration(seconds: number): string {
  if (seconds < 60) return `${seconds} s`;
  return `${Math.floor(seconds / 60)} min ${String(seconds % 60).padStart(2, '0')} s`;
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

function blockValidationError(block: Block): string | null {
  try {
    validateLesson({ v: 1, title: 'Lição', blocks: [block] });
    return null;
  } catch (error) {
    if (!(error instanceof Error)) return 'Exercício inválido.';
    return error.message.replace(/^Exercício 1 inválido:\s*/, '');
  }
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
  const catalogSearchRef = useRef<HTMLInputElement>(null);
  const catalogPanelRef = useRef<HTMLDivElement>(null);
  const catalogTriggerRef = useRef<HTMLElement | null>(null);
  const [previewPlayer] = useState(() => new VocalizePlayer());
  const [collapsedBlocks, setCollapsedBlocks] = useState<Set<string>>(
    () => new Set(draftInfo.lesson.blocks.slice(1).map((block) => block.id)),
  );
  const [catalogTarget, setCatalogTarget] = useState<CatalogTarget | null>(null);
  const [catalogQuery, setCatalogQuery] = useState('');
  const [catalogCategory, setCatalogCategory] = useState('Todos');
  const [undoRemove, setUndoRemove] = useState<{ block: Block; index: number } | null>(null);
  const undoTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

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
    if (undoTimerRef.current) clearTimeout(undoTimerRef.current);
  }, []);

  useEffect(() => {
    if (!catalogTarget) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const focusTimer = window.setTimeout(() => catalogSearchRef.current?.focus(), 50);
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setCatalogTarget(null);
        return;
      }
      if (event.key !== 'Tab' || !catalogPanelRef.current) return;
      const focusables = [...catalogPanelRef.current.querySelectorAll<HTMLElement>(
        'button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), a[href], [tabindex]:not([tabindex="-1"])',
      )].filter((element) => element.getClientRects().length > 0);
      if (focusables.length === 0) return;
      const first = focusables[0];
      const last = focusables[focusables.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.clearTimeout(focusTimer);
      window.removeEventListener('keydown', onKeyDown);
      document.body.style.overflow = previousOverflow;
      catalogTriggerRef.current?.focus();
    };
  }, [catalogTarget]);

  const allCollapsed = lesson.blocks.length > 0
    && lesson.blocks.every((block) => collapsedBlocks.has(block.id));
  const catalogCategories = useMemo(
    () => ['Todos', ...Array.from(new Set(CATALOG.map((exercise) => exercise.category)))],
    [],
  );
  const filteredCatalog = useMemo(() => {
    const query = catalogQuery.trim().toLowerCase();
    return CATALOG.filter((exercise) => {
      if (catalogCategory !== 'Todos' && exercise.category !== catalogCategory) return false;
      if (!query) return true;
      return `${exercise.title} ${exercise.category} ${exercise.instruction} ${exercise.steps.join(' ')}`
        .toLowerCase().includes(query);
    });
  }, [catalogCategory, catalogQuery]);

  const payload = useMemo(() => {
    try { return encodeLesson(lesson); } catch { return null; }
  }, [lesson]);
  const validationError = useMemo(() => {
    try { validateLesson(lesson); return null; }
    catch (e) { return e instanceof Error ? e.message : 'A lição ainda não é válida.'; }
  }, [lesson]);
  const blockIssues = useMemo(
    () => lesson.blocks
      .map((block) => ({ block, error: blockValidationError(block) }))
      .filter((item): item is { block: Block; error: string } => item.error !== null),
    [lesson.blocks],
  );
  const blockIssueMap = useMemo(
    () => new Map(blockIssues.map((item) => [item.block.id, item.error])),
    [blockIssues],
  );
  const firstIssue = blockIssues[0] ?? null;
  const emptyLesson = lesson.blocks.length === 0;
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

  const removeBlock = (id: string) => {
    const index = lesson.blocks.findIndex((block) => block.id === id);
    const block = lesson.blocks[index];
    if (!block) return;
    setLesson((l) => ({ ...l, blocks: l.blocks.filter((item) => item.id !== id) }));
    setUndoRemove({ block, index });
    if (undoTimerRef.current) clearTimeout(undoTimerRef.current);
    undoTimerRef.current = setTimeout(() => {
      setUndoRemove(null);
      undoTimerRef.current = null;
    }, 7000);
    window.setTimeout(() => {
      const next = lesson.blocks[index + 1] ?? lesson.blocks[index - 1];
      const target = next
        ? document.querySelector<HTMLButtonElement>(`#block-${next.id} .block-toggle`)
        : document.querySelector<HTMLButtonElement>('.editor-toolbar button');
      target?.focus({ preventScroll: true });
    }, 80);
  };

  const undoRemoval = () => {
    if (!undoRemove) return;
    const removed = undoRemove;
    setLesson((l) => {
      const blocks = [...l.blocks];
      blocks.splice(Math.min(removed.index, blocks.length), 0, removed.block);
      return { ...l, blocks };
    });
    revealBlock(removed.block.id);
    scrollToBlock(removed.block.id);
    setUndoRemove(null);
    if (undoTimerRef.current) {
      clearTimeout(undoTimerRef.current);
      undoTimerRef.current = null;
    }
  };

  const scrollToBlock = (id: string) => {
    window.setTimeout(() => {
      const element = document.getElementById(`block-${id}`);
      element?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      element?.querySelector<HTMLButtonElement>('.block-toggle')?.focus({ preventScroll: true });
    }, 90);
  };

  const revealBlock = (id: string) => {
    setCollapsedBlocks((current) => {
      if (!current.has(id)) return current;
      const next = new Set(current);
      next.delete(id);
      return next;
    });
  };

  const toggleBlock = (id: string) => {
    setCollapsedBlocks((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const toggleAllBlocks = () => {
    setCollapsedBlocks(allCollapsed ? new Set() : new Set(lesson.blocks.map((block) => block.id)));
  };

  const addText = (exerciseId: string) => {
    const cat = CATALOG.find((c) => c.id === exerciseId);
    if (!cat) return;
    const id = uid();
    const block: TextBlock = { type: 'text', id, exerciseId: cat.id, title: cat.title, instruction: cat.instruction };
    setLesson((l) => ({ ...l, blocks: [...l.blocks, block] }));
    revealBlock(id);
    scrollToBlock(id);
  };

  const addFreeText = () => {
    const id = uid();
    const block: TextBlock = { type: 'text', id, title: 'Novo exercício', instruction: '' };
    setLesson((l) => ({ ...l, blocks: [...l.blocks, block] }));
    revealBlock(id);
    scrollToBlock(id);
  };

  const addVocalize = () => {
    const id = uid();
    const block: VocalizeBlock = {
      type: 'vocalize', id, title: 'Novo vocalize', exercise: 'vibração de lábios',
      pattern: [0, 2, 4, 2, 0], lowMidi: 48, highMidi: 60, rangeMode: 'sounding',
      stepSemitones: 1, bpm: 72, beatsPerNote: 1,
      voltaGapBeats: DEFAULT_VOLTA_GAP_BEATS, voltaGapChord: true,
      countInBeats: DEFAULT_COUNT_IN_BEATS, direction: 'asc-desc',
    };
    setLesson((l) => ({ ...l, blocks: [...l.blocks, block] }));
    revealBlock(id);
    scrollToBlock(id);
  };

  const duplicateBlock = (index: number) => {
    const source = lesson.blocks[index];
    if (!source) return;
    const id = uid();
    const copy: Block = source.type === 'vocalize'
      ? {
        ...source, id, title: `${source.title} (cópia)`,
        pattern: [...source.pattern],
        noteBeats: source.noteBeats ? [...source.noteBeats] : undefined,
      }
      : { ...source, id, title: `${source.title} (cópia)` };
    setLesson((l) => {
      const blocks = [...l.blocks];
      blocks.splice(index + 1, 0, copy);
      return { ...l, blocks };
    });
    revealBlock(id);
    scrollToBlock(id);
  };

  const openCatalog = (target: CatalogTarget) => {
    catalogTriggerRef.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    setCatalogTarget(target);
    setCatalogQuery('');
    setCatalogCategory('Todos');
  };

  const chooseCatalog = (exercise: CatalogExercise) => {
    if (!catalogTarget) return;
    if (catalogTarget.mode === 'add') {
      addText(exercise.id);
    } else {
      const current = lesson.blocks.find((block) => block.id === catalogTarget.blockId);
      if (current?.type === 'text') {
        const currentCatalog = current.exerciseId ? catalogById(current.exerciseId) : undefined;
        const customized = current.title !== (currentCatalog?.title ?? '')
          || current.instruction !== (currentCatalog?.instruction ?? '');
        if (customized && !window.confirm('Trocar o exercício vai substituir o título e a instrução que você escreveu. Continuar?')) {
          setCatalogTarget(null);
          return;
        }
      }
      updateBlock(catalogTarget.blockId, {
        exerciseId: exercise.id,
        title: exercise.title,
        instruction: exercise.instruction,
      });
    }
    setCatalogTarget(null);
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
        {preserveRecoveredDraft && !emptyLesson && (
          <p className="card caution" role="status">
            <InfoIcon size={18} />
            <span>
              Recuperamos o seu rascunho salvo, mas ele estava incompleto (ex.: exercício recém-apagado ou padrão vazio).
              Confira os exercícios abaixo antes de gerar o link. O texto original não será sobrescrito até você fazer uma edição.
            </span>
          </p>
        )}
      </header>

      <p className="editor-step-label"><span>1</span> A lição</p>
      <section className="card">
        <div className="grid-2">
          <label className="field">
            Título da lição
            <input value={lesson.title} onChange={(e) => setLesson((l) => ({ ...l, title: e.target.value }))} placeholder="Ex.: Aquecimento — semana 3" />
          </label>
          <label className="field">
            Aluno (opcional)
            <input value={lesson.student ?? ''} onChange={(e) => setLesson((l) => ({ ...l, student: e.target.value || undefined }))} placeholder="Nome do aluno" />
          </label>
        </div>
      </section>

      <div className="editor-section-head">
        <p className="editor-step-label"><span>2</span> Exercícios</p>
        {!emptyLesson && (
          <button type="button" className="text-action" onClick={toggleAllBlocks}>
            {allCollapsed ? 'Expandir todos' : 'Recolher todos'}
          </button>
        )}
      </div>
      {!emptyLesson && (
        <div className="editor-toolbar">
          <button type="button" className="btn ghost small" onClick={() => openCatalog({ mode: 'add' })}>+ Da biblioteca</button>
          <button type="button" className="btn ghost small" onClick={addFreeText}>+ Texto livre</button>
          <button type="button" className="btn secondary small" onClick={addVocalize}>+ Vocalize</button>
        </div>
      )}
      <p className="editor-section-note">
        {lesson.blocks.length} {lesson.blocks.length === 1 ? 'exercício' : 'exercícios'}
        {' · '}{lesson.blocks.filter((block) => block.type === 'vocalize').length}
        {' '}{lesson.blocks.filter((block) => block.type === 'vocalize').length === 1 ? 'vocalize' : 'vocalizes'}
        {' · '}{lesson.blocks.filter((block) => block.type === 'text').length}
        {' '}{lesson.blocks.filter((block) => block.type === 'text').length === 1 ? 'texto' : 'textos'}
      </p>

      {emptyLesson && (
        <section className="card editor-empty">
          <span className="block-kind">Comece por aqui</span>
          <h2>Sua lição ainda não tem exercícios</h2>
          <p className="muted">Escolha um texto da biblioteca ou monte um vocalize para o aluno cantar.</p>
          <div className="editor-toolbar">
            <button type="button" className="btn ghost small" onClick={() => openCatalog({ mode: 'add' })}>+ Da biblioteca</button>
            <button type="button" className="btn ghost small" onClick={addFreeText}>+ Texto livre</button>
            <button type="button" className="btn secondary small" onClick={addVocalize}>+ Vocalize</button>
          </div>
        </section>
      )}

      {lesson.blocks.map((block, i) => {
        const isCollapsed = collapsedBlocks.has(block.id);
        const issue = blockIssueMap.get(block.id);
        const catalogEntry = block.type === 'text' && block.exerciseId ? catalogById(block.exerciseId) : undefined;
        let meta = catalogEntry?.category ?? 'Texto livre';
        if (block.type === 'vocalize') {
          try {
            const range = getSoundingRange(block);
            meta = `${patternLabel(block.pattern)} · ${formatNoteBR(range.low)}–${formatNoteBR(range.high)} · ${block.bpm} BPM`;
          } catch {
            meta = `${patternLabel(block.pattern)} · revisar padrão · ${block.bpm} BPM`;
          }
        }
        return (
          <section
            key={block.id} id={`block-${block.id}`}
            aria-labelledby={`block-title-${block.id}`}
            data-invalid={issue ? 'true' : undefined}
            className={`card block-card editor-block ${isCollapsed ? 'is-collapsed' : ''} ${issue ? 'has-issue' : ''}`}
          >
            <div className="block-top">
              <button
                type="button" className="block-toggle"
                onClick={() => toggleBlock(block.id)}
                aria-expanded={!isCollapsed} aria-controls={`block-body-${block.id}`}
              >
                <span className="step-num">{i + 1}</span>
                <span className="block-heading">
                  <span className="block-kind">{block.type === 'text' ? 'Exercício de texto' : 'Vocalize'}</span>
                  <strong id={`block-title-${block.id}`} role="heading" aria-level={2}>{block.title.trim() || 'Sem título'}</strong>
                  <span className="block-meta">{meta}</span>
                  {issue && <span className="block-issue" title={issue}>Corrigir</span>}
                </span>
                <ChevronDownIcon size={18} className={`block-chevron ${isCollapsed ? '' : 'is-open'}`} />
              </button>
              <div className="block-actions">
                <button type="button" className="icon-btn compact" disabled={i === 0} onClick={() => moveBlock(i, -1)} aria-label={`Mover ${block.title} para cima`} title="Mover para cima"><ChevronUpIcon size={18} /></button>
                <button type="button" className="icon-btn compact" disabled={i === lesson.blocks.length - 1} onClick={() => moveBlock(i, 1)} aria-label={`Mover ${block.title} para baixo`} title="Mover para baixo"><ChevronDownIcon size={18} /></button>
                <button type="button" className="text-action" onClick={() => duplicateBlock(i)} aria-label={`Duplicar ${block.title}`}>Duplicar</button>
                <button type="button" className="text-action is-danger" onClick={() => removeBlock(block.id)} aria-label={`Remover ${block.title}`}>Remover</button>
              </div>
            </div>

            <div id={`block-body-${block.id}`} className="block-body" hidden={isCollapsed}>
              {block.type === 'text' ? (
                <>
                  <div className="field">
                    <span>Exercício do catálogo</span>
                    <div className="catalog-current">
                      <div className="catalog-current-copy">
                        <strong>{catalogEntry?.title ?? 'Texto livre'}</strong>
                        <small>{catalogEntry?.category ?? 'Sem vínculo com a biblioteca'}</small>
                      </div>
                      <div className="catalog-current-actions">
                        <button type="button" className="btn ghost small" onClick={() => openCatalog({ mode: 'swap', blockId: block.id })}>
                          {catalogEntry ? 'Trocar' : 'Escolher'}
                        </button>
                        {catalogEntry && (
                          <button type="button" className="text-action" onClick={() => updateBlock(block.id, { exerciseId: undefined })}>
                            Desvincular
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                  <label className="field">
                    Título
                    <input value={block.title} onChange={(e) => updateBlock(block.id, { title: e.target.value })} />
                  </label>
                  <label className="field">
                    Instrução para o aluno
                    <textarea rows={3} value={block.instruction} onChange={(e) => updateBlock(block.id, { instruction: e.target.value })} />
                  </label>
                  {catalogEntry && (
                    <details className="catalog-readout">
                      <summary>Ver roteiro do aluno · {catalogEntry.steps.length} passos</summary>
                      <ol className="catalog-readout-steps">
                        {catalogEntry.steps.map((step) => <li key={step}>{step}</li>)}
                      </ol>
                      {catalogEntry.caution && (
                        <p className="catalog-readout-caution"><InfoIcon size={16} /><span>{catalogEntry.caution}</span></p>
                      )}
                    </details>
                  )}
                </>
              ) : (
                <VocalizeEditor block={block} onChange={(patch) => updateBlock(block.id, patch)} player={previewPlayer} />
              )}
            </div>
          </section>
        );
      })}

      {lesson.blocks.length > 0 && (
        <div className="add-row">
          <button type="button" className="btn ghost" onClick={() => openCatalog({ mode: 'add' })}>+ Da biblioteca</button>
          <button type="button" className="btn ghost" onClick={addFreeText}>+ Texto livre</button>
          <button type="button" className="btn secondary" onClick={addVocalize}>+ Vocalize</button>
        </div>
      )}

      <p className="editor-step-label"><span>3</span> Compartilhar</p>
      <section className="card link-card">
        <h2>Link do aluno</h2>
        {payload === null ? (
          <p className="caution">
            <InfoIcon size={18} />
            <span>
              {emptyLesson
                ? 'Adicione pelo menos um exercício para gerar o link do aluno.'
                : `A lição ainda não é válida: ${validationError ?? 'confira os exercícios acima.'}`}
            </span>
          </p>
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
          onClick={() => {
            if (window.confirm('Descartar o rascunho e voltar ao exemplo?')) {
              setLesson(cloneDemo());
              setUndoRemove(null);
            }
          }}
        >
          Restaurar lição de exemplo
        </button>
      </section>

      <p className="center"><a className="back-link" href="#/"><ChevronLeftIcon size={18} /> Início</a></p>

      <div className="editor-bar">
        <div className="editor-bar-inner">
          <button
            type="button" className="editor-bar-copy"
            onClick={() => {
              if (!firstIssue) return;
              revealBlock(firstIssue.block.id);
              scrollToBlock(firstIssue.block.id);
            }}
            disabled={!firstIssue}
            title={firstIssue ? `Ir para ${firstIssue.block.title}` : undefined}
          >
            <strong>
              {lesson.blocks.length} {lesson.blocks.length === 1 ? 'exercício' : 'exercícios'}
            </strong>
            <span className={blockIssues.length > 0 || emptyLesson ? 'is-danger' : isLocalLink || overBudget ? 'is-warn' : ''}>
              {emptyLesson
                ? 'Adicione um exercício para gerar o link'
                : blockIssues.length > 0
                  ? `${blockIssues.length} ${blockIssues.length === 1 ? 'exercício' : 'exercícios'} com problema${firstIssue ? ` — ${firstIssue.block.title}` : ''}`
                  : validationError
                    ? 'Revise a lição para gerar o link'
                    : isLocalLink
                      ? 'Endereço local — confira antes de copiar'
                      : overBudget ? 'Link longo — confira antes de copiar'
                        : 'Rascunho salvo · link pronto'}
            </span>
          </button>
          {payload && (
            <a
              className="btn ghost editor-preview" href={`#/a/${payload}`}
              target="_blank" rel="noopener noreferrer" title="Abrir prévia da lição"
            >
              Prévia
            </a>
          )}
          <button
            type="button" className="btn" disabled={!payload}
            onClick={copyLink}
          >
            {copied ? <><CheckIcon size={18} /> Copiado</> : 'Copiar link'}
          </button>
        </div>
      </div>

      {undoRemove && (
        <div className="editor-undo" role="status">
          <span><strong>{undoRemove.block.title}</strong> removido.</span>
          <button type="button" className="text-action" onClick={undoRemoval}>Desfazer</button>
        </div>
      )}

      {catalogTarget && (
        <div
          className="catalog-modal" role="presentation"
          onMouseDown={(event) => { if (event.target === event.currentTarget) setCatalogTarget(null); }}
        >
          <div className="catalog-panel" ref={catalogPanelRef} role="dialog" aria-modal="true" aria-labelledby="catalog-title">
            <div className="catalog-head">
              <div>
                <span className="block-kind">Biblioteca</span>
                <h2 id="catalog-title">
                  {catalogTarget.mode === 'add' ? 'Adicionar exercício' : 'Trocar exercício'}
                </h2>
                <p className="muted">Textos prontos para o aluno. Escolha um e ajuste o que quiser.</p>
              </div>
              <button type="button" className="icon-btn compact" onClick={() => setCatalogTarget(null)} aria-label="Fechar biblioteca">
                ×
              </button>
            </div>
            <label className="field catalog-search">
              Buscar por nome, categoria ou objetivo
              <input
                ref={catalogSearchRef} type="search" value={catalogQuery}
                onChange={(event) => setCatalogQuery(event.target.value)}
                placeholder="Ex.: respiração, agilidade, dicção…"
              />
            </label>
            <div className="catalog-filters" role="group" aria-label="Filtrar por categoria">
              {catalogCategories.map((category) => (
                <button
                  key={category} type="button"
                  className={`catalog-chip ${catalogCategory === category ? 'is-active' : ''}`}
                  aria-pressed={catalogCategory === category}
                  onClick={() => setCatalogCategory(category)}
                >
                  {category}
                </button>
              ))}
            </div>
            <div className="catalog-list">
              {filteredCatalog.map((exercise) => (
                <button
                  key={exercise.id} type="button" className="catalog-item"
                  aria-label={`${catalogTarget.mode === 'add' ? 'Adicionar' : 'Usar'} ${exercise.title}`}
                  onClick={() => chooseCatalog(exercise)}
                >
                  <span className="catalog-item-cat">{exercise.category}</span>
                  <strong className="catalog-item-title">{exercise.title}</strong>
                  <span className="catalog-item-copy">
                    {exercise.instruction}
                    <span className="catalog-item-foot"> · {exercise.steps.length} passos{exercise.caution ? ' · com cautela' : ''}</span>
                  </span>
                  <span className="catalog-item-action">
                    {catalogTarget.mode === 'add' ? 'Adicionar' : 'Usar este'}
                  </span>
                </button>
              ))}
              {filteredCatalog.length === 0 && (
                <p className="catalog-empty">
                  Nenhum exercício encontrado. Tente outra palavra ou toque em “Todos”.
                </p>
              )}
            </div>
            <p className="catalog-count" aria-live="polite">
              {filteredCatalog.length} de {CATALOG.length} exercícios
            </p>
          </div>
        </div>
      )}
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
  const [previewing, setPreviewing] = useState(false);
  const previewTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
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
  const removeNote = (index: number) => {
    updatePattern(
      block.pattern.filter((_, i) => i !== index),
      noteBeats.filter((_, i) => i !== index),
    );
    requestAnimationFrame(() => {
      document.querySelector<HTMLButtonElement>(`#block-body-${block.id} .degree-btn`)?.focus();
    });
  };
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
    if (previewing) {
      player.stop(false);
      setPreviewing(false);
      if (previewTimerRef.current) {
        clearTimeout(previewTimerRef.current);
        previewTimerRef.current = null;
      }
      return;
    }
    // Duas voltas quando a extensão permite: dá para ouvir a passagem e a entrada.
    const firstBase = baseRange.low;
    const secondBase = baseRange.high > baseRange.low
      ? Math.min(firstBase + block.stepSemitones, baseRange.high)
      : null;
    const bases = secondBase !== null && secondBase !== firstBase ? [firstBase, secondBase] : [firstBase];
    const withGap = bases.length > 1;
    let plan: PlaybackPlan;
    try {
      plan = buildPlaybackPlan({
        notes: bases.flatMap((base) => block.pattern.map((offset) => base + offset)),
        pattern: block.pattern,
        noteBeats,
        gapBeats: withGap ? gapBeats : 0,
        gapChord: withGap && Boolean(block.voltaGapChord),
        gapChordHits: block.voltaGapChordHits ?? 1,
      });
    } catch {
      return;
    }
    setPreviewing(true);
    if (previewTimerRef.current) clearTimeout(previewTimerRef.current);
    previewTimerRef.current = setTimeout(() => {
      setPreviewing(false);
      previewTimerRef.current = null;
    }, Math.max(1200, (planDurationSeconds(plan, block.bpm, block.countInBeats) + 0.6) * 1000));
    player.playPlan(plan, block.bpm, {
      onEnd: () => {
        setPreviewing(false);
        if (previewTimerRef.current) {
          clearTimeout(previewTimerRef.current);
          previewTimerRef.current = null;
        }
      },
      onError: () => setPreviewing(false),
    }, block.countInBeats);
  };

  return (
    <>
      <label className="field">
        Título
        <input value={block.title} onChange={(e) => onChange({ title: e.target.value })} />
      </label>
      <label className="field">
        Som do exercício (ex.: vibração de lábios / brrr, contagem)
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
        <small className="muted pattern-hint">Toque numa nota do padrão para removê-la.</small>
        <div
          className="pattern-row" role="group"
          aria-label={`Padrão atual: ${patternLabel(block.pattern)}`}
          aria-describedby={error ? `pattern-error-${block.id}` : undefined}
        >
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
        {error && (
          <p className="caution inline-caution" id={`pattern-error-${block.id}`}>
            <InfoIcon size={18} /><span>{error}</span>
          </p>
        )}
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
        <details className="degree-theory">
          <summary>Entender os graus</summary>
          <p className="muted degree-help">
            7↓ é um semitom abaixo da base (sétimo grau); 2↓ é a segunda uma oitava abaixo
            (soa uma sétima abaixo). 9 é a nona; 12 é a oitava e a quinta acima.
          </p>
        </details>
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
            onClick={() => {
              if (block.pattern.length === 2 && block.pattern[0] === 0 && block.pattern[1] === 2) return;
              if (window.confirm('Recomeçar o padrão em 1·2? As durações por nota serão reiniciadas.')) {
                updatePattern([0, 2], [block.beatsPerNote, block.beatsPerNote]);
              }
            }}
          >
            Recomeçar
          </button>
          <button
            type="button" className={`btn small ${previewing ? 'is-on' : ''}`}
            onClick={preview} aria-pressed={previewing} disabled={Boolean(error) || block.pattern.length === 0}
          >
            {previewing ? <StopIcon size={16} /> : <PlayIcon size={16} />}
            {previewing ? 'Parar' : gapBeats > 0 && baseRange.high > baseRange.low ? 'Ouvir com passagem' : 'Ouvir padrão'}
          </button>
          <span className="sr-only" role="status">
            {previewing ? 'Tocando prévia do exercício.' : ''}
          </span>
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
        A extensão é a região que o aluno canta
        <select value={block.rangeMode} onChange={(e) => onChange({ rangeMode: e.target.value as VocalizeBlock['rangeMode'] })}>
          <option value="sounding">A nota mais grave e a mais aguda cantadas</option>
          <option value="base">A primeira e a última base do exercício</option>
        </select>
        <small className="muted">
          {block.rangeMode === 'sounding'
            ? 'Você define exatamente o ponto mais grave e o mais agudo que o aluno vai ouvir.'
            : 'Você define a primeira e a última tônica; o desenho do exercício pode ir além delas.'}
        </small>
      </label>

      <div className="grid-2">
        <label className="field">
          {block.rangeMode === 'sounding' ? 'Nota cantada mais grave' : 'Primeira nota-base'}
          <div className="range-input">
            <select value={block.lowMidi} onChange={(e) => onChange({ lowMidi: Number(e.target.value) })}>
              {NOTE_OPTIONS.map((m) => <option key={m} value={m}>{formatNoteBR(m)}</option>)}
            </select>
            <button
              type="button" className="range-listen" onClick={() => player.previewNote(block.lowMidi)}
              aria-label={`Ouvir ${formatNoteBR(block.lowMidi)}`} title="Ouvir esta nota"
            >
              <VolumeIcon size={17} />
            </button>
          </div>
        </label>
        <label className="field">
          {block.rangeMode === 'sounding' ? 'Nota cantada mais aguda' : 'Última nota-base'}
          <div className="range-input">
            <select value={block.highMidi} onChange={(e) => onChange({ highMidi: Number(e.target.value) })}>
              {NOTE_OPTIONS.filter((m) => m > block.lowMidi).map((m) => <option key={m} value={m}>{formatNoteBR(m)}</option>)}
              {block.highMidi <= block.lowMidi && (
                <option value={block.highMidi}>{formatNoteBR(block.highMidi)} (ajustar)</option>
              )}
            </select>
            <button
              type="button" className="range-listen" onClick={() => player.previewNote(block.highMidi)}
              aria-label={`Ouvir ${formatNoteBR(block.highMidi)}`} title="Ouvir esta nota"
            >
              <VolumeIcon size={17} />
            </button>
          </div>
        </label>
        <p className="range-summary">
          O aluno canta de <strong>{formatNoteBR(soundingRange.low)}</strong> a <strong>{formatNoteBR(soundingRange.high)}</strong>
          {rangesDiffer && ` · bases ${formatNoteBR(baseRange.low)} → ${formatNoteBR(baseRange.high)}`}
        </p>
        <label className="field">
          Passo entre voltas
          <select value={block.stepSemitones} onChange={(e) => onChange({ stepSemitones: Number(e.target.value) })}>
            <option value={1}>Meio tom (cromático)</option>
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
          Velocidade
          <div className="bpm-row">
            <input
              type="range" min={30} max={240} step={1} value={block.bpm}
              onChange={(e) => onChange({ bpm: Number(e.target.value) })}
            />
            <input
              type="number" min={30} max={240} step={1} value={block.bpm}
              className="bpm-number" aria-label="BPM exato"
              onChange={(e) => {
                const value = Math.round(Number(e.target.value));
                if (Number.isFinite(value)) onChange({ bpm: Math.min(240, Math.max(30, value)) });
              }}
            />
            <span className="bpm-unit">BPM</span>
          </div>
          <small className="muted">De 30 a 240 BPM; o campo numérico ajusta o valor exato.</small>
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

      {!error && (
        <div className="muted">
          <p>
            Sequência completa: {notes.length} notas em {roundCount} {roundCount === 1 ? 'volta' : 'voltas'}
            {gapBeats > 0 && roundCount > 1
              ? ` · ${roundCount - 1} ${roundCount - 1 === 1 ? 'passagem' : 'passagens'} de ${formatBeats(gapBeats)}`
              : ''}
            {' '}· {block.countInBeats > 0 ? `${block.countInBeats} cliques de preparação` : 'sem contagem'} · ≈{formatApproxDuration(roundedSeconds)}
          </p>
          {baseRange.low === baseRange.high && (
            <p>O padrão já ocupa toda a extensão. Aumente o agudo se quiser repetir o exercício em outras bases.</p>
          )}
        </div>
      )}
    </>
  );
}
