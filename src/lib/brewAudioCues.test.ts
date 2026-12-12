import { test } from 'vitest';
import assert from 'node:assert/strict';
import { buildMilestonesForBrew } from './brewMath.ts';
import { compileSequenceToMilestones, createDefaultStepForKind, getDefaultSequenceForEquipment } from './pourSequences.ts';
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

test('legacy milestones use pour grams to distinguish pouring from steeping', () => {
  const milestones = buildMilestonesForBrew(20, 300, 'v60', 180);
  const legacyPour = { ...milestones[1], stageKind: undefined };
  const legacySteep = { ...legacyPour, pourAmountGrams: 0 };

  for (const [step, expectedKind] of [[legacyPour, 'pour'], [legacySteep, 'steep']] as const) {
    const manualCue = stageKindToCueKind(step.stageKind, step.pourAmountGrams);
    const tickCue = resolveBrewTickCue(step.startSec, [milestones[0], step], 0, 180);
    assert.equal(manualCue, expectedKind);
    assert.equal(tickCue?.kind, expectedKind);
  }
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


test('ice, bypass and serving cues announce the vessel and amount in each language', () => {
  const base = buildMilestonesForBrew(20, 300, 'v60', 180)[0];
  for (const [stageKind, cue] of [['add_ice', 'ice'], ['bypass_water', 'bypass'], ['serve_cup', 'serve']] as const) {
    assert.equal(stageKindToCueKind(stageKind), cue);
    for (const targetVessel of ['cup', 'carafe'] as const) {
      const opts = { coffeeGrams: 20, equipment: 'frenchpress' as const, milestone: { ...base, stageKind, targetVessel, amountGrams: 75 } };
      const en = formatVoiceCallout(cue, 'en', opts) ?? '';
      const tr = formatVoiceCallout(cue, 'tr', opts) ?? '';
      if (cue === 'serve') {
        assert.match(en, /French Press into the serving cup/);
        assert.match(tr, /French Press’ten servis fincanına/);
      } else {
        assert.match(en, /75 grams/);
        assert.match(tr, /75 gram/);
        assert.match(en, targetVessel === 'carafe' ? /French Press/ : /serving cup/);
        assert.match(tr, targetVessel === 'carafe' ? /French Press/ : /fincanına/);
        assert.match(en, cue === 'ice' ? /ice/ : /hot water/);
        assert.match(tr, cue === 'ice' ? /buz/ : /sıcak su/);
      }
    }
  }
});

test('V60 and Clever voice cues name the carafe in English and Turkish', () => {
  for (const equipment of ['v60', 'clever'] as const) {
    const opts = { equipment, coffeeGrams: 20 };
    assert.equal(formatVoiceCallout('ice', 'en', opts), 'Add 100 grams of ice to the carafe.');
    assert.equal(formatVoiceCallout('ice', 'tr', opts), 'Sürahiye 100 gram buz ekleyin.');
    assert.equal(formatVoiceCallout('bypass', 'en', opts), 'Dilute with 50 grams of hot water in the carafe.');
    assert.equal(formatVoiceCallout('bypass', 'tr', opts), 'Seyreltmek için sürahiye 50 gram sıcak su ekleyin.');
    assert.equal(formatVoiceCallout('serve', 'en', opts), 'Pour from the carafe into the serving cup.');
    assert.equal(formatVoiceCallout('serve', 'tr', opts), 'Sürahiden servis fincanına dökün.');
  }
});

test('tick cues enter ice, bypass and serving at their boundaries and never announce a bypass wait', () => {
  const steps = (['pour_water', 'add_ice', 'bypass_water', 'serve_cup'] as const)
    .map((kind) => createDefaultStepForKind(kind, 'v60'));
  const milestones = compileSequenceToMilestones({ ...getDefaultSequenceForEquipment('v60'), steps }, 20, 300);
  const duration = milestones[3].endSec;
  for (const [idx, kind] of ['ice', 'bypass', 'serve'].entries()) {
    assert.deepEqual(resolveBrewTickCue(milestones[idx].endSec, milestones, idx, duration),
      { kind, stepIndex: idx + 1, milestone: milestones[idx + 1] });
  }
  const bypass = milestones[2];
  for (let t = bypass.startSec; t <= bypass.endSec; t++) {
    assert.notEqual(resolveBrewTickCue(t, milestones, 2, duration)?.kind, 'wait');
  }
});

test('Clever carafe ice, release and serve cues emit cleanly without wait cues on add_ice', () => {
  const steps = (['add_ice', 'pour_water', 'dose_coffee', 'steep', 'release', 'serve_cup'] as const)
    .map((kind) => createDefaultStepForKind(kind, 'clever', 'carafe'));
  const milestones = compileSequenceToMilestones({ ...getDefaultSequenceForEquipment('clever'), steps }, 20, 200);
  const duration = milestones[5].endSec;
  for (let t = milestones[0].startSec; t <= milestones[0].endSec; t++) {
    assert.notEqual(resolveBrewTickCue(t, milestones, 0, duration)?.kind, 'wait');
  }
  assert.deepEqual(resolveBrewTickCue(milestones[3].endSec, milestones, 3, duration), {
    kind: 'release', stepIndex: 4, milestone: milestones[4],
  });
  assert.deepEqual(resolveBrewTickCue(milestones[4].endSec, milestones, 4, duration), {
    kind: 'serve', stepIndex: 5, milestone: milestones[5],
  });
});
