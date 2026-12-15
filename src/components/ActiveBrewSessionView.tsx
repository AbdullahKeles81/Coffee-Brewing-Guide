import React, { Suspense, useEffect, useRef, useState } from 'react';
import { BrewFeedbackTags, DialInPromptCard } from './DialInBrewFeedback.tsx';
import {
  analyzeBrewDelta, buildPreBrewPrompt, deriveRecipeFromBrewLog, isDemoBrewLog,
  requiresManualDrawdownCheck, shouldSuggestRecipeDerivation,
} from '../lib/dialInAssistant.ts';
import { Icon } from './Icon.tsx';
import {
  calculateVesselFillRatio,
  celsiusToFahrenheit,
  computeBrewStateAtElapsedSec,
  computeVesselVisualState,
  deriveBrewVisualPhase,
  formatBrewDateTime,
  formatTime,
  formatWaterAmount,
  getBrewElapsedSec,
  isBloomMilestone,
  normalizeEquipmentKind,
  resolveActiveStepSubPhase,
  resolveSessionScaleState,
} from '../lib/brewMath.ts';

const BrewRitual3DCanvas = React.lazy(() =>
  import('./BrewRitual3DCanvas.tsx').then((m) => ({ default: m.BrewRitual3DCanvas }))
);
import {
  cancelBrewSpeech,
  formatVoiceCallout,
  playBrewChime,
  resolveBrewTickCue,
  speakBrewCue,
  stageKindToCueKind,
  unlockBrewAudio,
  type BrewCueKind,
} from '../lib/brewAudioCues.ts';
import {
  BREW_MUSIC_TRACKS,
  BrewMusicController,
  resolveAutoMusicAction,
  type BrewMusicState,
} from '../lib/brewMusicPlayer.ts';
import {
  defaultAdditionGrams,
  detectIngredientOrder,
  formatVesselInstruction,
  isVesselAddition,
  getAgitationKindFromStage,
  hasCoffeeBeenDosedAtStep,
} from '../lib/pourSequences.ts';
import { localizeGrind } from '../lib/baristaGuides.ts';
import type { ActiveSessionConfig, BrewLogEntry, BrewMilestone, BrewStrengthTag, BrewTasteTag, Language, Recipe } from '../types/brew.ts';
import type { Translations } from '../i18n/translations.ts';

class BrewSceneErrorBoundary extends React.Component<{
  children: React.ReactNode;
  onUnavailable: () => void;
}> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  componentDidCatch() {
    this.props.onUnavailable();
  }

  render() {
    return this.state.failed ? null : this.props.children;
  }
}

interface ActiveBrewSessionViewProps {
  session: ActiveSessionConfig;
  lang: Language;
  t: Translations;
  tempUnit: 'C' | 'F';
  onFinishAndLog: (entry: BrewLogEntry) => void;
  previousLog?: BrewLogEntry | null;
  onSaveDerivedRecipe?: (recipe: Recipe) => void;
  onTimerStarted?: () => void;
  onBloomSkipped?: () => void;
}

const RING_CIRCUMFERENCE = 640.88; // 2 * PI * 102
const AUDIO_PREF_KEY = 'drip_ratio_audio_cues_v1';
const VOICE_PREF_KEY = 'drip_ratio_voice_cues_v1';
const SHOW_3D_PREF_KEY = 'drip_ratio_show_3d_v1';
const MUSIC_PREF_KEY = 'drip_ratio_brew_music_v1';
const MUSIC_TRACK_PREF_KEY = 'drip_ratio_brew_music_track_v1';

function readBoolPref(key: string, fallback: boolean): boolean {
  try {
    const raw = localStorage.getItem(key);
    if (raw === 'true') return true;
    if (raw === 'false') return false;
  } catch {
    // ignore storage errors
  }
  return fallback;
}

function readTrackIndexPref(): number {
  try {
    const raw = Number(localStorage.getItem(MUSIC_TRACK_PREF_KEY));
    if (Number.isInteger(raw) && raw >= 0 && raw < BREW_MUSIC_TRACKS.length) {
      return raw;
    }
  } catch {
    // ignore storage errors
  }
  return 0;
}

