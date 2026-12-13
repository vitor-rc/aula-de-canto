// Scheduler de áudio WebAudio com lookahead (relógio do AudioContext),
// piano amostrado com fallback para voz sintetizada. Desacoplado de React.

import {
  PIANO_ACCENT_GAIN,
  PianoSampler,
  type PianoLoadProgress,
  type PianoLoadResult,
} from './piano';
import {
  BREATH_CHORD_GAIN,
  buildPlaybackPlan,
  gapHitWindows,
  midiToFreq,
  noteDurationSeconds,
  type PlaybackPlan,
} from './vocalize';

export interface PlayCallbacks {
  /** countdown: 3, 2, 1 (ou 4, 3, 2, 1 em links legados com countInBeats=4). */
  onCountIn?: (countdown: number, total: number) => void;
  onNote?: (index: number, midi: number) => void;
  /** Começo de uma passagem entre voltas; índice da última nota cantada. */
  onGap?: (afterNoteIndex: number) => void;
  onEnd?: () => void;
  onInterrupt?: () => void;
  onError?: (message: string) => void;
}

const LOOKAHEAD_S = 0.12;
/** Evento atrasado além disso (ex.: volta do background) é pulado, não rajado. */
const LATE_EVENT_S = 0.15;
const TIMER_MS = 25;
const RESUME_TIMEOUT_MS = 2000;
const AUDIO_NOT_READY_MSG = 'O navegador não liberou o áudio.';

interface VoiceNodes {
  osc: OscillatorNode;
  harm: OscillatorNode;
  harmGain: GainNode;
  filter: BiquadFilterNode;
  gain: GainNode;
}

interface ClickVoice {
  noise: AudioBufferSourceNode;
  sine: OscillatorNode;
  nodes: AudioNode[];
}

export class VocalizePlayer {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private piano: PianoSampler | null = null;
  private pianoAvailable = false;
  private noiseBuffer: AudioBuffer | null = null;
  private clickVoices = new Set<ClickVoice>();
  private timer: ReturnType<typeof setInterval> | null = null;
  private resumeTimer: ReturnType<typeof setTimeout> | null = null;
  private uiTimeouts: ReturnType<typeof setTimeout>[] = [];
  private voices = new Set<VoiceNodes>();
  private callbacks: PlayCallbacks = {};
  private playGeneration = 0;
  private started = false;
  private onVisibilityChange: (() => void) | null = null;
  playing = false;
  volume = 0.8;
  /** Exposto para testes/diagnóstico: motor efetivamente escolhido no último play. */
  lastEngine: 'piano' | 'synth' | null = null;

  private ensureContext(): AudioContext {
    if (!this.ctx) {
      // iOS/Safari: pede sessão 'playback' para a chave de silencioso não mutar o guia.
      try {
        const nav = globalThis.navigator as unknown as { audioSession?: { type: string } } | undefined;
        if (nav?.audioSession) nav.audioSession.type = 'playback';
      } catch { /* API não existe neste navegador — segue o fluxo padrão */ }
      const ACCtor = globalThis.AudioContext
        ?? (globalThis as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!ACCtor) throw new Error('Áudio não suportado neste navegador.');
      const ctx = new ACCtor();
      this.ctx = ctx;
      this.master = ctx.createGain();
      this.master.gain.value = this.volume;
      this.master.connect(ctx.destination);
      ctx.onstatechange = () => {
        // Só reage a interrupção de uma reprodução já iniciada. Antes do start,
        // quem cuida do resume pendente é o próprio play (com watchdog).
        if (ctx !== this.ctx || !this.playing || !this.started || ctx.state === 'running') return;
        const generation = this.playGeneration;
        const cb = this.callbacks;
        this.resumeForPlayback(ctx, generation, cb, () => undefined);
      };
    }
    return this.ctx;
  }

  setVolume(v: number) {
    this.volume = Math.min(1, Math.max(0, v));
    if (this.master && this.ctx) this.master.gain.setValueAtTime(this.volume, this.ctx.currentTime);
  }

