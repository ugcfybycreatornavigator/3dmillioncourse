'use client';

import React, { useEffect } from 'react';
import { X } from 'lucide-react';
import { useEditorStore } from '@/bento/stores/editor-store';
import { useViewportStore } from '@/bento/stores/viewport-store';

export function SettingsModal() {
  const open = useEditorStore((s) => s.settingsOpen);
  const setOpen = useEditorStore((s) => s.setSettingsOpen);

  const showGrid = useViewportStore((s) => s.showGrid);
  const showWireframe = useViewportStore((s) => s.showWireframe);
  const showBoundsOverlay = useViewportStore((s) => s.showBoundsOverlay);
  const setShowGrid = useViewportStore((s) => s.setShowGrid);
  const setShowWireframe = useViewportStore((s) => s.setShowWireframe);
  const setShowBoundsOverlay = useViewportStore((s) => s.setShowBoundsOverlay);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, setOpen]);

  if (!open) return null;

  return (
    <div
      className="cad-modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="settings-modal-title"
      onClick={() => setOpen(false)}
    >
      <div className="cad-modal" onClick={(e) => e.stopPropagation()}>
        <div className="cad-modal-head">
          <h2 id="settings-modal-title">Viewport Settings</h2>
          <button
            type="button"
            onClick={() => setOpen(false)}
            aria-label="Close settings"
            className="cad-modal-close"
          >
            <X aria-hidden="true" />
          </button>
        </div>

        <div className="cad-modal-body">
          <label className="cad-toggle-row">
            <span>
              <strong>Build Plate Grid</strong>
              <small>Display 10mm / 50mm millimeter reference grid</small>
            </span>
            <input
              type="checkbox"
              checked={showGrid}
              onChange={(e) => setShowGrid(e.target.checked)}
            />
          </label>

          <label className="cad-toggle-row">
            <span>
              <strong>Wireframe Overlay</strong>
              <small>Inspect generated manifold triangle topology</small>
            </span>
            <input
              type="checkbox"
              checked={showWireframe}
              onChange={(e) => setShowWireframe(e.target.checked)}
            />
          </label>

          <label className="cad-toggle-row">
            <span>
              <strong>Dimensions &amp; Volume HUD</strong>
              <small>Show bounding box and volume readout in viewport</small>
            </span>
            <input
              type="checkbox"
              checked={showBoundsOverlay}
              onChange={(e) => setShowBoundsOverlay(e.target.checked)}
            />
          </label>
        </div>
      </div>
    </div>
  );
}
