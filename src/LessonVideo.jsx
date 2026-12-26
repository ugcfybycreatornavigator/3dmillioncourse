import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  LoaderCircle,
  Maximize2,
  Minimize2,
  Pause,
  Play,
  RefreshCw,
  RotateCcw,
  RotateCw,
  Volume1,
  Volume2,
  VolumeX,
} from "lucide-react";
import "./lesson-video.css";

const SPEEDS = [0.75, 1, 1.25, 1.5, 1.75, 2];
const SPEED_KEY = "cf-player-speed";
const VOLUME_KEY = "cf-player-volume";
const CACHE_TTL_MS = 10 * 60 * 1000;

let swPromise = null;
const resolvedCache = new Map();

function connect() {
  if (typeof navigator === "undefined" || !navigator.serviceWorker) {
    return Promise.reject(
      Error("Use HTTPS or localhost to play this video."),
    );
  }
  if (navigator.serviceWorker.controller) return Promise.resolve();
  if (!swPromise) {
    swPromise = (async () => {
      await navigator.serviceWorker.register("/lesson-stream.js");
      await navigator.serviceWorker.ready;
      if (!navigator.serviceWorker.controller) {
        await new Promise((resolve) =>
          navigator.serviceWorker.addEventListener("controllerchange", resolve, {
            once: true,
          }),
        );
      }
    })().catch((err) => {
      swPromise = null;
      throw err;
    });
  }
  return swPromise;
}

// Warm up Service Worker immediately when the player module loads.
if (typeof window !== "undefined") {
  connect().catch(() => {});
}

async function resolveVideo(src, signal) {
  const link = new URL(src);
  const handle = link.pathname.split("/").pop();
  const raw = link.hash
    .slice(1)
    .split("!")[0]
    .replace(/-/g, "+")
    .replace(/_/g, "/");
  const bytes = Uint8Array.from(atob(raw), (c) => c.charCodeAt(0));
  // The shared file key contains a wrapped content key and an eight-byte nonce.
  const aes = bytes.slice(0, 16).map((value, i) => value ^ bytes[i + 16]);
  const key = await crypto.subtle.importKey("raw", aes, "AES-CTR", false, [
    "decrypt",
  ]);
  const response = await fetch("https://g.api.mega.co.nz/cs?id=" + Date.now(), {
    method: "POST",
    body: JSON.stringify([{ a: "g", g: 1, ssl: 2, p: handle }]),
    signal,
    referrerPolicy: "no-referrer",
  });
  const [file] = await response.json();
  if (
    !Number.isSafeInteger(file?.s) ||
    file.s <= 0 ||
    !/^https:\/\/[\w.-]+\.userstorage\.mega\.co\.nz\//.test(file.g)
  ) {
    throw Error("Video unavailable");
  }
  return { key, nonce: bytes.slice(16, 24), url: file.g, size: file.s };
}

function getResolvedSession(src, signal, force = false) {
  const cached = resolvedCache.get(src);
  if (!force && cached && Date.now() - cached.at < CACHE_TTL_MS) {
    return cached.promise;
  }
  const promise = resolveVideo(src, signal).catch((err) => {
    if (resolvedCache.get(src)?.promise === promise) {
      resolvedCache.delete(src);
    }
    throw err;
  });
  resolvedCache.set(src, { promise, at: Date.now() });
  return promise;
}

export function clearLessonVideoCache() {
  resolvedCache.clear();
  try {
    navigator.serviceWorker?.controller?.postMessage({ type: "lesson-clear" });
  } catch {
    // Ignore when SW is unavailable
  }
}

export function preloadLessonVideo(src) {
  if (!src) return;
  try {
    Promise.all([connect(), getResolvedSession(src)])
      .then(async ([, session]) => {
        const reg = await navigator.serviceWorker?.ready;
        const target = navigator.serviceWorker?.controller || reg?.active;
        if (target) {
          target.postMessage({
            type: "lesson-warm",
            session: { url: session.url, size: session.size },
          });
        }
      })
      .catch(() => {});
  } catch {
    // Ignore invalid URLs during prefetch
  }
}

function formatClock(seconds) {
  if (!Number.isFinite(seconds) || seconds < 0) return "0:00";
  const whole = Math.floor(seconds);
  const hrs = Math.floor(whole / 3600);
  const mins = Math.floor((whole % 3600) / 60);
  const secs = whole % 60;
  const mm = hrs > 0 ? String(mins).padStart(2, "0") : String(mins);
  const ss = String(secs).padStart(2, "0");
  return hrs > 0 ? `${hrs}:${mm}:${ss}` : `${mm}:${ss}`;
}