  /**
   * Pré-carrega as raízes necessárias. Pode criar o AudioContext suspenso no
   * mount; o resume continua acontecendo no gesto de play. Não inicia áudio.
   */
  async preloadPiano(
    midis: number[],
    onProgress?: (progress: PianoLoadProgress) => void,
  ): Promise<PianoLoadResult> {
    const ctx = this.ensureContext();
    if (!this.master) throw new Error('Áudio não inicializado.');
    if (!this.piano) this.piano = new PianoSampler(ctx, this.master);
    const sampler = this.piano;
    try {
      const result = await sampler.load(midis, onProgress);
      // Se dispose/troca ocorreu durante o load, o sampler antigo não pode
      // sobrescrever o estado de um sampler novo.
      if (this.piano === sampler) {
        this.pianoAvailable = result.failed.length === 0 && sampler.isReadyFor(midis);
      }
      return result;
    } catch (e) {
      if (this.piano === sampler) this.pianoAvailable = false;
      throw e;
    }
  }

  /** Toca uma nota isolada (preview). Usa piano se já estiver carregado. */
  previewNote(midi: number, seconds = 0.45) {
    try {
      const ctx = this.ensureContext();
      void ctx.resume().catch(() => undefined);
      const engine = this.pianoAvailable && this.piano?.isReadyFor([midi]) ? 'piano' : 'synth';
      if (engine === 'piano' && this.piano?.start(midi, ctx.currentTime + 0.02, seconds, 1)) return;
      this.scheduleTone(midi, ctx.currentTime + 0.02, seconds);
    } catch { /* preview é opcional: silêncio é aceitável */ }
  }

  /** Atalho para uma sequência uniforme (preview, testes e links antigos). */
  play(notes: number[], bpm: number, beatsPerNote: number, cb: PlayCallbacks = {}, countInBeats = 0) {
    const plan = buildPlaybackPlan({
      notes,
      pattern: [0],
      noteBeats: [beatsPerNote],
      gapBeats: 0,
    });
    this.playPlan(plan, bpm, cb, countInBeats);
  }