export function ActiveBrewSessionView({
  session,
  lang,
  t,
  tempUnit,
  onFinishAndLog,
  previousLog,
  onSaveDerivedRecipe,
  onTimerStarted,
  onBloomSkipped,
}: ActiveBrewSessionViewProps) {
  // Start IDLE (not running!) so water NEVER pours until the user taps Start Brew
  const [hasStarted, setHasStarted] = useState<boolean>(false);
  const [elapsedSec, setElapsedSec] = useState<number>(0);
  const [isRunning, setIsRunning] = useState<boolean>(false);
  const [activeStepIdx, setActiveStepIdx] = useState<number>(0);
  const [currentWeight, setCurrentWeight] = useState<number>(0);
  const [isBrewReady, setIsBrewReady] = useState<boolean>(false);
  const [isAwaitingDrawdown, setIsAwaitingDrawdown] = useState(false);
  const targetReachedCuePlayedRef = useRef(false);
  // Manual step navigation changes the recipe timeline without adding time to the brew.
  const [stepOffsetSec, setStepOffsetSec] = useState(0);

  // Hands-free audio chimes (ON by default) & optional voice callouts (1-tap opt-in)
  const [audioEnabled, setAudioEnabled] = useState<boolean>(() => readBoolPref(AUDIO_PREF_KEY, true));
  const [voiceEnabled, setVoiceEnabled] = useState<boolean>(() => readBoolPref(VOICE_PREF_KEY, false));
  const [show3D, setShow3D] = useState<boolean>(() => readBoolPref(SHOW_3D_PREF_KEY, true));
  const [musicEnabled, setMusicEnabled] = useState<boolean>(() => readBoolPref(MUSIC_PREF_KEY, true));
  const musicControllerRef = useRef<BrewMusicController | null>(null);
  const fallbackTo2D = React.useCallback(() => setShow3D(false), []);
  const [musicState, setMusicState] = useState<BrewMusicState>(() => ({
    trackIndex: readTrackIndexPref(),
    isPlaying: false,
    isBuffering: false,
  }));
  const audioPrefRef = useRef({ audioEnabled, voiceEnabled, lang });

  // Wall-clock timer refs so backgrounding/screen-off never causes timer drift
  const startedAtMsRef = useRef<number | null>(null);
  const baseElapsedSecRef = useRef<number>(0);
  const lastProcessedSecRef = useRef<number>(0);
  const activeStepIdxRef = useRef<number>(0);

  useEffect(() => {
    audioPrefRef.current = { audioEnabled, voiceEnabled, lang };
    try {
      localStorage.setItem(AUDIO_PREF_KEY, String(audioEnabled));
      localStorage.setItem(VOICE_PREF_KEY, String(voiceEnabled));
      localStorage.setItem(SHOW_3D_PREF_KEY, String(show3D));
      localStorage.setItem(MUSIC_PREF_KEY, String(musicEnabled));
      localStorage.setItem(MUSIC_TRACK_PREF_KEY, String(musicState.trackIndex));
    } catch {
      // ignore storage errors
    }
  }, [audioEnabled, voiceEnabled, show3D, musicEnabled, musicState.trackIndex, lang]);

  useEffect(() => {
    const controller = new BrewMusicController(readTrackIndexPref());
    musicControllerRef.current = controller;
    const unsubscribe = controller.subscribe(setMusicState);
    return () => {
      unsubscribe();
      controller.dispose();
      musicControllerRef.current = null;
    };
  }, []);

  useEffect(() => {
    return () => {
      cancelBrewSpeech();
    };
  }, []);

  // Guided smooth scroll-to-top when entering Active Brew Session from a scrolled page
  useEffect(() => {
    const getScrollY = () => window.scrollY || document.documentElement.scrollTop || 0;
    let cancelled = false;
    let delayId: number | null = null;
    let rafId: number | null = null;

    const cancelAutoScroll = () => {
      cancelled = true;
      if (delayId !== null) {
        window.clearTimeout(delayId);
        delayId = null;
      }
      if (rafId !== null) {
        window.cancelAnimationFrame(rafId);
        rafId = null;
      }
      window.removeEventListener('touchstart', cancelAutoScroll);
      window.removeEventListener('wheel', cancelAutoScroll);
      window.removeEventListener('pointerdown', cancelAutoScroll);
      window.removeEventListener('keydown', cancelAutoScroll);
    };

    window.addEventListener('touchstart', cancelAutoScroll, { passive: true });
    window.addEventListener('wheel', cancelAutoScroll, { passive: true });
    window.addEventListener('pointerdown', cancelAutoScroll, { passive: true });
    window.addEventListener('keydown', cancelAutoScroll, { passive: true });

    delayId = window.setTimeout(() => {
      if (cancelled) return;
      const startY = getScrollY();
      if (startY <= 8) {
        cancelAutoScroll();
        return;
      }
      if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) {
        window.scrollTo(0, 0);
        cancelAutoScroll();
        return;
      }

      const durationMs = 550;
      const startTime = performance.now();
      const step = (now: number) => {
        if (cancelled) return;
        const progress = Math.min(1, (now - startTime) / durationMs);
        const eased = 1 - Math.pow(1 - progress, 3);
        window.scrollTo(0, Math.round(startY * (1 - eased)));
        if (progress < 1) {
          rafId = window.requestAnimationFrame(step);
        } else {
          cancelAutoScroll();
        }
      };
      rafId = window.requestAnimationFrame(step);
    }, 120);

    return cancelAutoScroll;
  }, [session.id]);

  const triggerCue = (kind: BrewCueKind, milestone?: BrewMilestone) => {
    const { audioEnabled: chimesOn, voiceEnabled: voiceOn, lang: activeLang } = audioPrefRef.current;
    if (chimesOn) {
      musicControllerRef.current?.duck(1100);
      playBrewChime(kind);
    }
    if (voiceOn && kind !== 'countdown_tick' && kind !== 'start') {
      const phrase = formatVoiceCallout(kind, activeLang, {
        coffeeGrams: session.coffeeGrams,
        milestone, equipment,
      });
      if (phrase) {
        musicControllerRef.current?.duck(3000);
        speakBrewCue(phrase, activeLang, {
          onStart: () => musicControllerRef.current?.duck(6000),
          onEnd: () => musicControllerRef.current?.releaseDuck(),
        });
      }
    }
  };

  // Finish & Log Modal
  const [logModalOpen, setLogModalOpen] = useState(false);
  const [logScore, setLogScore] = useState<number>(9.2);
  const [tasteTag, setTasteTag] = useState<BrewTasteTag>();
  const [strengthTag, setStrengthTag] = useState<BrewStrengthTag>();
  const [saveDerivedRecipe, setSaveDerivedRecipe] = useState(false);
  const [logNotes, setLogNotes] = useState<string>(
    lang === 'tr'
      ? 'Temiz, tatlı ve dengeli fincan; düz kahve yatağı.'
      : 'Clean, sweet, and balanced cup with a flat coffee bed.'
  );

  const equipment = session.equipmentKind || normalizeEquipmentKind(session.methodId);
  const milestones = session.milestones;
  const activeStep = milestones[Math.min(activeStepIdx, milestones.length - 1)];
  const prevStepTarget = activeStepIdx > 0 ? milestones[activeStepIdx - 1].targetWeightGrams : 0;
  const isFinalStep = activeStepIdx >= milestones.length - 1;
  const needsDrawdown = requiresManualDrawdownCheck(equipment);
  const isComplete = isBrewReady;
  const stepElapsedSec = isAwaitingDrawdown || isComplete
    ? session.targetDurationSec
    : Math.min(session.targetDurationSec - 1, elapsedSec + stepOffsetSec);
  const canConfirmDrawdown = needsDrawdown && hasStarted && !isComplete && (isAwaitingDrawdown || isFinalStep);

  const finalWaterGrams = milestones[milestones.length - 1]?.targetWeightGrams ?? session.waterGrams;
  const vesselState = computeVesselVisualState({
    milestones, activeStepIdx, elapsedSec: stepElapsedSec, hasStarted, isComplete, brewWaterGrams: session.waterGrams, equipment,
    requestedCups: session.cupCount,
  });
  const hasCoffeeDosed = hasCoffeeBeenDosedAtStep(milestones, activeStepIdx);
  const agitationKind = getAgitationKindFromStage(activeStep?.stageKind);
  const ingredientOrder = session.pourSequence
    ? detectIngredientOrder(session.pourSequence)
    : equipment === 'v60'
      ? 'coffee_first'
      : 'water_first';

  const stepSubPhase = resolveActiveStepSubPhase({
    hasStarted,
    isComplete,
    activeStep,
    elapsedSec: stepElapsedSec,
  });

  const visualPhase = deriveBrewVisualPhase({
    hasStarted,
    isReady: isComplete,
    isRunning,
    activeStep,
    currentWeight,
    elapsedSec: stepElapsedSec,
  });
  const fillProgress = calculateVesselFillRatio(
    Math.max(0, currentWeight - vesselState.carafeBypassAddedMl - vesselState.carafeIceGrams)
  );

  // Display live weight on both the UI card AND the 3D digital scale OLED (tared to 0g after coffee dosing)
  const scaleState = resolveSessionScaleState({
    hasStarted,
    milestones,
    activeStepIdx,
    currentWeight,
    coffeeGrams: session.coffeeGrams,
    equipment,
  });
  const displayScaleWeight = scaleState.displayWeightGrams;

  useEffect(() => {
    activeStepIdxRef.current = activeStepIdx;
  }, [activeStepIdx]);

  // Keep phone screen awake while actively brewing (Screen Wake Lock API)
  useEffect(() => {
    if (!isRunning || isComplete) return;

    type WakeLockSentinelLike = { release: () => Promise<void> };
    const navWithWakeLock = navigator as Navigator & {
      wakeLock?: { request: (type: 'screen') => Promise<WakeLockSentinelLike> };
    };
    if (!navWithWakeLock.wakeLock) return;

    let sentinel: WakeLockSentinelLike | null = null;
    let cancelled = false;

    const acquireWakeLock = async () => {
      try {
        const lock = await navWithWakeLock.wakeLock!.request('screen');
        if (cancelled) {
          await lock.release().catch(() => {});
        } else {
          sentinel = lock;
        }
      } catch {
        // Ignore Wake Lock errors (unsupported, low battery mode, or background tab)
      }
    };

    const handleWakeVisibility = () => {
      if (document.visibilityState === 'visible' && !cancelled) {
        void acquireWakeLock();
      }
    };

    void acquireWakeLock();
    document.addEventListener('visibilitychange', handleWakeVisibility);

    return () => {
      cancelled = true;
      document.removeEventListener('visibilitychange', handleWakeVisibility);
      if (sentinel) {
        void sentinel.release().catch(() => {});
        sentinel = null;
      }
    };
  }, [isRunning, isComplete]);

  useEffect(() => {
    if (!isRunning) return;
    if (startedAtMsRef.current === null) {
      startedAtMsRef.current = Date.now();
    }

    const syncWallClock = () => {
      if (startedAtMsRef.current === null) return;
      const computedSec = Math.floor(
        getBrewElapsedSec(baseElapsedSecRef.current, startedAtMsRef.current, Date.now())
      );
      if (computedSec <= lastProcessedSecRef.current) return;

      const delta = computedSec - lastProcessedSecRef.current;
      lastProcessedSecRef.current = computedSec;
      if (computedSec >= session.targetDurationSec) {
        const finalIndex = milestones.length - 1;
        activeStepIdxRef.current = finalIndex;
        setActiveStepIdx(finalIndex);
        setCurrentWeight(finalWaterGrams);
        if (needsDrawdown) {
          setElapsedSec(computedSec);
          setIsAwaitingDrawdown(true);
          if (!targetReachedCuePlayedRef.current) {
            targetReachedCuePlayedRef.current = true;
            triggerCue('wait');
          }
        } else {
          startedAtMsRef.current = null;
          setElapsedSec(session.targetDurationSec);
          setIsRunning(false);
          setIsBrewReady(true);
          triggerCue('complete');
        }
        return;
      }
      setElapsedSec(computedSec);
      const stepSec = Math.min(session.targetDurationSec - 1, computedSec + stepOffsetSec);

      if (delta === 1) {
        const currentIdx = activeStepIdxRef.current;
        const cueEvent = resolveBrewTickCue(stepSec, milestones, currentIdx, session.targetDurationSec);
        const onFinalStep = currentIdx === milestones.length - 1;
        const secondsToTarget = session.targetDurationSec - computedSec;
        if (onFinalStep && secondsToTarget >= 1 && secondsToTarget <= 3) {
          triggerCue('countdown_tick');
        }

        let effectiveIdx = currentIdx;
        if (cueEvent && cueEvent.kind !== 'complete') {
          if (cueEvent.kind === 'countdown_tick') {
            if (!onFinalStep) triggerCue('countdown_tick');
          } else if (cueEvent.kind === 'wait') {
            if (cueEvent.milestone) {
              setCurrentWeight(cueEvent.milestone.targetWeightGrams);
            }
            triggerCue('wait', cueEvent.milestone);
          } else {
            effectiveIdx = cueEvent.stepIndex;
            activeStepIdxRef.current = cueEvent.stepIndex;
            setActiveStepIdx(cueEvent.stepIndex);
            triggerCue(cueEvent.kind, cueEvent.milestone);
          }
        }

        const computed = computeBrewStateAtElapsedSec({
          elapsedSec: stepSec,
          milestones,
          targetDurationSec: session.targetDurationSec,
          waterGrams: session.waterGrams,
        });
        if (effectiveIdx === currentIdx || computed.stepIndex === effectiveIdx) {
          setCurrentWeight(computed.currentWeightGrams);
        }
      } else {
        // Returned from background/sleep after jumping >1s: snap cleanly to wall-clock state
        const computed = computeBrewStateAtElapsedSec({
          elapsedSec: stepSec,
          milestones,
          targetDurationSec: session.targetDurationSec,
          waterGrams: session.waterGrams,
        });
        setCurrentWeight(computed.currentWeightGrams);
        if (computed.stepIndex !== activeStepIdxRef.current) {
          activeStepIdxRef.current = computed.stepIndex;
          setActiveStepIdx(computed.stepIndex);
          const jumpedStep = milestones[computed.stepIndex];
          if (jumpedStep) {
            triggerCue(stageKindToCueKind(jumpedStep.stageKind, jumpedStep.pourAmountGrams), jumpedStep);
          }
        }
      }
    };

    const id = window.setInterval(syncWallClock, 250);
    document.addEventListener('visibilitychange', syncWallClock);
    return () => {
      window.clearInterval(id);
      document.removeEventListener('visibilitychange', syncWallClock);
    };
  }, [isRunning, milestones, session.waterGrams, session.targetDurationSec, finalWaterGrams, needsDrawdown, stepOffsetSec]);

  const progressRatio = Math.min(elapsedSec / Math.max(1, session.targetDurationSec), 1);
  const dashOffset = RING_CIRCUMFERENCE * (1 - progressRatio);

  const nextBoundarySec = isFinalStep ? session.targetDurationSec : activeStep.endSec - stepOffsetSec;
  const countdownRemaining =
    isRunning && !isComplete && nextBoundarySec - elapsedSec >= 1 && nextBoundarySec - elapsedSec <= 3
      ? nextBoundarySec - elapsedSec
      : null;

  const isInPourWaitSubPhase =
    hasStarted && !isComplete && activeStep.stageKind === 'pour_water' && stepSubPhase.subPhase === 'waiting';
  const isInPourActiveSubPhase =
    hasStarted && !isComplete && activeStep.stageKind === 'pour_water' && stepSubPhase.subPhase === 'pouring';

  const isBypassOrCarafeIce =
    activeStep.stageKind === 'bypass_water' ||
    (activeStep.stageKind === 'add_ice' && (activeStep.targetVessel ?? 'carafe') === 'carafe');
  const additionTargetGrams = activeStep.amountGrams ?? activeStep.pourAmountGrams ?? 0;
  const weightRemaining = isBypassOrCarafeIce
    ? Math.round(additionTargetGrams * (1 - vesselState.activeStepProgress))
    : activeStep.pourAmountGrams > 0 && !isInPourWaitSubPhase
      ? Math.max(0, Math.round(activeStep.targetWeightGrams - currentWeight))
      : 0;
  const stepWeightSpan = Math.max(1, activeStep.targetWeightGrams - prevStepTarget);
  const gaugePct = !hasStarted
    ? 0
    : isInPourWaitSubPhase
      ? stepSubPhase.phaseProgressPct
      : activeStep.pourAmountGrams === 0 || isBypassOrCarafeIce
        ? stepSubPhase.phaseProgressPct
        : Math.min(100, Math.max(0, ((currentWeight - prevStepTarget) / stepWeightSpan) * 100));

  const handleToggleAudio = () => {
    unlockBrewAudio();
    setAudioEnabled((prev) => {
      const next = !prev;
      if (next) {
        playBrewChime('start');
      }
      return next;
    });
  };

  const handleToggleMusic = () => {
    const controller = musicControllerRef.current;
    if (!controller) return;
    if (musicState.isPlaying || musicState.isBuffering) {
      setMusicEnabled(false);
      controller.pause();
    } else {
      setMusicEnabled(true);
      controller.play();
    }
  };

  const handleNextMusicTrack = () => {
    musicControllerRef.current?.nextTrack();
  };

  const handleToggleVoice = () => {
    unlockBrewAudio();
    setVoiceEnabled((prev) => {
      const next = !prev;
      if (next) {
        musicControllerRef.current?.duck(3000);
        speakBrewCue(t.voiceReadyTest, lang, {
          onStart: () => musicControllerRef.current?.duck(5000),
          onEnd: () => musicControllerRef.current?.releaseDuck(),
        });
      } else {
        cancelBrewSpeech();
        musicControllerRef.current?.releaseDuck();
      }
      return next;
    });
  };

  const handleTogglePlay = () => {
    unlockBrewAudio();
    if (isComplete) {
      setLogModalOpen(true);
      return;
    }
    if (!hasStarted) {
      baseElapsedSecRef.current = 0;
      lastProcessedSecRef.current = 0;
      activeStepIdxRef.current = 0;
      startedAtMsRef.current = Date.now();
      setHasStarted(true);
      onTimerStarted?.();
      setIsRunning(true);
      if (resolveAutoMusicAction('brew_start', musicEnabled, musicState.isPlaying) === 'play') {
        musicControllerRef.current?.play();
      }
      if (audioEnabled) {
        musicControllerRef.current?.duck(1100);
        playBrewChime('start');
      }
      if (voiceEnabled && milestones[0]) {
        const firstCueKind = stageKindToCueKind(milestones[0].stageKind, milestones[0].pourAmountGrams);
        const phrase = formatVoiceCallout(firstCueKind, lang, {
          coffeeGrams: session.coffeeGrams,
          milestone: milestones[0], equipment,
        });
        if (phrase) {
          musicControllerRef.current?.duck(3000);
          speakBrewCue(phrase, lang, {
            onStart: () => musicControllerRef.current?.duck(6000),
            onEnd: () => musicControllerRef.current?.releaseDuck(),
          });
        }
      }
      return;
    }
    if (isRunning) {
      const exactElapsed = getBrewElapsedSec(baseElapsedSecRef.current, startedAtMsRef.current, Date.now());
      const currentWallSec = Math.floor(exactElapsed);
      baseElapsedSecRef.current = exactElapsed;
      lastProcessedSecRef.current = currentWallSec;
      startedAtMsRef.current = null;
      setElapsedSec(currentWallSec);
      setIsRunning(false);
      if (resolveAutoMusicAction('brew_pause', musicEnabled, musicState.isPlaying) === 'pause') {
        musicControllerRef.current?.pause();
      }
    } else {
      lastProcessedSecRef.current = elapsedSec;
      startedAtMsRef.current = Date.now();
      setIsRunning(true);
      if (resolveAutoMusicAction('brew_resume', musicEnabled, musicState.isPlaying) === 'play') {
        musicControllerRef.current?.play();
      }
    }
  };

  const handleReset = () => {
    cancelBrewSpeech();
    musicControllerRef.current?.releaseDuck();
    if (resolveAutoMusicAction('brew_reset', musicEnabled, musicState.isPlaying) === 'pause') {
      musicControllerRef.current?.pause();
    }
    startedAtMsRef.current = null;
    baseElapsedSecRef.current = 0;
    lastProcessedSecRef.current = 0;
    activeStepIdxRef.current = 0;
    setHasStarted(false);
    setStepOffsetSec(0);
    setIsAwaitingDrawdown(false);
    targetReachedCuePlayedRef.current = false;
    setElapsedSec(0);
    setActiveStepIdx(0);
    setCurrentWeight(0);
    setIsBrewReady(false);
    setIsRunning(false);
  };

  const finishBrew = () => {
    const doneSec = Math.max(1, Math.floor(
      getBrewElapsedSec(baseElapsedSecRef.current, startedAtMsRef.current, Date.now())
    ));
    startedAtMsRef.current = null;
    baseElapsedSecRef.current = doneSec;
    lastProcessedSecRef.current = doneSec;
    setElapsedSec(doneSec);
    setIsRunning(false);
    setCurrentWeight(finalWaterGrams);
    setIsAwaitingDrawdown(false);
    setIsBrewReady(true);
    triggerCue('complete');
  };

  const recordManualBloomSkip = (nextIdx: number) => {
    if (!hasStarted || isComplete || isAwaitingDrawdown || nextIdx <= activeStepIdx) return;
    const pourSteps = milestones.filter((step) => step.stageKind === 'pour_water');
    const isFirstOfMultiPour = pourSteps.length > 1 && activeStep === pourSteps[0];
    if (!isBloomMilestone(activeStep) && !isFirstOfMultiPour) return;
    const elapsed = getBrewElapsedSec(baseElapsedSecRef.current, startedAtMsRef.current, Date.now());
    if (elapsed + stepOffsetSec < activeStep.endSec) onBloomSkipped?.();
  };

  const handleNextStep = () => {
    unlockBrewAudio();
    if (isComplete) {
      setLogModalOpen(true);
      return;
    }
    if (!hasStarted) {
      baseElapsedSecRef.current = 0;
      lastProcessedSecRef.current = 0;
      activeStepIdxRef.current = 0;
      startedAtMsRef.current = Date.now();
      setHasStarted(true);
      onTimerStarted?.();
      setIsRunning(true);
      if (resolveAutoMusicAction('brew_start', musicEnabled, musicState.isPlaying) === 'play') {
        musicControllerRef.current?.play();
      }
      triggerCue('start');
      if (voiceEnabled && milestones[0]) {
        const firstCueKind = stageKindToCueKind(milestones[0].stageKind, milestones[0].pourAmountGrams);
        const phrase = formatVoiceCallout(firstCueKind, lang, {
          coffeeGrams: session.coffeeGrams,
          milestone: milestones[0], equipment,
        });
        if (phrase) {
          musicControllerRef.current?.duck(3000);
          speakBrewCue(phrase, lang, {
            onStart: () => musicControllerRef.current?.duck(6000),
            onEnd: () => musicControllerRef.current?.releaseDuck(),
          });
        }
      }
      return;
    }
    recordManualBloomSkip(activeStepIdx + 1);
    if (isFinalStep) {
      finishBrew();
      return;
    }
    const nextIdx = Math.min(milestones.length - 1, activeStepIdx + 1);
    const nextStep = milestones[nextIdx];
    setStepOffsetSec(Math.max(stepOffsetSec, activeStep.endSec - elapsedSec));
    activeStepIdxRef.current = nextIdx;
    setCurrentWeight(activeStep.targetWeightGrams);
    setActiveStepIdx(nextIdx);
    if (nextStep) {
      triggerCue(stageKindToCueKind(nextStep.stageKind, nextStep.pourAmountGrams), nextStep);
    }
  };

  const durationSec = Math.max(1, elapsedSec);
  const ratioNum = session.waterGrams / Math.max(1, session.coffeeGrams);
  const draftLog: BrewLogEntry = {
    id: session.id,
    score: Math.min(10, Math.max(1, logScore)),
    coffeeName: session.roastName,
    methodId: session.methodId,
    methodLabel: session.methodLabel,
    dateLabel: '',
    durationSec,
    targetDurationSec: session.targetDurationSec,
    tasteTag,
    strengthTag,
    isDemo: false,
    durationLabel: formatTime(durationSec),
    coffeeGrams: session.coffeeGrams,
    waterGrams: session.waterGrams,
    ...(finalWaterGrams > session.waterGrams && { finalWaterGrams }),
    tempC: session.tempC,
    tds: `${(1.32 + (logScore - 8) * 0.04).toFixed(2)}%`,
    notes: logNotes.trim() || 'Clean extraction.',
    notesTr: logNotes.trim() || 'Temiz ve dengeli demleme.',
    grind: session.grindLabel,
    ratio: `1:${ratioNum.toFixed(1)}`,
    pourSequenceName: session.pourSequence?.nameEn || session.pourSequenceName,
    pourSequenceNameTr: session.pourSequence?.nameTr || session.pourSequenceName,
    pourSequence: session.pourSequence,
  };
  const delta = logModalOpen ? analyzeBrewDelta(draftLog, previousLog ?? null, lang) : null;
  const offerRecipe = logModalOpen && onSaveDerivedRecipe && shouldSuggestRecipeDerivation(draftLog);
  const handleSaveLog = (e: React.SubmitEvent<HTMLFormElement>) => {
    e.preventDefault();
    const now = new Date();
    const dateLabel = formatBrewDateTime(now);
    const entry = {
      ...draftLog, id: `log_${now.getTime()}`, brewedAt: now.toISOString(), dateLabel, dateLabelTr: dateLabel,
    };
    if (saveDerivedRecipe && offerRecipe) onSaveDerivedRecipe(deriveRecipeFromBrewLog(entry, lang));
    setLogModalOpen(false);
    onFinishAndLog(entry);
  };

  const displayTempNum =
    tempUnit === 'C' ? session.tempC : celsiusToFahrenheit(session.tempC);
  const displayTempUnitLabel =
    lang === 'tr'
      ? tempUnit === 'C'
        ? 'Santigrat'
        : 'Fahrenhayt'
      : tempUnit === 'C'
        ? 'Celsius'
        : 'Fahrenheit';

  const kind = activeStep.stageKind;
  const vesselText = kind && (isVesselAddition(kind) || kind === 'serve_cup') ? t.vesselStage[kind] : null;
  const activeHeadline = vesselText && kind
    ? formatVesselInstruction(vesselText.heading, lang, equipment, activeStep.targetVessel ?? 'carafe',
      activeStep.amountGrams ?? defaultAdditionGrams(kind, activeStep.targetVessel))
    : activeStep.stageKind === 'dose_coffee'
      ? t.addCoffeeStepHeading(session.coffeeGrams)
      : activeStep.stageKind === 'release'
        ? t.releaseValveHeading
        : activeStep.stageKind === 'plunge'
          ? t.plungePressHeading
          : activeStep.stageKind === 'swirl'
            ? t.swirlStepHeading
            : activeStep.stageKind === 'stir'
              ? t.stirStepHeading
              : activeStep.stageKind === 'break_crust'
                ? t.breakCrustStepHeading
                : isInPourWaitSubPhase
                  ? stepSubPhase.isBloomWait
                    ? t.waitBloomHeading
                    : t.waitDrawdownHeading
                  : activeStep.pourAmountGrams > 0
                    ? t.pourTo(Math.round(activeStep.targetWeightGrams))
                    : t.steepAt(Math.round(activeStep.targetWeightGrams));

  const activePhaseBadgeLabel = isAwaitingDrawdown
    ? t.dialIn.awaitingDrawdown
    : isComplete
      ? t.completeBadge
      : !hasStarted
        ? t.sceneIdleTitle
        : isInPourWaitSubPhase
          ? stepSubPhase.isBloomWait
            ? t.subPhaseBloomBadge
            : t.subPhaseWaitBadge
          : isInPourActiveSubPhase
            ? t.subPhasePouringBadge
            : vesselText?.scene ?? t.liveBadge;

  return (
    <div className="flex flex-col w-full pb-24 sm:pb-12">
      {!hasStarted && previousLog && !isDemoBrewLog(previousLog) && (
        <div className="px-3 pt-3 sm:px-6">
          <DialInPromptCard prompt={buildPreBrewPrompt(previousLog, session.targetDurationSec, lang)} t={t} />
        </div>
      )}
      {/* Top Session Meta Header */}
      <section className="px-3 sm:px-6 pt-2.5 pb-2 sm:pt-4 sm:pb-3">
        <div className="flex items-center justify-between gap-2 sm:gap-3 bg-surface-container-low px-3 py-2 sm:px-4 sm:py-2.5 rounded-xl">
          <div className="flex items-center gap-2 sm:gap-2.5 min-w-0">
            <span
              className={`w-2.5 h-2.5 rounded-full shrink-0 ${
                isComplete ? 'bg-primary' : isRunning ? 'bg-secondary' : 'bg-outline'
              }`}
              aria-hidden="true"
            />
            <div className="flex flex-col truncate">
              <span className="font-mono text-[10px] text-on-surface-variant uppercase tracking-[0.08em] font-semibold">
                {t.activeRitual}
              </span>
              <span
                data-testid="session-header-title"
                className="text-[15px] sm:text-[17px] text-on-surface font-semibold truncate"
              >
                {session.title}{' '}
                {session.pourSequenceName && session.pourSequenceName !== session.title
                  ? `• ${session.pourSequenceName}`
                  : session.subtitle
                    ? `• ${session.subtitle}`
                    : ''}
              </span>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0 flex-wrap justify-end">
            <button
              type="button"
              data-testid="audio-cues-toggle"
              aria-pressed={audioEnabled}
              aria-label={t.audioCuesAria}
              onClick={handleToggleAudio}
              className={`h-8 px-2.5 rounded-full flex items-center gap-1.5 font-mono text-[11px] uppercase tracking-[0.06em] font-semibold transition-colors ${
                audioEnabled
                  ? 'bg-secondary-fixed text-on-secondary-fixed'
                  : 'bg-surface-container-highest text-on-surface-variant hover:text-on-surface'
              }`}
            >
              <Icon name={audioEnabled ? 'volume_up' : 'volume_off'} size={14} />
              <span className="hidden sm:inline">
                {audioEnabled ? t.audioCuesLabel : t.audioCuesMutedLabel}
              </span>
            </button>

            <button
              type="button"
              data-testid="voice-cues-toggle"
              aria-pressed={voiceEnabled}
              aria-label={t.voiceCuesAria}
              onClick={handleToggleVoice}
              className={`h-8 px-2.5 rounded-full flex items-center gap-1.5 font-mono text-[11px] uppercase tracking-[0.06em] font-semibold transition-colors ${
                voiceEnabled
                  ? 'bg-primary text-on-primary'
                  : 'bg-surface-container-highest text-on-surface-variant hover:text-on-surface'
              }`}
            >
              <Icon name={voiceEnabled ? 'voice_on' : 'voice_off'} size={14} />
              <span className="hidden sm:inline">{t.voiceCuesLabel}</span>
            </button>

            {!show3D && (
              <div className="h-8 px-1.5 rounded-full bg-surface-container-highest flex items-center gap-1">
                <button
                  type="button"
                  data-testid="brew-music-toggle-2d"
                  aria-pressed={musicState.isPlaying}
                  aria-label={musicState.isPlaying ? t.musicPauseAria : t.musicPlayAria}
                  onClick={handleToggleMusic}
                  className="h-6 px-1.5 rounded-full flex items-center gap-1 font-mono text-[11px] uppercase tracking-[0.06em] font-semibold text-on-surface hover:bg-surface-dim transition-colors"
                >
                  <Icon
                    name="vinyl"
                    size={14}
                    className={
                      musicState.isPlaying
                        ? 'text-secondary animate-spin [animation-duration:4s]'
                        : 'text-on-surface-variant'
                    }
                  />
                  <Icon name={musicState.isPlaying ? 'pause' : 'play_arrow'} size={12} />
                </button>
                <button
                  type="button"
                  data-testid="brew-music-next-2d"
                  aria-label={t.musicNextTrackAria}
                  onClick={handleNextMusicTrack}
                  className="w-6 h-6 rounded-full flex items-center justify-center text-on-surface-variant hover:text-on-surface hover:bg-surface-dim transition-colors"
                >
                  <Icon name="skip_next" size={12} />
                </button>
              </div>
            )}

            <button
              type="button"
              data-testid="scene-3d-toggle"
              aria-pressed={show3D}
              aria-label={t.scene3dToggleAria}
              onClick={() => setShow3D((prev) => !prev)}
              className={`h-8 px-2.5 rounded-full flex items-center gap-1.5 font-mono text-[11px] uppercase tracking-[0.06em] font-semibold transition-colors ${
                show3D
                  ? 'bg-surface-container-highest text-on-surface hover:bg-surface-dim'
                  : 'bg-secondary-fixed text-on-secondary-fixed'
              }`}
            >
              <Icon name={show3D ? 'view_in_ar' : 'timer'} size={14} />
              <span className="hidden sm:inline">
                {show3D ? t.scene3dToggleLabel : t.scene2dModeLabel}
              </span>
            </button>

            <div className="bg-surface-container-highest px-3 py-1 rounded-full shrink-0">
              <span className="font-mono text-[13px] text-on-surface font-semibold tabular-nums">
                {session.ratioText}
              </span>
            </div>
          </div>
        </div>
      </section>

      {/* Equipment-Specific 3D Brew Ritual Viewport (Lazy-loaded, toggleable to 2D Light mode) */}
      {show3D && (
        <BrewSceneErrorBoundary onUnavailable={fallbackTo2D}>
          <section className="px-3 sm:px-6 pb-3 sm:pb-5">
            <Suspense
              fallback={
                <div className="w-full h-[196px] sm:h-[290px] lg:h-[360px] rounded-2xl bg-surface-container-low border border-outline-variant/40 flex flex-col items-center justify-center gap-2 text-on-surface-variant">
                  <Icon name="view_in_ar" size={28} />
                  <span className="font-mono text-xs uppercase tracking-[0.08em]">
                    {t.scene3dLoading}
                  </span>
                </div>
              }
            >
              <BrewRitual3DCanvas
                onUnavailable={fallbackTo2D}
                equipment={equipment}
                visualPhase={visualPhase}
                paused={hasStarted && !isRunning && !isComplete}
                activeStageKind={activeStep?.stageKind}
                vesselState={vesselState}
                milestones={milestones}
                fillProgress={fillProgress}
                elapsedSec={elapsedSec}
                liveWeightGrams={displayScaleWeight}
                coffeeDoseGrams={session.coffeeGrams}
                targetWaterGrams={session.waterGrams}
                roastName={session.roastName}
                methodLabel={session.methodLabel}
                hasCoffeeDosed={hasCoffeeDosed}
                agitationKind={agitationKind}
                ingredientOrder={ingredientOrder}
                isBloomWait={isInPourWaitSubPhase && stepSubPhase.isBloomWait}
                isPourWait={isInPourWaitSubPhase}
                requestedCups={session.cupCount}
                lang={lang}
                t={t}
                onSaveToLog={() => setLogModalOpen(true)}
                isMusicPlaying={musicState.isPlaying}
                isMusicBuffering={musicState.isBuffering}
                musicTrackTitle={BREW_MUSIC_TRACKS[musicState.trackIndex]?.title}
                onToggleMusic={handleToggleMusic}
                onNextMusicTrack={handleNextMusicTrack}
              />
            </Suspense>
          </section>
        </BrewSceneErrorBoundary>
      )}

      {/* Responsive Desktop Split: Left (Stopwatch + Phase Focus), Right (Brew Plan + Specs) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-3.5 sm:gap-5 lg:gap-6 px-3 sm:px-6 items-start">
        <div className="lg:col-span-6">
          {/* Unified Stopwatch + Dynamic Phase Focus Hero Card (Side-by-side on mobile for single-glance brewing) */}
          <section className="bg-surface-container-lowest rounded-xl p-3.5 sm:p-5 lg:p-6 shadow-sm">
            <div className="flex flex-row lg:flex-col items-center lg:items-stretch gap-3 sm:gap-4 lg:gap-5">
              {/* Stopwatch & Progress Focal Ring */}
              <div className="shrink-0 flex flex-col items-center lg:py-1">
                <div className="relative w-[114px] h-[114px] sm:w-[140px] sm:h-[140px] lg:w-60 lg:h-60 flex items-center justify-center">
                  <svg className="w-full h-full -rotate-90" viewBox="0 0 240 240" aria-hidden="true">
                    <circle
                      className="text-surface-container-highest stroke-[9] lg:stroke-[6]"
                      cx="120"
                      cy="120"
                      fill="none"
                      r="102"
                      stroke="currentColor"
                      strokeLinecap="round"
                    />
                    <circle
                      className="text-secondary transition-all duration-300 stroke-[9] lg:stroke-[6]"
                      cx="120"
                      cy="120"
                      fill="none"
                      r="102"
                      stroke="currentColor"
                      strokeDasharray={RING_CIRCUMFERENCE}
                      strokeDashoffset={dashOffset}
                      strokeLinecap="round"
                    />
                  </svg>
                  <div className="absolute inset-0 flex flex-col items-center justify-center text-center select-none px-1.5">
                    <span className="font-mono text-[8px] sm:text-[9px] lg:text-[11px] text-on-surface-variant uppercase tracking-[0.1em] lg:tracking-[0.12em] font-semibold mb-0.5 lg:mb-1">
                      {t.totalElapsed}
                    </span>
                    <span
                      data-testid="session-timer"
                      className="font-mono text-[23px] leading-[25px] sm:text-[30px] sm:leading-[34px] lg:text-[42px] lg:leading-[46px] text-on-surface font-medium tracking-tight tabular-nums"
                    >
                      {formatTime(elapsedSec)}
                    </span>
                    <div className="flex items-center gap-1 mt-1 lg:mt-2 bg-surface-container px-1.5 sm:px-2.5 lg:px-3 py-0.5 rounded-full max-w-[96px] sm:max-w-[124px] lg:max-w-none">
                      <Icon
                        name={countdownRemaining !== null ? 'volume_up' : 'water_drop'}
                        size={11}
                        className="text-secondary shrink-0"
                      />
                      <span
                        data-testid="session-target-badge"
                        className="font-mono text-[9px] sm:text-[10px] lg:text-[11px] text-on-surface-variant uppercase tabular-nums truncate"
                      >
                        {isAwaitingDrawdown
                          ? t.dialIn.signedSeconds(elapsedSec - session.targetDurationSec)
                          : countdownRemaining !== null
                          ? `${t.nextLabel} • ${countdownRemaining}${lang === 'tr' ? 'sn' : 's'}`
                          : `${t.targetPrefix} ${formatTime(session.targetDurationSec)}`}
                      </span>
                    </div>
                  </div>
                </div>
              </div>

              {/* Active Phase Core Info */}
              <div className="flex-1 min-w-0 flex flex-col gap-1.5">
                <div className="flex items-center justify-between gap-1.5 flex-wrap">
                  <div className="flex items-center gap-1.5 min-w-0">
                    <span className="font-mono text-[10px] sm:text-[11px] text-secondary uppercase font-semibold tracking-[0.08em] whitespace-nowrap">
                      {t.phaseOf(activeStepIdx + 1, milestones.length)}
                    </span>
                    <span className="text-on-surface-variant text-[11px] sm:text-[12px]">•</span>
                    <span className="text-[11px] sm:text-[12px] text-on-surface-variant truncate">
                      {lang === 'tr' ? activeStep.phaseSubtitleTr : activeStep.phaseSubtitle}
                    </span>
                  </div>
                  <div
                    data-testid="active-subphase-badge"
                    className={`flex items-center gap-1 px-2 sm:px-2.5 py-0.5 rounded-full shrink-0 transition-colors ${
                      isInPourWaitSubPhase
                        ? 'bg-primary text-on-primary'
                        : 'bg-secondary-fixed text-on-secondary-fixed'
                    }`}
                  >
                    <Icon
                      name={
                        isInPourWaitSubPhase
                          ? 'hourglass_top'
                          : isInPourActiveSubPhase
                            ? 'water_drop'
                            : isComplete
                              ? 'check_circle'
                              : 'coffee_maker'
                      }
                      size={12}
                    />
                    <span className="font-mono text-[9px] sm:text-[10px] uppercase tracking-wider font-semibold whitespace-nowrap">
                      {activePhaseBadgeLabel}
                    </span>
                  </div>
                </div>

                <div className="flex flex-col sm:flex-row sm:items-baseline sm:justify-between gap-1.5 py-0.5 sm:py-1">
                  <div className="min-w-0">
                    <span
                      data-testid="active-step-headline"
                      className="text-[19px] leading-snug sm:text-[23px] lg:text-[26px] text-on-surface font-semibold block tracking-tight"
                    >
                      {activeHeadline}
                    </span>
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 mt-0.5">
                      <p className="text-[11px] sm:text-[12px] text-on-surface-variant">
                        {t.scaleReading}{' '}
                        <span
                          data-testid="session-weight"
                          className="font-mono text-[13px] sm:text-[14px] text-on-surface font-semibold tabular-nums"
                        >
                          {formatWaterAmount(displayScaleWeight)}g
                        </span>
                      </p>
                      {hasStarted && activeStep.stageKind === 'dose_coffee' && (
                        <span
                          data-testid="scale-tare-reminder"
                          className="font-mono text-[10px] uppercase tracking-[0.06em] font-semibold text-secondary"
                        >
                          · {t.scaleTareNextBadge}
                        </span>
                      )}
                      {hasStarted && scaleState.isJustTared && (
                        <span
                          data-testid="scale-tared-badge"
                          className="font-mono text-[10px] uppercase tracking-[0.06em] font-semibold text-secondary"
                        >
                          · {displayScaleWeight <= 0 ? t.scaleTaredZeroBadge : t.scaleTaredBadge}
                        </span>
                      )}
                      {hasStarted &&
                        !isComplete &&
                        activeStep.stageKind === 'pour_water' &&
                        (activeStep.waitDurationSec ?? 0) > 0 && (
                          <span
                            data-testid="pour-wait-split-meta"
                            className="font-mono text-[10px] text-on-surface-variant tabular-nums"
                          >
                            · {activeStep.pourDurationSec}s {lang === 'tr' ? 'döküş' : 'pour'} /{' '}
                            {activeStep.waitDurationSec}s {lang === 'tr' ? 'bekleme' : 'wait'}
                          </span>
                        )}
                    </div>
                  </div>
                  <div className="sm:text-right shrink-0">
                    <span
                      data-testid="active-step-remaining"
                      className="font-mono text-[11px] sm:text-[13px] text-secondary font-semibold bg-secondary-fixed/50 px-2 sm:px-2.5 py-0.5 sm:py-1 rounded-lg inline-block tabular-nums whitespace-nowrap"
                    >
                      {!hasStarted
                        ? `${session.coffeeGrams}g / ${formatWaterAmount(session.waterGrams)}ml`
                        : isInPourWaitSubPhase
                          ? t.timeRemainingSuffix(stepSubPhase.phaseRemainingSec)
                          : weightRemaining > 0
                            ? `${t.leftSuffix(weightRemaining)} · ${stepSubPhase.phaseRemainingSec}s`
                            : isComplete
                              ? t.completeCheck
                              : t.timeRemainingSuffix(stepSubPhase.phaseRemainingSec)}
                    </span>
                  </div>
                </div>
              </div>
            </div>

            {/* Live Sub-Phase / Gram Visual Gauge Bar */}
            <div className="w-full bg-surface-container-high h-2 rounded-full overflow-hidden my-3 sm:my-4">
              <div
                className={`h-full rounded-full transition-all duration-300 ${
                  isInPourWaitSubPhase ? 'bg-primary' : 'bg-secondary'
                }`}
                style={{ width: `${gaugePct}%` }}
              />
            </div>

            {/* Sensorial Field Note Instruction */}
            <div className="bg-surface-container-low rounded-lg p-2.5 sm:p-3.5 flex items-start gap-2.5">
              <Icon name="psychology_alt" size={18} className="text-secondary mt-0.5 shrink-0" />
              <div className="flex flex-col min-w-0">
                <span className="font-mono text-[10px] text-on-surface-variant uppercase tracking-[0.08em] font-semibold mb-0.5">
                  {t.baristaTactileCue}
                </span>
                <p className="text-[12px] sm:text-[13px] text-on-surface leading-relaxed">
                  {lang === 'tr' ? activeStep.cueTr : activeStep.cue}
                </p>
              </div>
            </div>
          </section>
        </div>

        {/* Right Column: Ritual Step Progression Timeline + Specs */}
        <div className="lg:col-span-6 flex flex-col gap-4 sm:gap-5">
          <section>
            <div className="flex items-center justify-between mb-2 sm:mb-3 px-1">
              <h2 className="text-[17px] sm:text-[18px] text-on-surface font-semibold">{t.brewPlan}</h2>
              <span className="font-mono text-[11px] text-on-surface-variant uppercase tracking-[0.08em] font-semibold">
                {t.milestonesCount(milestones.length)}
              </span>
            </div>

            <div className="flex flex-col gap-2 sm:gap-2.5">
              {milestones.map((step, idx) => {
                const isDone = hasStarted && idx < activeStepIdx;
                const isCurrent = idx === activeStepIdx;
                const titleText = lang === 'tr' ? step.titleTr : step.title;
                const waitSplitSuffix =
                  step.stageKind === 'pour_water' && (step.waitDurationSec ?? 0) > 0
                    ? ` · ${step.pourDurationSec}s+${step.waitDurationSec}s`
                    : '';
                const isVesselAdd = step.stageKind === 'bypass_water' || step.stageKind === 'add_ice';
                const addedGrams = step.amountGrams ?? step.pourAmountGrams ?? 0;
                const vesselAddLabel =
                  (step.targetVessel ?? 'carafe') === 'carafe'
                    ? `+${formatWaterAmount(addedGrams)}g → ${formatWaterAmount(step.targetWeightGrams)}g`
                    : `+${formatWaterAmount(addedGrams)}g`;
                const subText =
                  step.stageKind === 'dose_coffee'
                    ? `${session.coffeeGrams}g • ${formatTime(step.startSec)}–${formatTime(step.endSec)}`
                    : isVesselAdd
                      ? `${vesselAddLabel} • ${formatTime(step.startSec)}–${formatTime(step.endSec)}`
                      : step.pourAmountGrams > 0
                        ? `${formatWaterAmount(step.amountGrams ?? step.targetWeightGrams)}g • ${formatTime(step.startSec)}–${formatTime(step.endSec)}${waitSplitSuffix}`
                        : `${lang === 'tr' ? step.phaseSubtitleTr : step.phaseSubtitle} • ${formatTime(step.endSec)}`;

                return (
                  <button
                    key={step.id}
                    type="button"
                    disabled={isAwaitingDrawdown || isComplete}
                    onClick={() => {
                      unlockBrewAudio();
                      if (!hasStarted) onTimerStarted?.();
                      recordManualBloomSkip(idx);
                      setHasStarted(true);
                      setIsRunning(true);
                      setStepOffsetSec(step.startSec - elapsedSec);
                      startedAtMsRef.current ??= Date.now();
                      activeStepIdxRef.current = idx;
                      setActiveStepIdx(idx);
                      setCurrentWeight(idx === 0 ? 0 : milestones[idx - 1].targetWeightGrams);
                      triggerCue(stageKindToCueKind(step.stageKind, step.pourAmountGrams), step);
                    }}
                    className={`w-full text-left rounded-xl p-3 sm:p-4 flex items-center justify-between gap-2.5 sm:gap-3 transition-all ${
                      isCurrent
                        ? 'bg-surface-container-lowest shadow-sm ring-1 ring-secondary/25'
                        : isDone
                          ? 'bg-surface-container-low opacity-80'
                          : 'bg-surface-container-low hover:bg-surface-container'
                    }`}
                  >
                    <div className="flex items-center gap-3 sm:gap-3.5 min-w-0">
                      {isDone ? (
                        <div className="w-8 h-8 sm:w-9 sm:h-9 rounded-full bg-primary flex items-center justify-center text-on-primary shrink-0">
                          <Icon name="check" size={16} />
                        </div>
                      ) : isCurrent ? (
                        <div className="w-8 h-8 sm:w-9 sm:h-9 rounded-full bg-secondary flex items-center justify-center text-on-secondary shrink-0 shadow-sm">
                          <Icon
                            name={
                              step.stageKind === 'dose_coffee'
                                ? 'grain'
                                : step.stageKind === 'add_ice' ? 'cube_3d'
                                : step.stageKind === 'serve_cup' ? 'local_cafe'
                                : step.stageKind === 'swirl' ||
                                    step.stageKind === 'stir' ||
                                    step.stageKind === 'break_crust'
                                  ? 'replay'
                                  : 'water_drop'
                            }
                            size={16}
                          />
                        </div>
                      ) : (
                        <div className="w-8 h-8 sm:w-9 sm:h-9 rounded-full bg-surface-container-highest flex items-center justify-center text-on-surface-variant shrink-0">
                          <span className="font-mono text-[12px] sm:text-[13px] font-semibold">
                            {step.stepNumber}
                          </span>
                        </div>
                      )}

                      <div className="flex flex-col min-w-0">
                        <div className="flex items-center gap-1.5">
                          <span
                            className={`text-[14px] sm:text-[15px] font-semibold truncate ${
                              isDone
                                ? 'text-on-surface line-through decoration-on-surface-variant/40'
                                : 'text-on-surface'
                            }`}
                          >
                            {titleText}
                          </span>
                          {isCurrent && hasStarted && (
                            <span className="w-1.5 h-1.5 rounded-full bg-secondary shrink-0" />
                          )}
                        </div>
                        <span
                          className={`text-[12px] truncate ${
                            isCurrent ? 'text-secondary font-medium' : 'text-on-surface-variant'
                          }`}
                        >
                          {isCurrent && hasStarted
                            ? `${
                                step.stageKind === 'dose_coffee'
                                  ? `${session.coffeeGrams}g`
                                  : isVesselAdd
                                    ? vesselAddLabel
                                    : `${formatWaterAmount(step.amountGrams ?? step.targetWeightGrams)}g`
                              } • ${
                                isInPourWaitSubPhase
                                  ? stepSubPhase.isBloomWait
                                    ? t.subPhaseBloomBadge
                                    : t.subPhaseWaitBadge
                                  : isInPourActiveSubPhase
                                    ? t.subPhasePouringBadge
                                    : t.currentStageLabel
                              }`
                            : subText}
                        </span>
                      </div>
                    </div>

                    <span
                      className={`font-mono text-[11px] uppercase tracking-[0.08em] shrink-0 tabular-nums ${
                        isCurrent
                          ? 'text-secondary font-semibold'
                          : 'text-on-surface-variant font-medium'
                      }`}
                    >
                      {isDone
                        ? t.doneLabel
                        : isCurrent && hasStarted
                          ? t.active
                          : formatTime(step.startSec)}
                    </span>
                  </button>
                );
              })}
            </div>
          </section>

          {/* Tactile Extraction Visual Context (2-card bento) */}
          <section className="grid grid-cols-2 gap-3">
            <div className="bg-surface-container-low p-4 rounded-xl flex flex-col justify-between">
              <div className="flex items-center gap-1.5 text-on-surface-variant mb-2">
                <Icon name="thermostat" size={17} />
                <span className="font-mono text-[11px] uppercase tracking-[0.08em] font-semibold">
                  {t.waterTemp}
                </span>
              </div>
              <div className="flex items-baseline gap-1.5">
                <span className="text-[24px] text-on-surface font-semibold tabular-nums">
                  {displayTempNum}°
                </span>
                <span className="font-mono text-[11px] text-on-surface-variant">
                  {displayTempUnitLabel}
                </span>
              </div>
              <span className="text-[12px] text-on-surface-variant mt-1 truncate">
                {session.roastName}
              </span>
            </div>

            <div className="bg-surface-container-low p-4 rounded-xl flex flex-col justify-between">
              <div className="flex items-center gap-1.5 text-on-surface-variant mb-2">
                <Icon name="grain" size={17} />
                <span className="font-mono text-[11px] uppercase tracking-[0.08em] font-semibold">
                  {t.grindSpec}
                </span>
              </div>
              <div className="flex items-baseline gap-1.5">
                <span className="text-[22px] text-on-surface font-semibold truncate">
                  {localizeGrind(session.grindLabel, lang)}
                </span>
              </div>
              <span className="text-[12px] text-on-surface-variant mt-1 truncate">
                {session.grindDetail}
              </span>
            </div>
          </section>
        </div>
      </div>

      {/* Floating Fixed Brew Controls Bar */}
      <div className="fixed bottom-3 sm:bottom-5 left-0 right-0 px-3 sm:px-4 pb-safe z-40 pointer-events-none">
        <div className="max-w-md mx-auto bg-surface-container-lowest/95 backdrop-blur-md rounded-xl p-2.5 shadow-xl border border-outline-variant/30 flex items-center justify-between gap-2 pointer-events-auto">
          <button
            type="button"
            aria-label="Reset Timer"
            onClick={handleReset}
            className="w-12 h-12 rounded-lg bg-surface-container-low text-on-surface flex items-center justify-center active:scale-95 transition-transform hover:bg-surface-container shrink-0"
          >
            <Icon name="restart_alt" size={19} />
          </button>

          <button
            type="button"
            data-testid="session-play-btn"
            onClick={handleTogglePlay}
            className={`flex-1 h-12 rounded-lg flex items-center justify-center gap-2 active:scale-95 transition-all text-[15px] font-semibold shadow-sm ${
              isRunning
                ? 'bg-primary text-on-primary'
                : 'bg-secondary text-on-secondary'
            }`}
          >
            <Icon name={isRunning ? 'pause' : 'play_arrow'} size={18} />
            <span>
              {!hasStarted ? t.startTimerBtn : isRunning ? t.pauseFlow : t.resumePour}
            </span>
          </button>

          <button
            type="button"
            data-testid="session-next-btn"
            onClick={canConfirmDrawdown ? finishBrew : handleNextStep}
            className="h-12 px-4 rounded-lg bg-secondary text-on-secondary flex items-center justify-center gap-1 active:scale-95 transition-transform font-mono text-[13px] font-semibold shrink-0"
          >
            <span>
              {isComplete ? t.saveBrewToLogBtn : canConfirmDrawdown ? t.dialIn.drawdownDone : isFinalStep ? t.finishBrewBtn : t.nextLabel}
            </span>
            <Icon name={isComplete || isFinalStep ? 'check_circle' : 'skip_next'} size={17} />
          </button>
        </div>
      </div>

      {/* Finish & Save to Brew Log Modal */}
      {logModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="finishLogTitle"
          className="fixed inset-0 z-[65] flex items-end sm:items-center justify-center bg-primary/40 backdrop-blur-sm p-0 sm:p-4"
          onClick={(e) => {
            if (e.target === e.currentTarget) setLogModalOpen(false);
          }}
        >
          <div className="w-full max-w-md max-h-[92dvh] overflow-y-auto bg-surface rounded-t-2xl sm:rounded-2xl shadow-xl p-6">
            <div className="flex items-center justify-between mb-4">
              <div>
                <span className="font-mono text-[11px] uppercase tracking-[0.08em] text-secondary font-semibold block">
                  {session.methodLabel} · {formatTime(elapsedSec)}
                </span>
                <h3 id="finishLogTitle" className="text-[18px] text-on-surface font-semibold">
                  {t.saveToLogTitle}
                </h3>
              </div>
              <button
                type="button"
                aria-label={t.closeLabel}
                onClick={() => setLogModalOpen(false)}
                className="w-9 h-9 rounded-full bg-surface-container flex items-center justify-center text-on-surface-variant"
              >
                <Icon name="close" size={18} />
              </button>
            </div>

            <form className="flex flex-col gap-4" onSubmit={handleSaveLog}>
              <div className="flex items-center justify-between bg-surface-container-low rounded-xl p-3.5 font-mono text-[13px] tabular-nums">
                <span>
                  {session.coffeeGrams}g → {formatWaterAmount(finalWaterGrams)}g
                </span>
                <span className="text-secondary font-semibold">
                  {displayTempNum}°{tempUnit}
                </span>
              </div>

              <div className="flex flex-col gap-1.5">
                <div className="flex items-center justify-between">
                  <label
                    htmlFor="finishScoreSlider"
                    className="font-mono text-[11px] uppercase tracking-[0.08em] text-on-surface-variant font-semibold"
                  >
                    {t.cupScoreLabel}
                  </label>
                  <span className="font-mono text-[16px] font-bold text-secondary tabular-nums">
                    {logScore >= 9 && <span className="mr-2 text-xs">{t.dialIn.greatScore}</span>}
                    ★ {logScore.toFixed(1)} / 10
                  </span>
                </div>
                <input
                  id="finishScoreSlider"
                  type="range"
                  min={1}
                  max={10}
                  step={0.1}
                  value={logScore}
                  onChange={(e) => setLogScore(parseFloat(e.target.value))}
                  className="w-full accent-secondary"
                />
              </div>

              <BrewFeedbackTags t={t} taste={tasteTag} strength={strengthTag} onTaste={setTasteTag} onStrength={setStrengthTag} />

              <div className="rounded-lg bg-surface-container-low p-3 text-sm tabular-nums">
                {t.targetPrefix} {formatTime(session.targetDurationSec)} → {t.dialIn.actual} {formatTime(durationSec)}
                {' '}({t.dialIn.signedSeconds(durationSec - session.targetDurationSec)})
              </div>
              {delta && <p className="rounded-lg bg-surface-container-low p-3 text-sm text-secondary">{delta.summary}</p>}
              {offerRecipe && (
                <label className="flex items-center gap-2 rounded-lg bg-secondary-container p-3 text-sm text-on-secondary-container">
                  <input type="checkbox" checked={saveDerivedRecipe} onChange={(e) => setSaveDerivedRecipe(e.target.checked)} />
                  {t.dialIn.saveRealized}
                </label>
              )}

              <div className="flex flex-col gap-1">
                <label
                  htmlFor="finishNotesInput"
                  className="font-mono text-[11px] uppercase tracking-[0.08em] text-on-surface-variant font-semibold"
                >
                  {t.tastingNotesLabel}
                </label>
                <textarea
                  id="finishNotesInput"
                  rows={3}
                  value={logNotes}
                  onChange={(e) => setLogNotes(e.target.value)}
                  className="w-full p-3 rounded-lg bg-surface-container-low border border-outline-variant/60 text-on-surface text-[13px] focus:outline-none focus:border-primary"
                />
              </div>

              <div className="flex items-center gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setLogModalOpen(false)}
                  className="flex-1 h-11 rounded-xl bg-surface-container text-on-surface text-[14px] font-medium"
                >
                  {t.cancel}
                </button>
                <button
                  type="submit"
                  className="flex-[2] h-11 rounded-xl bg-primary text-on-primary text-[14px] font-semibold hover:opacity-90"
                >
                  {t.saveLogEntry}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
