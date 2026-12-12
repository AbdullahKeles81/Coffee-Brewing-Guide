export interface BrewMusicTrack {
  id: string;
  title: string;
  src: string;
}

export const BREW_MUSIC_TRACKS: readonly BrewMusicTrack[] = [
  {
    id: 'slow-morning-pour',
    title: 'Slow Morning Pour',
    src: '/audio/slow-morning-pour.mp3',
  },
  {
    id: 'the-morning-pour',
    title: 'The Morning Pour',
    src: '/audio/the-morning-pour.mp3',
  },
];

export type AutoMusicEvent =
  | 'brew_start'
  | 'brew_resume'
  | 'brew_pause'
  | 'brew_reset'
  | 'brew_complete';

export interface BrewMusicState {
  isPlaying: boolean;
  isBuffering: boolean;
  trackIndex: number;
}

export function nextTrackIndex(
  currentIndex: number,
  count: number = BREW_MUSIC_TRACKS.length
): number {
  if (count <= 0) return 0;
  const normalized = ((Math.trunc(currentIndex) % count) + count) % count;
  return (normalized + 1) % count;
}

export function computeMusicGain(opts: {
  baseVolume: number;
  ducked: boolean;
  duckScale?: number;
}): number {
  const scale = opts.ducked ? (opts.duckScale ?? 0.28) : 1;
  const raw = opts.baseVolume * scale;
  if (!Number.isFinite(raw)) return 0;
  return Math.min(1, Math.max(0, raw));
}

export function resolveAutoMusicAction(
  event: AutoMusicEvent,
  musicEnabled: boolean,
  isPlaying: boolean
): 'play' | 'pause' | 'none' {
  switch (event) {
    case 'brew_start':
    case 'brew_resume':
      return musicEnabled ? 'play' : 'none';
    case 'brew_pause':
    case 'brew_reset':
      return isPlaying ? 'pause' : 'none';
    case 'brew_complete':
      return 'none';
  }
}

const BASE_VOLUME = 0.36;
const DUCK_SCALE = 0.28;

export class BrewMusicController {
  private audio: HTMLAudioElement | null = null;
  private state: BrewMusicState;
  private wantPlaying = false;
  private isDucked = false;
  private duckTimer: number | null = null;
  private fadeTimer: number | null = null;
  private currentVolume = 0;
  private loadedTrackIndex: number | null = null;
  private listeners = new Set<(state: BrewMusicState) => void>();
  private disposed = false;

  constructor(initialTrackIndex = 0) {
    const count = BREW_MUSIC_TRACKS.length;
    const safeIndex =
      count > 0 ? ((Math.trunc(initialTrackIndex) % count) + count) % count : 0;
    this.state = {
      isPlaying: false,
      isBuffering: false,
      trackIndex: safeIndex,
    };
  }

  getState(): BrewMusicState {
    return this.state;
  }

  subscribe(listener: (state: BrewMusicState) => void): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  private emit(patch: Partial<BrewMusicState>): void {
    if (this.disposed) return;
    const next: BrewMusicState = { ...this.state, ...patch };
    if (
      next.isPlaying === this.state.isPlaying &&
      next.isBuffering === this.state.isBuffering &&
      next.trackIndex === this.state.trackIndex
    ) {
      return;
    }
    this.state = next;
    for (const listener of this.listeners) {
      listener(next);
    }
  }

  private getTargetGain(): number {
    return computeMusicGain({
      baseVolume: BASE_VOLUME,
      ducked: this.isDucked,
      duckScale: DUCK_SCALE,
    });
  }

  private clearFadeTimer(): void {
    if (this.fadeTimer !== null && typeof window !== 'undefined') {
      window.clearInterval(this.fadeTimer);
      this.fadeTimer = null;
    }
  }

  private setAudioVolume(val: number): void {
    const clamped = Math.min(1, Math.max(0, val));
    this.currentVolume = clamped;
    if (!this.audio) return;
    try {
      this.audio.volume = clamped;
    } catch {
      // Ignore read-only volume on restricted mobile browsers
    }
  }