  /**
   * Toca uma linha do tempo já expandida: notas com durações próprias e
   * passagens (pausa/acorde) entre voltas. O relógio continua sendo o do
   * AudioContext; `setTimeout` só reflete eventos na UI.
   */
  playPlan(plan: PlaybackPlan, bpm: number, cb: PlayCallbacks = {}, countInBeats = 0) {
    const events = plan.events;
    if (events.length === 0) {
      this.stop(false);
      cb.onEnd?.();
      return;
    }
    this.stop(false);
    let ctx: AudioContext;
    try {
      ctx = this.ensureContext();
    } catch (e) {
      cb.onError?.(e instanceof Error ? e.message : 'Não foi possível iniciar o áudio.');
      return;
    }

    const beatDuration = noteDurationSeconds(bpm, 1);
    const countIn = Number.isFinite(countInBeats) ? Math.max(0, Math.min(8, Math.round(countInBeats))) : 0;
    const eventStartBeats: number[] = [];
    let totalBeats = 0;
    for (const event of events) {
      eventStartBeats.push(totalBeats);
      totalBeats += event.beats;
    }
    const allMidis = events.flatMap((event) => (event.kind === 'note' ? [event.midi] : event.chords.flat()));
    const generation = ++this.playGeneration;
    this.callbacks = cb;
    this.playing = true;
    this.started = false;
    // Escuta desde já: esconder a aba durante um resume pendente também interrompe.
    this.listenVisibility();

    const fail = (message: string) => this.failPlayback(generation, cb, message);
    let engine: 'piano' | 'synth' =
      this.pianoAvailable && this.piano?.isReadyFor(allMidis) ? 'piano' : 'synth';
    this.lastEngine = engine;

    const start = () => {
      if (generation !== this.playGeneration || !this.playing || this.started) return;
      this.clearResumeTimer();
      if (typeof document !== 'undefined' && document.visibilityState === 'hidden') {
        this.stop(false);
        cb.onInterrupt?.();
        return;
      }
      if (ctx.state !== 'running') {
        fail(AUDIO_NOT_READY_MSG);
        return;
      }
      this.started = true;

      let eventIndex = 0;
      let endScheduled = false;
      const baseTime = ctx.currentTime + 0.06;
      // A primeira nota entra no tempo seguinte ao "1" do count-in.
      const notesStartTime = baseTime + countIn * beatDuration;
      const eventTimes = eventStartBeats.map((beats) => notesStartTime + beats * beatDuration);
      const endTime = notesStartTime + totalBeats * beatDuration;

      for (let beat = 0; beat < countIn; beat++) {
        const at = baseTime + beat * beatDuration;
        this.scheduleClick(at, beat === countIn - 1);
        if (cb.onCountIn) {
          const delay = Math.max(0, (at - ctx.currentTime) * 1000);
          const t = setTimeout(() => {
            if (generation !== this.playGeneration || !this.playing) return;
            cb.onCountIn!(countIn - beat, countIn);
          }, delay);
          this.uiTimeouts.push(t);
        }
      }

      const finish = () => {
        if (this.timer) { clearInterval(this.timer); this.timer = null; }
        const endDelay = Math.max(0, (endTime - ctx.currentTime) * 1000);
        const t = setTimeout(() => {
          if (generation !== this.playGeneration) return;
          this.clearResumeTimer();
          this.unlistenVisibility();
          this.playing = false;
          this.started = false;
          const ended = this.callbacks;
          this.callbacks = {};
          ended.onEnd?.();
        }, endDelay);
        this.uiTimeouts.push(t);
      };

      const tick = () => {
        try {
          const now = ctx.currentTime;
          // Voltou de background com o timer estrangulado: pula eventos vencidos
          // em vez de agendar uma rajada com horários no passado.
          while (eventIndex < events.length && eventTimes[eventIndex] < now - LATE_EVENT_S) {
            eventIndex++;
          }
          while (eventIndex < events.length && eventTimes[eventIndex] < now + LOOKAHEAD_S) {
            const event = events[eventIndex];
            const at = Math.max(eventTimes[eventIndex], now + 0.005);
            const duration = event.beats * beatDuration;
            if (event.kind === 'note') {
              const accent = event.noteIndex === 0;
              const playedByPiano =
                engine === 'piano' && this.piano?.start(event.midi, at, duration, accent ? PIANO_ACCENT_GAIN : 1);
              if (!playedByPiano) {
                if (engine === 'piano') {
                  // Se uma amostra falhar no meio, cai para o synth sem interromper o exercício.
                  engine = 'synth';
                  this.lastEngine = 'synth';
                }
                this.scheduleTone(event.midi, at, duration, accent ? 1.08 : 1);
              }
              if (cb.onNote) {
                const delay = Math.max(0, (at - now) * 1000);
                const t = setTimeout(() => {
                  if (generation !== this.playGeneration || !this.playing) return;
                  cb.onNote!(event.noteIndex, event.midi);
                }, delay);
                this.uiTimeouts.push(t);
              }
            } else {
              if (event.chords.length > 0) {
                const windows = gapHitWindows(event.beats, event.chords.length);
                // Um ataque sustenta a próxima base; dois fazem a transição
                // anterior → próxima, com o segundo durando o dobro do primeiro.
                for (let hit = 0; hit < windows.length; hit++) {
                  const window = windows[hit];
                  const hitAt = at + window.offsetBeats * beatDuration;
                  const hitDuration = window.durationBeats * beatDuration;
                  for (const midi of event.chords[hit] ?? []) {
                    const playedByPiano =
                      engine === 'piano' && this.piano?.start(midi, hitAt, hitDuration, BREATH_CHORD_GAIN);
                    if (!playedByPiano) {
                      if (engine === 'piano') {
                        engine = 'synth';
                        this.lastEngine = 'synth';
                      }
                      // No synth as quatro vozes somam em fase: segura um pouco mais.
                      this.scheduleTone(midi, hitAt, hitDuration, BREATH_CHORD_GAIN * 0.55);
                    }
                  }
                }
              }
              if (cb.onGap) {
                const delay = Math.max(0, (at - now) * 1000);
                const t = setTimeout(() => {
                  if (generation !== this.playGeneration || !this.playing) return;
                  cb.onGap!(event.afterNoteIndex);
                }, delay);
                this.uiTimeouts.push(t);
              }
            }
            eventIndex++;
          }
          if (eventIndex >= events.length && !endScheduled) {
            endScheduled = true;
            finish();
          }
        } catch (e) {
          fail(e instanceof Error ? e.message : 'Não foi possível tocar o exercício.');
        }
      };
      tick();
      if (this.playing && eventIndex < events.length) this.timer = setInterval(tick, TIMER_MS);
    };

    // Uma exceção ao criar nós (contexto fechado no meio, etc.) não pode deixar
    // playing=true sem timer nem callbacks.
    const startSafely = () => {
      try {
        start();
      } catch (e) {
        fail(e instanceof Error ? e.message : 'Não foi possível tocar o exercício.');
      }
    };

    if (ctx.state === 'running') {
      startSafely();
      return;
    }
    // Safari/iOS: só inicia relógio e callbacks depois que o contexto estiver running.
    this.resumeForPlayback(ctx, generation, cb, startSafely);
  }

