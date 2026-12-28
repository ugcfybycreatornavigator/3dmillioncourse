import { useEffect, useRef, useState } from 'react';
import {
  Maximize,
  Minimize,
  Pause,
  PictureInPicture2,
  Play,
  RotateCcw,
  RotateCw,
  Volume2,
  VolumeX,
} from 'lucide-react';

function clock(seconds: number) {
  return Math.floor(seconds / 60) + ':' + String(Math.floor(seconds % 60)).padStart(2, '0');
}

export function HeroVideo({ src }: { src: string }) {
  const ref = useRef<HTMLVideoElement>(null);
  const frame = useRef<HTMLDivElement>(null);
  const [paused, setPaused] = useState(true);
  const [time, setTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [volume, setVolume] = useState(0);
  const [rate, setRate] = useState(1);
  const [full, setFull] = useState(false);
  const [failed, setFailed] = useState(false);
  const [native, setNative] = useState(false);
  const [idle, setIdle] = useState(false);
  const timer = useRef<number>();

  function wake() {
    setIdle(false);
    clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setIdle(true), 3000);
  }

  useEffect(() => {
    const sync = () => setFull(document.fullscreenElement === frame.current);
    document.addEventListener('fullscreenchange', sync);
    return () => {
      clearTimeout(timer.current);
      document.removeEventListener('fullscreenchange', sync);
    };
  }, []);

  function toggle() {
    const v = ref.current!;
    if (!v.paused) return v.pause();
    if (v.error) v.load();
    v.play().catch((error) => {
      if (error.name !== 'AbortError') setFailed(true);
    });
  }

  function skip(delta: number) {
    const v = ref.current!;
    v.currentTime = Math.max(0, Math.min(duration, v.currentTime + delta));
  }

  function sound() {
    const v = ref.current!;
    v.muted = volume > 0;
    if (!v.volume) v.volume = 1;
  }

  async function fullscreen() {
    const v = ref.current as HTMLVideoElement & { webkitEnterFullscreen?: () => void };
    try {
      if (full) await document.exitFullscreen();
      else if (document.fullscreenEnabled) await frame.current!.requestFullscreen();
      else if (v.webkitEnterFullscreen) v.webkitEnterFullscreen();
      else setNative(true);
    } catch {
      setNative(true);
    }
  }

  const playLabel = failed ? 'Retry video' : paused ? 'Play' : 'Pause';
  const hidden = idle && !paused && !failed;
  return (
    <div
      ref={frame}
      className="intro-player"
      onPointerMove={wake}
      onPointerDown={wake}
      onFocus={wake}
      onKeyDown={(event) => {
        wake();
        if (event.target instanceof HTMLSelectElement || event.target instanceof HTMLInputElement)
          return;
        switch (event.key.toLowerCase()) {
          case 'arrowleft':
            skip(-10);
            break;
          case 'arrowright':
            skip(10);
            break;
          case 'k':
            toggle();
            break;
          case 'm':
            sound();
            break;
          case 'f':
            void fullscreen();
            break;
          default:
            return;
        }
        event.preventDefault();
      }}
    >
      <video
        ref={ref}
        src={src}
        autoPlay
        muted
        loop
        playsInline
        preload="auto"
        controls={native}
        aria-label="3D Printing Millionaire course introduction"
        onClick={native ? undefined : toggle}
        onPlaying={() => {
          setPaused(false);
          setFailed(false);
          wake();
        }}
        onPause={() => setPaused(true)}
        onError={() => setFailed(true)}
        onDurationChange={({ currentTarget: v }) =>
          setDuration(Number.isFinite(v.duration) ? v.duration : 0)
        }
        onTimeUpdate={({ currentTarget: v }) => setTime(v.currentTime)}
        onRateChange={({ currentTarget: v }) => setRate(v.playbackRate)}
        onVolumeChange={({ currentTarget: v }) => setVolume(v.muted ? 0 : v.volume)}
      />
      {!native && (
        <div className="intro-controls" data-hidden={hidden}>
          {failed && (
            <button type="button" onClick={toggle}>
              Video unavailable · Retry
            </button>
          )}
          <input
            type="range"
            aria-label="Seek"
            min={0}
            max={duration}
            step="0.1"
            value={time}
            aria-valuetext={clock(time)}
            disabled={!duration}
            onChange={(e) => {
              ref.current!.currentTime = e.target.valueAsNumber;
            }}
          />
          <div className="intro-row">
            <button type="button" aria-label={playLabel} onClick={toggle}>
              {paused ? <Play /> : <Pause />}
            </button>
            <button type="button" aria-label="Back 10 seconds" onClick={() => skip(-10)}>
              <RotateCcw />
              <span>10</span>
            </button>
            <button type="button" aria-label="Forward 10 seconds" onClick={() => skip(10)}>
              <RotateCw />
              <span>10</span>
            </button>
            <button type="button" aria-label={volume ? 'Mute' : 'Unmute'} onClick={sound}>
              {volume ? <Volume2 /> : <VolumeX />}
            </button>
            <input
              type="range"
              aria-label="Volume"
              min={0}
              max={1}
              step=".01"
              value={volume}
              onChange={(e) => {
                const v = ref.current!;
                v.volume = e.target.valueAsNumber;
                v.muted = !v.volume;
              }}
            />
            <output aria-live="off">
              {clock(time)} / {clock(duration)}
            </output>
            <select
              aria-label="Playback speed"
              value={rate}
              onChange={(e) => {
                ref.current!.playbackRate = Number(e.target.value);
              }}
            >
              {[0.5, 0.75, 1, 1.25, 1.5, 1.75, 2].map((speed) => (
                <option key={speed} value={speed}>
                  {speed}×
                </option>
              ))}
            </select>
            {document.pictureInPictureEnabled && (
              <button
                type="button"
                aria-label="Picture in picture"
                onClick={async () => {
                  try {
                    if (document.pictureInPictureElement) await document.exitPictureInPicture();
                    else await ref.current!.requestPictureInPicture();
                  } catch {
                    setNative(true);
                  }
                }}
              >
                <PictureInPicture2 />
              </button>
            )}
            <button
              type="button"
              aria-label={full ? 'Exit fullscreen' : 'Fullscreen'}
              onClick={fullscreen}
            >
              {full ? <Minimize /> : <Maximize />}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
