import React, { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { AlertTriangle, Info, LogOut, Trash2, X } from "lucide-react";
import "./confirm-dialog.css";

const listeners = new Set();
const queue = [];
let active = null;

function notifyHost() {
  if (!active && queue.length > 0) {
    active = queue.shift();
  }
  for (const fn of listeners) fn(active);
}

export function askConfirm({
  title = "Are you sure?",
  message = "",
  confirmLabel = "Confirm",
  cancelLabel = "Cancel",
  tone = "default",
  icon = null,
} = {}) {
  if (typeof document === "undefined" || listeners.size === 0) {
    return Promise.resolve(
      typeof window !== "undefined" && typeof window.confirm === "function"
        ? window.confirm(message || title)
        : false,
    );
  }
  return new Promise((resolve) => {
    queue.push({
      kind: "confirm",
      title,
      message,
      confirmLabel,
      cancelLabel,
      tone,
      icon,
      resolve,
    });
    notifyHost();
  });
}

export function showAlert({
  title = "Notice",
  message = "",
  okLabel = "Got it",
  tone = "default",
} = {}) {
  if (typeof document === "undefined" || listeners.size === 0) {
    if (typeof window !== "undefined" && typeof window.alert === "function") {
      window.alert(message || title);
    }
    return Promise.resolve();
  }
  return new Promise((resolve) => {
    queue.push({
      kind: "alert",
      title,
      message,
      confirmLabel: okLabel,
      tone,
      resolve: () => resolve(),
    });
    notifyHost();
  });
}

function pickIcon(item) {
  if (item.icon === "logout") return LogOut;
  if (item.icon === "trash" || item.tone === "danger") return Trash2;
  if (item.tone === "warning") return AlertTriangle;
  return Info;
}

export function DialogHost() {
  const [current, setCurrent] = useState(active);
  const dialogRef = useRef(null);
  const confirmBtnRef = useRef(null);

  useEffect(() => {
    listeners.add(setCurrent);
    return () => listeners.delete(setCurrent);
  }, []);

  useEffect(() => {
    const el = dialogRef.current;
    if (!el) return;
    if (current) {
      if (!el.open) el.showModal();
      requestAnimationFrame(() => confirmBtnRef.current?.focus());
    } else if (el.open) {
      el.close();
    }
  }, [current]);

  function finish(result) {
    const item = active;
    active = null;
    notifyHost();
    item?.resolve(result);
  }

  const Icon = current ? pickIcon(current) : Info;

  return createPortal(
    <dialog
      ref={dialogRef}
      className="cf-dialog"
      aria-labelledby="cf-dialog-title"
      aria-describedby={current?.message ? "cf-dialog-desc" : undefined}
      onCancel={(e) => {
        e.preventDefault();
        finish(current?.kind === "alert" ? undefined : false);
      }}
      onClick={(e) => {
        if (e.target === dialogRef.current) {
          finish(current?.kind === "alert" ? undefined : false);
        }
      }}
    >
      {current && (
        <div className="cf-dialog-card">
          <div className="cf-dialog-head">
            <span
              className={`cf-dialog-icon tone-${current.tone || "default"}`}
              aria-hidden="true"
            >
              <Icon size={20} />
            </span>
            <button
              type="button"
              className="cf-dialog-close"
              aria-label="Close dialog"
              onClick={() =>
                finish(current.kind === "alert" ? undefined : false)
              }
            >
              <X size={18} />
            </button>
          </div>
          <div className="cf-dialog-body">
            <h2 id="cf-dialog-title">{current.title}</h2>
            {current.message && <p id="cf-dialog-desc">{current.message}</p>}
          </div>
          <div className="cf-dialog-actions">
            {current.kind === "confirm" && (
              <button
                type="button"
                className="btn secondary"
                onClick={() => finish(false)}
              >
                {current.cancelLabel || "Cancel"}
              </button>
            )}
            <button
              ref={confirmBtnRef}
              type="button"
              className={`btn ${current.tone === "danger" ? "cf-dialog-danger" : ""}`}
              onClick={() =>
                finish(current.kind === "alert" ? undefined : true)
              }
            >
              {current.confirmLabel || "Confirm"}
            </button>
          </div>
        </div>
      )}
    </dialog>,
    document.body,
  );
}
