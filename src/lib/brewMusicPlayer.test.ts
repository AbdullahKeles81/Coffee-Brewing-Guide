import assert from 'node:assert/strict';
import { test } from 'vitest';
import {
  BREW_MUSIC_TRACKS,
  computeMusicGain,
  nextTrackIndex,
  resolveAutoMusicAction,
} from './brewMusicPlayer.ts';

test('BREW_MUSIC_TRACKS contains the two morning pour streaming tracks', () => {
  assert.equal(BREW_MUSIC_TRACKS.length, 2);
  assert.equal(BREW_MUSIC_TRACKS[0].src, '/audio/slow-morning-pour.mp3');
  assert.equal(BREW_MUSIC_TRACKS[1].src, '/audio/the-morning-pour.mp3');
});

test('nextTrackIndex wraps cleanly across available tracks', () => {
  assert.equal(nextTrackIndex(0, 2), 1);
  assert.equal(nextTrackIndex(1, 2), 0);
  assert.equal(nextTrackIndex(-1, 2), 0);
  assert.equal(nextTrackIndex(0, 0), 0);
});

test('computeMusicGain scales down when ducked and clamps to [0, 1]', () => {
  assert.equal(computeMusicGain({ baseVolume: 0.4, ducked: false }), 0.4);
  const ducked = computeMusicGain({ baseVolume: 0.4, ducked: true, duckScale: 0.25 });
  assert.ok(Math.abs(ducked - 0.1) < 1e-9);
  assert.equal(computeMusicGain({ baseVolume: 2, ducked: false }), 1);
  assert.equal(computeMusicGain({ baseVolume: -0.5, ducked: false }), 0);
});

test('resolveAutoMusicAction handles start, resume, pause, reset, and complete', () => {
  assert.equal(resolveAutoMusicAction('brew_start', true, false), 'play');
  assert.equal(resolveAutoMusicAction('brew_start', false, false), 'none');
  assert.equal(resolveAutoMusicAction('brew_resume', true, false), 'play');
  assert.equal(resolveAutoMusicAction('brew_resume', false, false), 'none');

  assert.equal(resolveAutoMusicAction('brew_pause', true, true), 'pause');
  assert.equal(resolveAutoMusicAction('brew_pause', true, false), 'none');
  assert.equal(resolveAutoMusicAction('brew_reset', true, true), 'pause');
  assert.equal(resolveAutoMusicAction('brew_reset', true, false), 'none');

  assert.equal(resolveAutoMusicAction('brew_complete', true, true), 'none');
});