  private failPlayback(generation: number, cb: PlayCallbacks, message: string) {
    if (generation !== this.playGeneration || !this.playing) return;
    this.stop(false);
    cb.onError?.(message);
  }

  /**
   * Espera o resume, mas nunca indefinidamente: se o navegador não mudar para
   * 'running' (nem resolver/rejeitar a promise), o watchdog encerra com onError.
   */
  private resumeForPlayback(
    ctx: AudioContext,
    generation: number,
    cb: PlayCallbacks,
    onReady: () => void,
  ) {
    this.clearResumeTimer();
    const fail = (message: string) => {
      if (generation !== this.playGeneration || !this.playing) return;
      if (ctx.state === 'running') {
        // Rejeição atrasada de um resume que já se recuperou: segue o jogo.
        this.clearResumeTimer();
        onReady();
        return;
      }
      this.failPlayback(generation, cb, message);
    };

    this.resumeTimer = setTimeout(() => {
      this.resumeTimer = null;
      if (generation !== this.playGeneration || !this.playing) return;
      if (ctx.state === 'running') { onReady(); return; }
      this.failPlayback(generation, cb, AUDIO_NOT_READY_MSG);
    }, RESUME_TIMEOUT_MS);

    const ready = () => {
      if (generation !== this.playGeneration || !this.playing) return;
      this.clearResumeTimer();
      if (ctx.state !== 'running') {
        this.failPlayback(generation, cb, AUDIO_NOT_READY_MSG);
        return;
      }
      onReady();
    };

    try {
      void ctx.resume()
        .then(ready)
        .catch((e) => fail(e instanceof Error ? e.message : 'Não foi possível liberar o áudio.'));
    } catch (e) {
      fail(e instanceof Error ? e.message : 'Não foi possível liberar o áudio.');
    }
  }

  private clearResumeTimer() {
    if (this.resumeTimer) {
      clearTimeout(this.resumeTimer);
      this.resumeTimer = null;
    }
  }

  stop(_notify = true) {
    this.playGeneration++; // invalida também um resume() ainda pendente
    this.clearResumeTimer();
    if (this.timer) { clearInterval(this.timer); this.timer = null; }
    for (const t of this.uiTimeouts) clearTimeout(t);
    this.uiTimeouts = [];
    this.unlistenVisibility();
    for (const voice of [...this.voices]) this.destroyVoice(voice);
    for (const voice of [...this.clickVoices]) this.destroyClickVoice(voice);
    this.piano?.stopAll();
    this.playing = false;
    this.started = false;
    this.callbacks = {};
  }

  /** Fecha o AudioContext (limite de contextos simultâneos no iOS/Safari). */
  dispose() {
    this.stop(false);
    this.piano?.dispose();
    this.piano = null;
    this.pianoAvailable = false;
    this.noiseBuffer = null;
    this.lastEngine = null;
    if (this.ctx) {
      const ctx = this.ctx;
      this.ctx = null;
      this.master = null;
      void ctx.close().catch(() => undefined);
    }
  }

  private listenVisibility() {
    if (typeof document === 'undefined' || this.onVisibilityChange) return;
    this.onVisibilityChange = () => {
      // App em background: para limpo em vez de "tocar" mudo com a UI avançando.
      if (document.visibilityState === 'hidden' && this.playing) {
        const cb = this.callbacks;
        this.stop(false);
        cb.onInterrupt?.();
      } else if (document.visibilityState === 'visible' && this.playing && this.started) {
        const ctx = this.ctx;
        if (ctx && ctx.state !== 'running') {
          this.resumeForPlayback(ctx, this.playGeneration, this.callbacks, () => undefined);
        }
      }
    };
    document.addEventListener('visibilitychange', this.onVisibilityChange);
  }

  private unlistenVisibility() {
    if (this.onVisibilityChange && typeof document !== 'undefined') {
      document.removeEventListener('visibilitychange', this.onVisibilityChange);
    }
    this.onVisibilityChange = null;
  }