  private rampToTarget(durationMs: number): void {
    this.clearFadeTimer();
    if (!this.audio || typeof window === 'undefined') return;
    const target = this.getTargetGain();
    const startVol = this.currentVolume;
    const stepMs = 30;
    const steps = Math.max(1, Math.round(durationMs / stepMs));
    let step = 0;

    this.fadeTimer = window.setInterval(() => {
      if (this.disposed || !this.audio) {
        this.clearFadeTimer();
        return;
      }
      step += 1;
      const t = Math.min(1, step / steps);
      this.setAudioVolume(startVol + (target - startVol) * t);
      if (t >= 1) {
        this.clearFadeTimer();
      }
    }, stepMs);
  }

  private onWaiting = () => {
    if (this.wantPlaying) {
      this.emit({ isBuffering: true });
    }
  };

  private onPlaying = () => {
    this.emit({ isPlaying: true, isBuffering: false });
    this.updateMediaSession();
  };

  private onPause = () => {
    if (!this.wantPlaying) {
      this.emit({ isPlaying: false, isBuffering: false });
      this.updateMediaSession();
    }
  };

  private onEnded = () => {
    const nextIdx = nextTrackIndex(this.state.trackIndex);
    this.switchTrack(nextIdx, true);
  };

  private onError = () => {
    this.wantPlaying = false;
    this.emit({ isPlaying: false, isBuffering: false });
  };

  private ensureAudio(): HTMLAudioElement | null {
    if (this.disposed || typeof Audio === 'undefined') return null;
    if (this.audio) return this.audio;

    const audio = new Audio();
    audio.preload = 'none';
    audio.crossOrigin = 'anonymous';
    audio.addEventListener('waiting', this.onWaiting);
    audio.addEventListener('playing', this.onPlaying);
    audio.addEventListener('canplay', this.onPlayingIfWant);
    audio.addEventListener('pause', this.onPause);
    audio.addEventListener('ended', this.onEnded);
    audio.addEventListener('error', this.onError);
    this.audio = audio;
    this.registerMediaSessionHandlers();
    return audio;
  }

  private onPlayingIfWant = () => {
    if (this.wantPlaying && this.audio && !this.audio.paused) {
      this.emit({ isBuffering: false, isPlaying: true });
    }
  };

  private loadTrackSource(audio: HTMLAudioElement, trackIndex: number): void {
    const track = BREW_MUSIC_TRACKS[trackIndex] ?? BREW_MUSIC_TRACKS[0];
    if (!track) return;
    if (this.loadedTrackIndex !== trackIndex) {
      // Media elements often request only a byte range. Workbox needs a full
      // 200 response before it can serve offline seeks from the audio cache.
      if (typeof navigator !== 'undefined' && navigator.serviceWorker?.controller && navigator.onLine) {
        void fetch(track.src).catch(() => { /* Playback remains independent of cache warming. */ });
      }
      audio.src = track.src;
      audio.currentTime = 0;
      this.loadedTrackIndex = trackIndex;
    }
  }

  private registerMediaSessionHandlers(): void {
    if (typeof navigator === 'undefined' || !('mediaSession' in navigator)) return;
    try {
      navigator.mediaSession.setActionHandler('play', () => this.play());
      navigator.mediaSession.setActionHandler('pause', () => this.pause());
      navigator.mediaSession.setActionHandler('nexttrack', () => this.nextTrack());
    } catch {
      // Ignore unsupported media session actions
    }
  }

  private updateMediaSession(): void {
    if (typeof navigator === 'undefined' || !('mediaSession' in navigator)) return;
    try {
      const track = BREW_MUSIC_TRACKS[this.state.trackIndex];
      if (track && typeof MediaMetadata !== 'undefined') {
        navigator.mediaSession.metadata = new MediaMetadata({
          title: track.title,
          artist: 'Drip & Ratio',
          album: 'Coffee Brewing Ritual',
        });
      }
      navigator.mediaSession.playbackState = this.state.isPlaying ? 'playing' : 'paused';
    } catch {
      // Ignore MediaSession errors
    }
  }

