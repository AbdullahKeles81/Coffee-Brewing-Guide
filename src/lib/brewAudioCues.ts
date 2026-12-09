import { TRANSLATIONS } from '../i18n/translations.ts';
import { defaultAdditionGrams, formatVesselInstruction } from './pourSequences.ts';
import type { BrewEquipmentKind, BrewMilestone, BrewStageKind, Language } from '../types/brew.ts';

export type BrewCueKind =
  | 'start'
  | 'countdown_tick'
  | 'dose'
  | 'pour'
  | 'wait'
  | 'agitate'
  | 'steep'
  | 'release'
  | 'plunge'
  | 'ice'
  | 'bypass'
  | 'serve'
  | 'complete';

export interface BrewCueEvent {
  kind: BrewCueKind;
  stepIndex: number;
  secondsRemaining?: number;
  milestone?: BrewMilestone;
}

export function stageKindToCueKind(
  stageKind?: BrewStageKind,
  pourAmountGrams = 0
): BrewCueKind {
  switch (stageKind) {
    case 'add_ice': return 'ice';
    case 'bypass_water': return 'bypass';
    case 'serve_cup': return 'serve';
    case 'dose_coffee':
      return 'dose';
    case 'pour_water':
      return 'pour';
    case 'swirl':
    case 'stir':
    case 'break_crust':
      return 'agitate';
    case 'steep':
      return 'steep';
    case 'release':
      return 'release';
    case 'plunge':
      return 'plunge';
    default:
      return pourAmountGrams > 0 ? 'pour' : 'steep';
  }
}

/**
 * Pure deterministic scheduler evaluated on every 1-second timer tick.
 * Emits:
 * - `'complete'` when final milestone reaches targetDurationSec
 * - step transition cue (`'dose' | 'pour' | 'agitate' | 'steep' | 'release' | 'plunge'`) on milestone boundary
 * - `'countdown_tick'` at 3, 2, 1 seconds before the next step boundary or brew completion
 */
export function resolveBrewTickCue(
  nextElapsedSec: number,
  milestones: BrewMilestone[],
  activeStepIdx: number,
  targetDurationSec: number
): BrewCueEvent | null {
  if (milestones.length === 0) return null;
  const clampedIdx = Math.min(Math.max(0, activeStepIdx), milestones.length - 1);
  const currentMilestone = milestones[clampedIdx];
  const isFinalStep = clampedIdx >= milestones.length - 1;

  // 1. Final completion boundary
  if (isFinalStep && nextElapsedSec >= targetDurationSec) {
    return { kind: 'complete', stepIndex: clampedIdx };
  }

  // 2. Next milestone transition boundary
  if (!isFinalStep && nextElapsedSec >= currentMilestone.endSec) {
    const nextIdx = clampedIdx + 1;
    const nextMilestone = milestones[nextIdx];
    return {
      kind: stageKindToCueKind(nextMilestone.stageKind, nextMilestone.pourAmountGrams),
      stepIndex: nextIdx,
      milestone: nextMilestone,
    };
  }

  // 3. Pour-to-wait/bloom sub-phase transition within the current pour milestone
  if (
    currentMilestone.stageKind === 'pour_water' &&
    currentMilestone.pourEndSec !== undefined &&
    currentMilestone.pourEndSec < currentMilestone.endSec
  ) {
    const waitDur =
      currentMilestone.waitDurationSec ??
      Math.max(0, currentMilestone.endSec - currentMilestone.pourEndSec);
    if (waitDur > 0 && nextElapsedSec === currentMilestone.pourEndSec) {
      return {
        kind: 'wait',
        stepIndex: clampedIdx,
        milestone: currentMilestone,
      };
    }
  }

  // 4. 3-2-1 seconds heads-up countdown tick before upcoming boundary
  const boundarySec = isFinalStep ? targetDurationSec : currentMilestone.endSec;
  const remaining = boundarySec - nextElapsedSec;
  if (remaining >= 1 && remaining <= 3) {
    return {
      kind: 'countdown_tick',
      stepIndex: clampedIdx,
      secondsRemaining: remaining,
    };
  }

  return null;
}