  /**
   * Clique seco e percussivo do count-in: ruído passa-banda em ~3 kHz + seno
   * curtíssimo. O último tempo é acentuado. Deliberadamente distinto do piano.
   */
  private scheduleClick(at: number, accent: boolean) {
    const ctx = this.ctx!;
    const noise = ctx.createBufferSource();
    noise.buffer = this.getClickNoiseBuffer(ctx);
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 3000;
    filter.Q.value = 0.9;
    const gain = ctx.createGain();
    const peak = accent ? 0.6 : 0.38;
    gain.gain.setValueAtTime(0, at);
    gain.gain.linearRampToValueAtTime(peak, at + 0.002);
    gain.gain.linearRampToValueAtTime(0, at + 0.045);
    noise.connect(filter);
    filter.connect(gain);
    gain.connect(this.master!);

    const sine = ctx.createOscillator();
    sine.type = 'sine';
    sine.frequency.value = accent ? 2400 : 1800;
    const sineGain = ctx.createGain();
    sineGain.gain.setValueAtTime(0, at);
    sineGain.gain.linearRampToValueAtTime(accent ? 0.22 : 0.14, at + 0.002);
    sineGain.gain.linearRampToValueAtTime(0, at + 0.03);
    sine.connect(sineGain);
    sineGain.connect(this.master!);

    const voice: ClickVoice = {
      noise, sine, nodes: [noise, filter, gain, sine, sineGain],
    };
    this.clickVoices.add(voice);
    noise.onended = () => this.destroyClickVoice(voice);
    noise.start(at);
    noise.stop(at + 0.06);
    sine.start(at);
    sine.stop(at + 0.04);
  }

  private getClickNoiseBuffer(ctx: AudioContext): AudioBuffer {
    if (!this.noiseBuffer) {
      const length = Math.max(1, Math.floor(ctx.sampleRate * 0.06));
      const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < length; i++) data[i] = Math.random() * 2 - 1;
      this.noiseBuffer = buffer;
    }
    return this.noiseBuffer;
  }

  private destroyClickVoice(voice: ClickVoice) {
    if (!this.clickVoices.delete(voice)) return;
    try { voice.noise.stop(); } catch { /* já terminou */ }
    try { voice.sine.stop(); } catch { /* já terminou */ }
    for (const node of voice.nodes) {
      try { node.disconnect(); } catch { /* já desconectado */ }
    }
  }

  private destroyVoice(voice: VoiceNodes) {
    this.voices.delete(voice);
    try { voice.osc.stop(); } catch { /* já terminou */ }
    try { voice.harm.stop(); } catch { /* já terminou */ }
    for (const node of [voice.osc, voice.harm, voice.harmGain, voice.filter, voice.gain]) {
      try { node.disconnect(); } catch { /* já desconectado */ }
    }
  }

  private scheduleTone(midi: number, at: number, duration: number, gainScale = 1) {
    const ctx = this.ctx!;
    const osc = ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.value = midiToFreq(midi);
    // Harmônico suave em seno, uma oitava acima, bem baixo — clareza sem aspereza.
    const harm = ctx.createOscillator();
    harm.type = 'sine';
    harm.frequency.value = midiToFreq(midi) * 2;

    const gain = ctx.createGain();
    const harmGain = ctx.createGain();
    harmGain.gain.value = 0.12;
    const attack = Math.min(0.03, duration * 0.15);
    const releaseAt = Math.max(at + attack, at + duration - Math.min(0.08, duration * 0.25));
    const peak = 0.85 * gainScale;
    gain.gain.setValueAtTime(0, at);
    gain.gain.linearRampToValueAtTime(peak, at + attack);
    gain.gain.setValueAtTime(peak, releaseAt);
    gain.gain.linearRampToValueAtTime(0, at + duration);

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 3200;

    osc.connect(filter);
    harm.connect(harmGain).connect(filter);
    filter.connect(gain).connect(this.master!);
    const voice: VoiceNodes = { osc, harm, harmGain, filter, gain };
    this.voices.add(voice);
    osc.start(at); harm.start(at);
    osc.stop(at + duration + 0.05); harm.stop(at + duration + 0.05);
    osc.onended = () => this.destroyVoice(voice);
  }
}
