import React, { useEffect, useRef, useState } from "react";
import { LoaderCircle, Play, RefreshCw } from "lucide-react";
import "./lesson-video.css";

async function connect() {
  if (!navigator.serviceWorker)
    throw Error("Use HTTPS or localhost to play this video.");
  await navigator.serviceWorker.register("/lesson-stream.js");
  await navigator.serviceWorker.ready;
  if (!navigator.serviceWorker.controller)
    await new Promise((resolve) =>
      navigator.serviceWorker.addEventListener("controllerchange", resolve, {
        once: true,
      }),
    );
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
  )
    throw Error("Video unavailable");
  return { key, nonce: bytes.slice(16, 24), url: file.g, size: file.s };
}

export default function LessonVideo({ src, title, onStarted }) {
  const ref = useRef(null);
  const [phase, setPhase] = useState("loading");
  const [revision, retry] = useState(0);
  const [slow, setSlow] = useState(false);
  useEffect(() => {
    setSlow(false);
    if (phase !== "loading") return;
    const timer = setTimeout(() => setSlow(true), 12000);
    return () => clearTimeout(timer);
  }, [phase, revision, src]);
  const [portrait, setPortrait] = useState(false);
  useEffect(() => {
    const video = ref.current;
    const abort = new AbortController();
    setPhase("loading");
    setPortrait(false);
    let session, path;
    function supply(event) {
      if (
        event.data?.type === "lesson-stream" &&
        event.data.path === path &&
        event.source === navigator.serviceWorker.controller
      )
        event.ports[0].postMessage(session);
    }
    const timer = setTimeout(() => {
      abort.abort();
      setPhase("error");
    }, 20000);
    Promise.all([connect(), resolveVideo(src, abort.signal)])
      .then(([, data]) => {
        if (abort.signal.aborted) return;
        session = data;
        path = "/lesson-stream/" + crypto.randomUUID() + ".mp4";
        navigator.serviceWorker.addEventListener("message", supply);
        video.src = path;
        video.play().catch((error) => {
          if (!abort.signal.aborted && error.name === "NotAllowedError")
            setPhase("paused");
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
  return (
    <div className={"lesson-video" + (portrait ? " portrait" : "")}>
      <video
        ref={ref}
        controls
        playsInline
        preload="auto"
        aria-label={title}
        controlsList="nofullscreen nodownload noremoteplayback"
        disablePictureInPicture
        disableRemotePlayback
        onContextMenu={(e) => e.preventDefault()}
        onLoadedMetadata={(e) =>
          setPortrait(e.target.videoHeight > e.target.videoWidth)
        }
        onPlaying={() => {
          setPhase("playing");
          onStarted?.();
        }}
        onWaiting={() => setPhase("loading")}
        onCanPlay={(e) => setPhase(e.target.paused ? "paused" : "playing")}
        onError={() => setPhase("error")}
      />
      {phase === "loading" && !slow && (
        <span className="video-status" role="status">
          <LoaderCircle size={19} />
          Loading video…
        </span>
      )}
      {phase === "paused" && (
        <button
          type="button"
          className="video-status"
          onClick={() => ref.current.play().catch(() => setPhase("error"))}
        >
          <Play size={18} fill="currentColor" />
          Play
        </button>
      )}
      {(phase === "error" || (phase === "loading" && slow)) && (
        <button
          type="button"
          className="video-status"
          onClick={() => retry((n) => n + 1)}
        >
          <RefreshCw size={17} />
          Retry video
        </button>
      )}
    </div>
  );
}