/**
 * Generates concise, natural hands-free voice callouts in English or Turkish.
 */
export function formatVoiceCallout(
  kind: BrewCueKind,
  lang: Language,
  opts: { coffeeGrams: number; milestone?: BrewMilestone; equipment?: BrewEquipmentKind }
): string | null {
  const { coffeeGrams, milestone } = opts;
  const targetG = milestone ? Math.round(milestone.targetWeightGrams) : 0;
  const stageKind = milestone?.stageKind;
  const waitSec = milestone?.waitDurationSec ?? 0;
  const isBloomStep = Boolean(
    milestone && /bloom|ön demleme|degassing/i.test(`${milestone.id} ${milestone.title} ${milestone.phaseSubtitle}`)
  );

  if (kind === 'ice' || kind === 'bypass' || kind === 'serve') {
    const stage = kind === 'ice' ? 'add_ice' : kind === 'bypass' ? 'bypass_water' : 'serve_cup';
    const target = milestone?.targetVessel ?? 'carafe';
    return formatVesselInstruction(TRANSLATIONS[lang].vesselStage[stage].cue, lang,
      opts.equipment ?? 'v60', target, milestone?.amountGrams ?? defaultAdditionGrams(stage, target));
  }

  if (lang === 'tr') {
    switch (kind) {
      case 'dose':
        return `${coffeeGrams} gram kahve ekleyin ve tartıyı sıfırlayın.`;
      case 'pour':
        return targetG > 0 ? `${targetG} grama kadar su dökün.` : 'Suyu yavaşça dökün.';
      case 'wait':
        if (isBloomStep) {
          return waitSec > 0
            ? `Döküşü durdurun ve ${waitSec} saniye bloom için bekleyin.`
            : 'Döküşü durdurun ve bloom için bekleyin.';
        }
        return waitSec > 0
          ? `Döküşü durdurun ve ${waitSec} saniye bekleyin.`
          : 'Döküşü durdurun ve süzülmesini bekleyin.';
      case 'agitate':
        if (stageKind === 'swirl') return 'Demleyiciyi nazikçe çalkalayın.';
        if (stageKind === 'break_crust') return 'Kabuğu kırın ve yüzeydeki köpüğü alın.';
        return 'Kahveyi kaşıkla nazikçe karıştırın.';
      case 'steep':
        return 'Döküşü durdurun ve demlenmeye bırakın.';
      case 'release':
        return 'Demleyiciyi sürahinin üzerine yerleştirip valfi açın.';
      case 'plunge':
        return 'Pistonu yavaşça aşağı indirin.';
      case 'complete':
        return 'Kahveniz hazır. Afiyet olsun.';
      default:
        return null;
    }
  }

  switch (kind) {
    case 'dose':
      return `Add ${coffeeGrams} grams of coffee, then tare the scale.`;
    case 'pour':
      return targetG > 0 ? `Pour water to ${targetG} grams.` : 'Pour water gently.';
    case 'wait':
      if (isBloomStep) {
        return waitSec > 0
          ? `Stop pouring and let bloom for ${waitSec} seconds.`
          : 'Stop pouring and let bloom.';
      }
      return waitSec > 0
        ? `Stop pouring and wait ${waitSec} seconds.`
        : 'Stop pouring and let draw down.';
    case 'agitate':
      if (stageKind === 'swirl') return 'Give the brewer a gentle swirl now.';
      if (stageKind === 'break_crust') return 'Break the crust gently and skim the foam.';
      return 'Stir the grounds gently now.';
    case 'steep':
      return 'Pause pouring and steep.';
    case 'release':
      return 'Place dripper on the carafe to release the valve.';
    case 'plunge':
      return 'Press the plunger down slowly.';
    case 'complete':
      return 'Coffee is ready. Enjoy your brew.';
    default:
      return null;
  }
}