function readSavedNumber(key, fallback, min, max) {
  try {
    const val = Number(localStorage.getItem(key));
    return Number.isFinite(val) && val >= min && val <= max ? val : fallback;
  } catch {
    return fallback;
  }
}

export default function LessonVideo({
  src,
  title,
  onStarted,
  onToggleFullscreen,
  isFullscreen = false,
  tampered = false,
}) {
  const stageRef = useRef(null);
  const videoRef = useRef(null);
  const barRef = useRef(null);
  const hideTimerRef = useRef(null);
  const seekFeedbackTimerRef = useRef(null);

  const [phase, setPhase] = useState("loading");
  const [hasStarted, setHasStarted] = useState(false);
  const [revision, retry] = useState(0);
  const [slow, setSlow] = useState(false);
  const [portrait, setPortrait] = useState(false);

  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [bufferedEnd, setBufferedEnd] = useState(0);
  const [speed, setSpeed] = useState(() =>
    readSavedNumber(SPEED_KEY, 1, 0.5, 2.5),
  );
  const [volume, setVolume] = useState(() =>
    readSavedNumber(VOLUME_KEY, 1, 0, 1),
  );
  const [muted, setMuted] = useState(false);

  const [controlsVisible, setControlsVisible] = useState(true);
  const [speedOpen, setSpeedOpen] = useState(false);
  const [scrubTime, setScrubTime] = useState(null);
  const [hoverX, setHoverX] = useState(null);
  const [dragging, setDragging] = useState(false);
  const [seekFeedback, setSeekFeedback] = useState("");
  const [localFs, setLocalFs] = useState(false);

  const activeFs = onToggleFullscreen ? isFullscreen : localFs;

  useEffect(() => {
    if (onToggleFullscreen) return;
    const sync = () =>
      setLocalFs(document.fullscreenElement === stageRef.current);
    document.addEventListener("fullscreenchange", sync);
    return () => document.removeEventListener("fullscreenchange", sync);
  }, [onToggleFullscreen]);

  const scheduleHide = useCallback(() => {
    clearTimeout(hideTimerRef.current);
    setControlsVisible(true);
    if (phase === "playing" && !speedOpen && !dragging) {
      hideTimerRef.current = setTimeout(() => {
        setControlsVisible(false);
      }, 2600);
    }
  }, [phase, speedOpen, dragging]);

  useEffect(() => {
    scheduleHide();
    return () => clearTimeout(hideTimerRef.current);
  }, [scheduleHide]);

  useEffect(() => {
    setSlow(false);
    if (phase !== "loading") return;
    const timer = setTimeout(() => setSlow(true), 12000);
    return () => clearTimeout(timer);
  }, [phase, revision, src]);

  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;
    if (tampered) {
      video.pause();
    }
  }, [tampered]);

  useEffect(() => {
    const onVisibility = () => {
      if (document.hidden) videoRef.current?.pause();
    };
    document.addEventListener("visibilitychange", onVisibility);
    return () => document.removeEventListener("visibilitychange", onVisibility);
  }, []);

  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;
    video.playbackRate = speed;
  }, [speed]);

  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;
    video.volume = volume;
    video.muted = muted;
  }, [volume, muted]);

  useEffect(() => {
    const video = videoRef.current;
    const abort = new AbortController();
    setPhase("loading");
    setHasStarted(false);
    setPortrait(false);
    setCurrentTime(0);
    setDuration(0);
    setBufferedEnd(0);

    let session, path;
    function supply(event) {
      if (
        event.data?.type === "lesson-stream" &&
        event.data.path === path &&
        event.source === navigator.serviceWorker.controller
      ) {
        event.ports[0].postMessage(session);
      }
    }

    const timer = setTimeout(() => {
      abort.abort();
      setPhase("error");
    }, 20000);

    const forceFresh = revision > 0;
    Promise.all([
      connect(),
      getResolvedSession(src, abort.signal, forceFresh),
    ])
      .then(([, data]) => {
        if (abort.signal.aborted) return;
        session = data;
        path = "/lesson-stream/" + crypto.randomUUID() + ".mp4";
        navigator.serviceWorker.addEventListener("message", supply);
        navigator.serviceWorker.controller?.postMessage({
          type: "lesson-register",
          path,
          session: data,
        });
        video.src = path;
        video.playbackRate = speed;
        video.volume = volume;
        video.muted = muted;
        video.play().catch((error) => {
          if (!abort.signal.aborted && error.name === "NotAllowedError") {
            setPhase("paused");
          }
        });
      })
      .catch(() => {
        if (!abort.signal.aborted) setPhase("error");
      })
      .finally(() => clearTimeout(timer));

    return () => {
      clearTimeout(timer);
      abort.abort();
      navigator.serviceWorker?.removeEventListener("message", supply);
      video.removeAttribute("src");
      video.load();
    };
  }, [src, revision]);

  function togglePlay() {
    const video = videoRef.current;
    if (!video || phase === "error") return;
    scheduleHide();
    if (video.paused || video.ended) {
      video.play().catch(() => setPhase("error"));
    } else {
      video.pause();
    }
  }

  function flashSeek(label) {
    setSeekFeedback(label);
    clearTimeout(seekFeedbackTimerRef.current);
    seekFeedbackTimerRef.current = setTimeout(() => setSeekFeedback(""), 650);
  }

  function seekBy(delta) {
    const video = videoRef.current;
    if (!video || !Number.isFinite(video.duration)) return;
    const next = Math.min(
      Math.max(0, video.currentTime + delta),
      video.duration,
    );
    video.currentTime = next;
    setCurrentTime(next);
    flashSeek(delta < 0 ? `${delta}s` : `+${delta}s`);
    scheduleHide();
  }

  function changeSpeed(next) {
    setSpeed(next);
    setSpeedOpen(false);
    try {
      localStorage.setItem(SPEED_KEY, String(next));
    } catch {
      // Ignore storage restrictions
    }
  }

  function changeVolume(val) {
    const clamped = Math.min(1, Math.max(0, val));
    setVolume(clamped);
    setMuted(clamped === 0);
    try {
      localStorage.setItem(VOLUME_KEY, String(clamped));
    } catch {
      // Ignore storage restrictions
    }
  }

  function toggleMute() {
    if (muted || volume === 0) {
      const next = volume === 0 ? 0.8 : volume;
      setVolume(next);
      setMuted(false);
    } else {
      setMuted(true);
    }
    scheduleHide();
  }

  async function toggleFullscreen() {
    if (onToggleFullscreen) {
      onToggleFullscreen();
      return;
    }
    try {
      if (document.fullscreenElement === stageRef.current) {
        await document.exitFullscreen();
      } else {
        await stageRef.current?.requestFullscreen();
      }
    } catch {
      // Ignore fullscreen denial
    }
  }

  function timeFromPointer(clientX) {
    const rect = barRef.current?.getBoundingClientRect();
    if (!rect || !rect.width || !duration) return { time: 0, pct: 0 };
    const pct = Math.min(1, Math.max(0, (clientX - rect.left) / rect.width));
    return { time: pct * duration, pct: pct * 100 };
  }

  function onScrubStart(e) {
    if (!duration) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    setDragging(true);
    const { time, pct } = timeFromPointer(e.clientX);
    setScrubTime(time);
    setHoverX(pct);
    if (videoRef.current) videoRef.current.currentTime = time;
    setCurrentTime(time);
  }

  function onScrubMove(e) {
    if (!duration) return;
    const { time, pct } = timeFromPointer(e.clientX);
    setHoverX(pct);
    if (dragging) {
      setScrubTime(time);
      if (videoRef.current) videoRef.current.currentTime = time;
      setCurrentTime(time);
    } else {
      setScrubTime(time);
    }
  }

  function onScrubEnd(e) {
    if (dragging) {
      setDragging(false);
      try {
        e.currentTarget.releasePointerCapture(e.pointerId);
      } catch {
        // Ignore
      }
    }
    setScrubTime(null);
    setHoverX(null);
  }

  function handleKeyDown(e) {
    if (e.target.tagName === "INPUT") return;
    switch (e.key.toLowerCase()) {
      case " ":
      case "k":
        e.preventDefault();
        togglePlay();
        break;
      case "arrowleft":
      case "j":
        e.preventDefault();
        seekBy(-10);
        break;
      case "arrowright":
      case "l":
        e.preventDefault();
        seekBy(10);
        break;
      case "m":
        e.preventDefault();
        toggleMute();
        break;
      case "f":
        e.preventDefault();
        toggleFullscreen();
        break;
      case "arrowup":
        e.preventDefault();
        changeVolume(volume + 0.1);
        break;
      case "arrowdown":
        e.preventDefault();
        changeVolume(volume - 0.1);
        break;
      default:
        break;
    }
  }

  const playedPct =
    duration > 0 ? Math.min(100, (currentTime / duration) * 100) : 0;
  const bufferedPct =
    duration > 0 ? Math.min(100, (bufferedEnd / duration) * 100) : 0;
  const isPlaying = phase === "playing";
  const showUi = controlsVisible || !isPlaying || speedOpen || dragging;

  const VolumeIcon =
    muted || volume === 0 ? VolumeX : volume < 0.5 ? Volume1 : Volume2;

  return (
    <div
      ref={stageRef}
      tabIndex={0}
      role="region"
      aria-label={title ? `Video player: ${title}` : "Video player"}
      className={
        "lesson-video" +
        (portrait ? " portrait" : "") +
        (showUi ? " ui-visible" : "")
      }
      onMouseMove={scheduleHide}
      onPointerDown={scheduleHide}
      onMouseLeave={() => {
        if (isPlaying && !speedOpen && !dragging) setControlsVisible(false);
      }}
      onKeyDown={(e) => {
        if ((e.ctrlKey || e.metaKey) && ["s", "p", "u"].includes(e.key.toLowerCase())) {
          e.preventDefault();
          return;
        }
        handleKeyDown(e);
      }}
      onDragStart={(e) => e.preventDefault()}
      onContextMenu={(e) => e.preventDefault()}
    >
      {tampered && (
        <div className="video-tamper-shield" role="alert">
          Protected playback interrupted. Please refresh the page to continue.
        </div>
      )}
      <video
        ref={videoRef}
        playsInline
        preload="auto"
        aria-label={title}
        controlsList="nofullscreen nodownload noremoteplayback"
        disablePictureInPicture
        disableRemotePlayback
        onContextMenu={(e) => e.preventDefault()}
        onClick={(e) => {
          e.stopPropagation();
          setSpeedOpen(false);
          togglePlay();
        }}
        onDoubleClick={(e) => {
          const rect = e.currentTarget.getBoundingClientRect();
          const isLeft = e.clientX - rect.left < rect.width / 2;
          seekBy(isLeft ? -10 : 10);
        }}
        onLoadedMetadata={(e) => {
          const v = e.currentTarget;
          setPortrait(v.videoHeight > v.videoWidth);
          if (Number.isFinite(v.duration)) setDuration(v.duration);
        }}
        onDurationChange={(e) => {
          if (Number.isFinite(e.currentTarget.duration)) {
            setDuration(e.currentTarget.duration);
          }
        }}
        onTimeUpdate={(e) => {
          if (!dragging) setCurrentTime(e.currentTarget.currentTime);
        }}
        onProgress={(e) => {
          const v = e.currentTarget;
          if (v.buffered.length > 0) {
            setBufferedEnd(v.buffered.end(v.buffered.length - 1));
          }
        }}
        onPlaying={() => {
          setPhase("playing");
          setHasStarted(true);
          onStarted?.();
        }}
        onPause={() => {
          if (phase !== "error") setPhase("paused");
        }}
        onEnded={() => setPhase("paused")}
        onWaiting={() => setPhase("loading")}
        onCanPlay={(e) => setPhase(e.currentTarget.paused ? "paused" : "playing")}
        onError={() => setPhase("error")}
      />

      {phase === "loading" && !slow && !hasStarted && (
        <div className="video-loader" role="status" aria-live="polite">
          <div className="video-ring" aria-hidden="true">
            <span />
            <span />
          </div>
          <span>Starting video…</span>
        </div>
      )}

      {phase === "loading" && !slow && hasStarted && (
        <div className="video-buffering" role="status" aria-label="Buffering">
          <div className="video-ring" aria-hidden="true">
            <span />
            <span />
          </div>
        </div>
      )}

      {phase === "paused" && (
        <button
          type="button"
          className="video-center-play"
          aria-label="Play video"
          onClick={(e) => {
            e.stopPropagation();
            togglePlay();
          }}
        >
          <Play size={26} fill="currentColor" />
        </button>
      )}

      {(phase === "error" || (phase === "loading" && slow)) && (
        <button
          type="button"
          className="video-status video-retry"
          onClick={() => retry((n) => n + 1)}
        >
          <RefreshCw size={17} />
          <span>Retry video</span>
        </button>
      )}

      {seekFeedback && (
        <div className="video-seek-toast" aria-hidden="true">
          {seekFeedback}
        </div>
      )}

      <div
        className="video-controls"
        onClick={(e) => e.stopPropagation()}
        onMouseDown={(e) => e.stopPropagation()}
      >
        <div
          ref={barRef}
          className={"video-progress" + (dragging ? " is-dragging" : "")}
          role="slider"
          tabIndex={0}
          aria-label="Seek timeline"
          aria-valuemin={0}
          aria-valuemax={Math.round(duration)}
          aria-valuenow={Math.round(currentTime)}
          aria-valuetext={`${formatClock(currentTime)} of ${formatClock(duration)}`}
          onPointerDown={onScrubStart}
          onPointerMove={onScrubMove}
          onPointerUp={onScrubEnd}
          onPointerCancel={onScrubEnd}
          onPointerLeave={() => {
            if (!dragging) {
              setScrubTime(null);
              setHoverX(null);
            }
          }}
        >
          {hoverX !== null && scrubTime !== null && (
            <span
              className="video-scrub-tip"
              style={{ left: `${hoverX}%` }}
              aria-hidden="true"
            >
              {formatClock(scrubTime)}
            </span>
          )}
          <div className="video-track">
            <div
              className="video-buffered"
              style={{ width: `${bufferedPct}%` }}
            />
            <div className="video-played" style={{ width: `${playedPct}%` }} />
          </div>
          <span
            className="video-thumb"
            style={{ left: `${playedPct}%` }}
            aria-hidden="true"
          />
        </div>

        <div className="video-bar">
          <div className="video-bar-left">
            <button
              type="button"
              className="video-btn"
              aria-label={isPlaying ? "Pause" : "Play"}
              title={isPlaying ? "Pause (K)" : "Play (K)"}
              onClick={togglePlay}
            >
              {isPlaying ? (
                <Pause size={18} fill="currentColor" />
              ) : (
                <Play size={18} fill="currentColor" />
              )}
            </button>

            <button
              type="button"
              className="video-btn video-skip"
              aria-label="Rewind 10 seconds"
              title="Rewind 10s (J)"
              onClick={() => seekBy(-10)}
            >
              <RotateCcw size={17} />
              <span>10</span>
            </button>

            <button
              type="button"
              className="video-btn video-skip"
              aria-label="Forward 10 seconds"
              title="Forward 10s (L)"
              onClick={() => seekBy(10)}
            >
              <RotateCw size={17} />
              <span>10</span>
            </button>

            <div className="video-volume">
              <button
                type="button"
                className="video-btn"
                aria-label={muted || volume === 0 ? "Unmute" : "Mute"}
                title="Mute (M)"
                onClick={toggleMute}
              >
                <VolumeIcon size={18} />
              </button>
              <input
                type="range"
                min={0}
                max={1}
                step={0.05}
                value={muted ? 0 : volume}
                aria-label="Volume"
                onChange={(e) => changeVolume(Number(e.target.value))}
              />
            </div>

            <span className="video-time" aria-live="off">
              {formatClock(currentTime)}
              <span className="video-time-sep"> / </span>
              <span className="video-time-dur">{formatClock(duration)}</span>
            </span>
          </div>

          <div className="video-bar-right">
            <div className="video-speed-wrap">
              <button
                type="button"
                className="video-btn video-speed-btn"
                aria-label="Playback speed"
                aria-expanded={speedOpen}
                aria-haspopup="menu"
                onClick={() => setSpeedOpen((v) => !v)}
              >
                {speed}×
              </button>
              {speedOpen && (
                <div className="video-speed-menu" role="menu">
                  {SPEEDS.map((s) => (
                    <button
                      key={s}
                      type="button"
                      role="menuitemradio"
                      aria-checked={speed === s}
                      className={speed === s ? "active" : undefined}
                      onClick={() => changeSpeed(s)}
                    >
                      <span>{s === 1 ? "Normal" : `${s}×`}</span>
                    </button>
                  ))}
                </div>
              )}
            </div>

            <button
              type="button"
              className="video-btn"
              aria-label={activeFs ? "Exit fullscreen" : "Fullscreen"}
              title={activeFs ? "Exit fullscreen (F)" : "Fullscreen (F)"}
              onClick={toggleFullscreen}
            >
              {activeFs ? <Minimize2 size={17} /> : <Maximize2 size={17} />}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
