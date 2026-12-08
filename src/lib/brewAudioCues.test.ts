import test from 'node:test';
import assert from 'node:assert/strict';
import { buildMilestonesForBrew } from './brewMath.ts';
import {
  formatVoiceCallout,
  resolveBrewTickCue,
  stageKindToCueKind,
} from './brewAudioCues.ts';

test('stageKindToCueKind maps every brew stage cleanly including agitation cues', () => {
  assert.equal(stageKindToCueKind('dose_coffee'), 'dose');
  assert.equal(stageKindToCueKind('pour_water'), 'pour');
  assert.equal(stageKindToCueKind('swirl'), 'agitate');
  assert.equal(stageKindToCueKind('stir'), 'agitate');
  assert.equal(stageKindToCueKind('break_crust'), 'agitate');
  assert.equal(stageKindToCueKind('steep'), 'steep');
  assert.equal(stageKindToCueKind('release'), 'release');
  assert.equal(stageKindToCueKind('plunge'), 'plunge');
  assert.equal(stageKindToCueKind(undefined, 60), 'pour');
  assert.equal(stageKindToCueKind(undefined, 0), 'steep');
});

test('resolveBrewTickCue emits 3-2-1 countdown ticks and step transition cues for V60', () => {
  const milestones = buildMilestonesForBrew(20, 300, 'v60', 180);
  const firstEnd = milestones[0].endSec;

  assert.equal(resolveBrewTickCue(Math.max(1, firstEnd - 5), milestones, 0, 180), null);

  const tick3 = resolveBrewTickCue(firstEnd - 3, milestones, 0, 180);
  assert.deepEqual(tick3, { kind: 'countdown_tick', stepIndex: 0, secondsRemaining: 3 });

  const tick1 = resolveBrewTickCue(firstEnd - 1, milestones, 0, 180);
  assert.deepEqual(tick1, { kind: 'countdown_tick', stepIndex: 0, secondsRemaining: 1 });

  // Boundary transitions to Step 1 (pour_water bloom)
  const pourEvent = resolveBrewTickCue(firstEnd, milestones, 0, 180);
  assert.equal(pourEvent?.kind, 'pour');
  assert.equal(pourEvent?.stepIndex, 1);

  // Final completion at 180s on last step
  const finalIdx = milestones.length - 1;
  const preFinal = resolveBrewTickCue(178, milestones, finalIdx, 180);
  assert.deepEqual(preFinal, { kind: 'countdown_tick', stepIndex: finalIdx, secondsRemaining: 2 });

  const doneEvent = resolveBrewTickCue(180, milestones, finalIdx, 180);
  assert.deepEqual(doneEvent, { kind: 'complete', stepIndex: finalIdx });
});

test('resolveBrewTickCue handles water-first Clever release and French Press plunge cues', () => {
  const cleverMilestones = buildMilestonesForBrew(20, 266.66, 'clever', 240);
  const doseEvent = resolveBrewTickCue(cleverMilestones[0].endSec, cleverMilestones, 0, 240);
  assert.equal(doseEvent?.kind, 'dose');

  const steepEvent = resolveBrewTickCue(cleverMilestones[1].endSec, cleverMilestones, 1, 240);
  assert.equal(steepEvent?.kind, 'steep');

  const releaseEvent = resolveBrewTickCue(cleverMilestones[2].endSec, cleverMilestones, 2, 240);
  assert.equal(releaseEvent?.kind, 'release');

  const fpMilestones = buildMilestonesForBrew(20, 266.66, 'frenchpress', 270);
  const plungeEvent = resolveBrewTickCue(fpMilestones[2].endSec, fpMilestones, 2, 270);
  assert.equal(plungeEvent?.kind, 'plunge');
});

test('formatVoiceCallout returns natural EN and TR hands-free phrases including agitation cues', () => {
  const milestones = buildMilestonesForBrew(20, 300, 'v60', 180);
  assert.equal(
    formatVoiceCallout('dose', 'en', { coffeeGrams: 20 }),
    'Add 20 grams of coffee, then tare the scale.'
  );
  assert.equal(
    formatVoiceCallout('dose', 'tr', { coffeeGrams: 20 }),
    '20 gram kahve ekleyin ve tartıyı sıfırlayın.'
  );
  assert.equal(
    formatVoiceCallout('pour', 'tr', { coffeeGrams: 20, milestone: milestones[1] }),
    '60 grama kadar su dökün.'
  );
  assert.equal(
    formatVoiceCallout('agitate', 'en', {
      coffeeGrams: 20,
      milestone: { ...milestones[1], stageKind: 'swirl' },
    }),
    'Give the brewer a gentle swirl now.'
  );
  assert.equal(
    formatVoiceCallout('agitate', 'tr', {
      coffeeGrams: 20,
      milestone: { ...milestones[1], stageKind: 'break_crust' },
    }),
    'Kabuğu kırın ve yüzeydeki köpüğü alın.'
  );
  assert.equal(
    formatVoiceCallout('complete', 'en', { coffeeGrams: 20 }),
    'Coffee is ready. Enjoy your brew.'
  );
  assert.equal(formatVoiceCallout('countdown_tick', 'en', { coffeeGrams: 20 }), null);
});

test('resolveBrewTickCue emits wait/bloom cue at pourEndSec and formats EN/TR voice callouts', () => {
  const milestones = buildMilestonesForBrew(20, 300, 'v60', 180);
  const bloomStep = milestones[1];
  assert.ok(bloomStep.pourEndSec !== undefined);
  assert.ok((bloomStep.waitDurationSec ?? 0) > 0);

  // One second before pour ends -> no wait cue yet
  assert.equal(
    resolveBrewTickCue(bloomStep.pourEndSec - 1, milestones, 1, 180),
    null
  );

  // Exact second pour finishes -> wait/bloom cue fires on the same stepIndex
  const waitEvent = resolveBrewTickCue(bloomStep.pourEndSec, milestones, 1, 180);
  assert.equal(waitEvent?.kind, 'wait');
  assert.equal(waitEvent?.stepIndex, 1);

  const enBloomPhrase = formatVoiceCallout('wait', 'en', {
    coffeeGrams: 20,
    milestone: bloomStep,
  });
  assert.match(enBloomPhrase || '', /bloom/i);

  const trBloomPhrase = formatVoiceCallout('wait', 'tr', {
    coffeeGrams: 20,
    milestone: bloomStep,
  });
  assert.match(trBloomPhrase || '', /bloom/i);

  // Non-bloom pour step uses generic wait phrase
  const mainStep = milestones[2];
  const enWaitPhrase = formatVoiceCallout('wait', 'en', {
    coffeeGrams: 20,
    milestone: mainStep,
  });
  assert.match(enWaitPhrase || '', /wait/i);
});