// ============================================================================
// Procedural Web Audio API Chime Synthesizer (zero external audio files / 404s)
// ============================================================================

let sharedAudioCtx: AudioContext | null = null;

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AudioCtx) return null;
  if (!sharedAudioCtx) {
    sharedAudioCtx = new AudioCtx();
  }
  if (sharedAudioCtx.state === 'suspended') {
    void sharedAudioCtx.resume().catch(() => {});
  }
  return sharedAudioCtx;
}

interface ToneSpec {
  freq: number;
  delay: number;
  duration: number;
  gain: number;
  type: OscillatorType;
  overtoneGain?: number;
}

const CUE_TONES: Record<BrewCueKind, ToneSpec[]> = {
  ice: [
    { freq: 1568, delay: 0, duration: 0.12, gain: 0.09, type: 'triangle' },
    { freq: 2093, delay: 0.10, duration: 0.18, gain: 0.07, type: 'sine' },
  ],
  bypass: [
    { freq: 494, delay: 0, duration: 0.25, gain: 0.12, type: 'sine' },
    { freq: 740, delay: 0.16, duration: 0.34, gain: 0.12, type: 'sine' },
  ],
  serve: [
    { freq: 784, delay: 0, duration: 0.24, gain: 0.12, type: 'triangle' },
    { freq: 523, delay: 0.16, duration: 0.4, gain: 0.11, type: 'sine' },
  ],
  countdown_tick: [
    { freq: 880, delay: 0, duration: 0.065, gain: 0.08, type: 'triangle' },
  ],
  start: [
    { freq: 523.25, delay: 0, duration: 0.28, gain: 0.14, type: 'sine', overtoneGain: 0.035 },
    { freq: 783.99, delay: 0.13, duration: 0.36, gain: 0.15, type: 'sine', overtoneGain: 0.04 },
  ],
  dose: [
    { freq: 587.33, delay: 0, duration: 0.22, gain: 0.13, type: 'triangle', overtoneGain: 0.02 },
    { freq: 880.0, delay: 0.14, duration: 0.34, gain: 0.14, type: 'sine', overtoneGain: 0.03 },
  ],
  pour: [
    { freq: 659.25, delay: 0, duration: 0.28, gain: 0.14, type: 'sine', overtoneGain: 0.04 },
    { freq: 987.77, delay: 0.13, duration: 0.42, gain: 0.15, type: 'sine', overtoneGain: 0.04 },
  ],
  wait: [
    { freq: 739.99, delay: 0, duration: 0.24, gain: 0.12, type: 'sine', overtoneGain: 0.025 },
    { freq: 554.37, delay: 0.14, duration: 0.38, gain: 0.11, type: 'sine', overtoneGain: 0.02 },
  ],
  agitate: [
    { freq: 739.99, delay: 0, duration: 0.16, gain: 0.13, type: 'triangle', overtoneGain: 0.03 },
    { freq: 987.77, delay: 0.11, duration: 0.18, gain: 0.13, type: 'sine', overtoneGain: 0.035 },
    { freq: 739.99, delay: 0.23, duration: 0.28, gain: 0.12, type: 'sine', overtoneGain: 0.025 },
  ],
  steep: [
    { freq: 783.99, delay: 0, duration: 0.28, gain: 0.13, type: 'sine', overtoneGain: 0.03 },
    { freq: 587.33, delay: 0.16, duration: 0.44, gain: 0.12, type: 'sine', overtoneGain: 0.025 },
  ],
  release: [
    { freq: 698.46, delay: 0, duration: 0.24, gain: 0.15, type: 'sine', overtoneGain: 0.045 },
    { freq: 1046.5, delay: 0.12, duration: 0.28, gain: 0.15, type: 'sine', overtoneGain: 0.045 },
    { freq: 1396.91, delay: 0.24, duration: 0.45, gain: 0.13, type: 'sine', overtoneGain: 0.035 },
  ],
  plunge: [
    { freq: 698.46, delay: 0, duration: 0.24, gain: 0.15, type: 'sine', overtoneGain: 0.045 },
    { freq: 1046.5, delay: 0.12, duration: 0.28, gain: 0.15, type: 'sine', overtoneGain: 0.045 },
    { freq: 1396.91, delay: 0.24, duration: 0.45, gain: 0.13, type: 'sine', overtoneGain: 0.035 },
  ],
  complete: [
    { freq: 523.25, delay: 0, duration: 0.34, gain: 0.15, type: 'sine', overtoneGain: 0.04 },
    { freq: 659.25, delay: 0.12, duration: 0.36, gain: 0.15, type: 'sine', overtoneGain: 0.04 },
    { freq: 783.99, delay: 0.24, duration: 0.4, gain: 0.15, type: 'sine', overtoneGain: 0.04 },
    { freq: 1046.5, delay: 0.38, duration: 0.65, gain: 0.17, type: 'sine', overtoneGain: 0.05 },
  ],
};