  play(): void {
    if (this.disposed) return;
    const audio = this.ensureAudio();
    if (!audio) return;

    this.wantPlaying = true;
    this.loadTrackSource(audio, this.state.trackIndex);

    if (audio.paused) {
      this.setAudioVolume(Math.min(0.05, this.getTargetGain()));
    }
    this.emit({ isBuffering: audio.readyState < 3 });
    this.updateMediaSession();

    const playPromise = audio.play();
    if (playPromise && typeof playPromise.then === 'function') {
      playPromise
        .then(() => {
          if (this.disposed || !this.wantPlaying) {
            audio.pause();
            return;
          }
          this.emit({ isPlaying: true, isBuffering: false });
          this.rampToTarget(320);
          this.updateMediaSession();
        })
        .catch(() => {
          if (!this.wantPlaying) return;
          this.wantPlaying = false;
          this.emit({ isPlaying: false, isBuffering: false });
          this.updateMediaSession();
        });
    } else {
      this.emit({ isPlaying: true, isBuffering: false });
      this.rampToTarget(320);
    }
  }

  pause(): void {
    this.wantPlaying = false;
    this.clearFadeTimer();
    if (this.audio && !this.audio.paused) {
      this.audio.pause();
    }
    this.emit({ isPlaying: false, isBuffering: false });
    this.updateMediaSession();
  }

  private switchTrack(nextIdx: number, shouldPlay: boolean): void {
    this.emit({ trackIndex: nextIdx });
    if (this.audio) {
      const wasPlaying = shouldPlay || this.wantPlaying;
      this.audio.pause();
      this.loadedTrackIndex = null;
      this.loadTrackSource(this.audio, nextIdx);
      if (wasPlaying) {
        this.play();
      } else {
        this.updateMediaSession();
      }
    }
  }

  nextTrack(): void {
    if (this.disposed) return;
    const nextIdx = nextTrackIndex(this.state.trackIndex);
    this.switchTrack(nextIdx, this.wantPlaying || this.state.isPlaying);
  }

  duck(durationMs = 1400): void {
    if (this.disposed || typeof window === 'undefined') return;
    if (this.duckTimer !== null) {
      window.clearTimeout(this.duckTimer);
      this.duckTimer = null;
    }
    if (!this.isDucked) {
      this.isDucked = true;
      if (this.wantPlaying && this.audio && !this.audio.paused) {
        this.rampToTarget(200);
      }
    }
    this.duckTimer = window.setTimeout(() => {
      this.duckTimer = null;
      this.releaseDuck();
    }, durationMs);
  }

  releaseDuck(): void {
    if (this.disposed) return;
    if (this.duckTimer !== null && typeof window !== 'undefined') {
      window.clearTimeout(this.duckTimer);
      this.duckTimer = null;
    }
    if (!this.isDucked) return;
    this.isDucked = false;
    if (this.wantPlaying && this.audio && !this.audio.paused) {
      this.rampToTarget(280);
    }
  }

  dispose(): void {
    this.disposed = true;
    this.wantPlaying = false;
    this.clearFadeTimer();
    if (this.duckTimer !== null && typeof window !== 'undefined') {
      window.clearTimeout(this.duckTimer);
      this.duckTimer = null;
    }
    if (this.audio) {
      this.audio.pause();
      this.audio.removeEventListener('waiting', this.onWaiting);
      this.audio.removeEventListener('playing', this.onPlaying);
      this.audio.removeEventListener('canplay', this.onPlayingIfWant);
      this.audio.removeEventListener('pause', this.onPause);
      this.audio.removeEventListener('ended', this.onEnded);
      this.audio.removeEventListener('error', this.onError);
      this.audio.removeAttribute('src');
      this.audio.load();
      this.audio = null;
    }
    this.listeners.clear();
  }
}