export function unlockBrewAudio(): void {
  getAudioContext();
}

export function playBrewChime(kind: BrewCueKind): void {
  const ctx = getAudioContext();
  if (!ctx) return;

  const specs = CUE_TONES[kind];
  if (!specs) return;

  const baseTime = ctx.currentTime + 0.01;
  for (const spec of specs) {
    const startAt = baseTime + spec.delay;
    const stopAt = startAt + spec.duration;

    const osc = ctx.createOscillator();
    const gainNode = ctx.createGain();
    osc.type = spec.type;
    osc.frequency.setValueAtTime(spec.freq, startAt);

    gainNode.gain.setValueAtTime(0.0001, startAt);
    gainNode.gain.linearRampToValueAtTime(spec.gain, startAt + 0.012);
    gainNode.gain.exponentialRampToValueAtTime(0.0001, stopAt);

    osc.connect(gainNode);
    gainNode.connect(ctx.destination);
    osc.start(startAt);
    osc.stop(stopAt + 0.02);

    // Warm subtle octave overtone for ceramic/brass bell shimmer
    if (spec.overtoneGain && spec.overtoneGain > 0) {
      const overOsc = ctx.createOscillator();
      const overGain = ctx.createGain();
      overOsc.type = 'sine';
      overOsc.frequency.setValueAtTime(spec.freq * 2, startAt);

      overGain.gain.setValueAtTime(0.0001, startAt);
      overGain.gain.linearRampToValueAtTime(spec.overtoneGain, startAt + 0.01);
      overGain.gain.exponentialRampToValueAtTime(0.0001, startAt + spec.duration * 0.72);

      overOsc.connect(overGain);
      overGain.connect(ctx.destination);
      overOsc.start(startAt);
      overOsc.stop(stopAt);
    }
  }
}

export function speakBrewCue(
  text: string | null,
  lang: Language,
  hooks?: { onStart?: () => void; onEnd?: () => void }
): void {
  if (!text || typeof window === 'undefined' || !('speechSynthesis' in window)) return;
  try {
    const synth = window.speechSynthesis;
    synth.cancel();
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = lang === 'tr' ? 'tr-TR' : 'en-US';
    utterance.rate = 0.96;
    utterance.pitch = 1.0;
    utterance.volume = 0.9;
    if (hooks?.onStart) {
      utterance.onstart = () => hooks.onStart?.();
    }
    if (hooks?.onEnd) {
      utterance.onend = () => hooks.onEnd?.();
      utterance.onerror = () => hooks.onEnd?.();
    }
    synth.speak(utterance);
  } catch {
    hooks?.onEnd?.();
    // Gracefully ignore speech synthesis errors in restricted environments
  }
}

export function cancelBrewSpeech(): void {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
  try {
    window.speechSynthesis.cancel();
  } catch {
    // ignore
  }
}
