"use client";

import React, { useEffect, useState } from "react";
import { CheckCircle2, Download, Loader2, TriangleAlert, X } from "lucide-react";
import { useEditorStore } from "@/bento/stores/editor-store";
import { useGeometryStore } from "@/bento/stores/geometry-store";
import { useTrayStore } from "@/bento/stores/tray-store";
import { generateBinarySTL } from "@/bento/geometry/exporters/stl-exporter";
import { generateThreeMF } from "@/bento/geometry/exporters/threemf-exporter";
import { validateMeshData } from "@/bento/geometry/validation/mesh-validator";

function sanitizeFilename(raw: string): string {
  const cleaned = raw
    .trim()
    .replace(/[^a-zA-Z0-9_-]+/g, "-")
    .replace(/^-+|-+$/g, "");
  return cleaned || "bento3d-tray";
}

function triggerDownload(bytes: Uint8Array, filename: string, mimeType: string) {
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  const blob = new Blob([copy.buffer], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function ExportModal() {
  const open = useEditorStore((s) => s.exportOpen);
  const setOpen = useEditorStore((s) => s.setExportOpen);

  const dimensions = useTrayStore((s) => s.config.dimensions);
  const product = useTrayStore((s) => s.config.product ?? "Partition");
  const revision = useTrayStore((s) => s.revision);
  const meshData = useGeometryStore((s) => s.meshData);
  const meshRevision = useGeometryStore((s) => s.meshRevision);
  const isGenerating = useGeometryStore((s) => s.isGenerating);

  const [filename, setFilename] = useState(
    `bento3d-${sanitizeFilename(product).toLowerCase()}-${dimensions.width}x${dimensions.depth}x${dimensions.height}`
  );
  const [exportingFormat, setExportingFormat] = useState<"stl" | "3mf" | null>(null);
  const [exportError, setExportError] = useState<string | null>(null);

  useEffect(() => {
    if (open) {
      setFilename(
        `bento3d-${sanitizeFilename(product).toLowerCase()}-${dimensions.width}x${dimensions.depth}x${dimensions.height}`
      );
      setExportError(null);
    }
  }, [open, product, dimensions.width, dimensions.depth, dimensions.height]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, setOpen]);

  if (!open) return null;

  const isSynced = Boolean(meshData) && !isGenerating && meshRevision === revision;
  const validation = validateMeshData(meshData);

  const handleExportSTL = () => {
    if (!meshData || !isSynced) return;
    setExportError(null);
    setExportingFormat("stl");
    try {
      const bytes = generateBinarySTL(meshData);
      triggerDownload(
        bytes,
        `${sanitizeFilename(filename)}.stl`,
        "application/sla"
      );
    } catch (err) {
      setExportError(err instanceof Error ? err.message : "STL export failed.");
    } finally {
      setExportingFormat(null);
    }
  };

  const handleExport3MF = async () => {
    if (!meshData || !isSynced) return;
    setExportError(null);
    setExportingFormat("3mf");
    try {
      const bytes = await generateThreeMF(meshData, sanitizeFilename(filename));
      triggerDownload(
        bytes,
        `${sanitizeFilename(filename)}.3mf`,
        "model/3mf"
      );
    } catch (err) {
      setExportError(err instanceof Error ? err.message : "3MF export failed.");
    } finally {
      setExportingFormat(null);
    }
  };

  return (
    <div
      className="cad-modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="export-modal-title"
      onClick={() => setOpen(false)}
    >
      <div className="cad-modal" onClick={(e) => e.stopPropagation()}>
        <div className="cad-modal-head">
          <h2 id="export-modal-title">Export 3D Model</h2>
          <button type="button" onClick={() => setOpen(false)} aria-label="Close export modal" className="cad-modal-close">
            <X aria-hidden="true" />
          </button>
        </div>

        <div className="cad-modal-body">
          {/* Validation Summary */}
          <div className="cad-modal-summary">
            <div className="cad-modal-row">
              <span>Mesh Status</span>
              {!isSynced ? (
                <span className="cad-badge syncing">
                  <Loader2 className="cad-spin" aria-hidden="true" />
                  Syncing geometry…
                </span>
              ) : validation.valid ? (
                <span className="cad-badge valid">
                  <CheckCircle2 aria-hidden="true" />
                  Watertight Manifold
                </span>
              ) : (
                <span className="cad-badge error">
                  <TriangleAlert aria-hidden="true" />
                  Invalid Geometry
                </span>
              )}
            </div>
            {meshData && (
              <div className="cad-modal-row meta font-mono-num">
                <span>
                  {meshData.bounds.size[0].toFixed(1)} ×{" "}
                  {meshData.bounds.size[1].toFixed(1)} ×{" "}
                  {meshData.bounds.size[2].toFixed(1)} mm
                </span>
                <span>{meshData.triangleCount.toLocaleString()} triangles</span>
              </div>
            )}
          </div>

          {/* Filename */}
          <div className="cad-modal-field">
            <label htmlFor="export-filename">File Name</label>
            <input
              id="export-filename"
              type="text"
              value={filename}
              onChange={(e) => setFilename(e.target.value)}
              className="font-mono-num"
            />
          </div>

          {exportError && (
            <div role="alert" className="cad-modal-error">
              {exportError}
            </div>
          )}

          {/* Export Buttons */}
          <div className="cad-modal-actions">
            <button
              type="button"
              onClick={handleExportSTL}
              disabled={!isSynced || !validation.valid || exportingFormat !== null}
              className="cad-btn-secondary"
            >
              {exportingFormat === "stl" ? (
                <Loader2 className="cad-spin" aria-hidden="true" />
              ) : (
                <Download aria-hidden="true" />
              )}
              <span>Download STL</span>
            </button>

            <button
              type="button"
              onClick={handleExport3MF}
              disabled={!isSynced || !validation.valid || exportingFormat !== null}
              className="cad-btn-primary"
            >
              {exportingFormat === "3mf" ? (
                <Loader2 className="cad-spin" aria-hidden="true" />
              ) : (
                <Download aria-hidden="true" />
              )}
              <span>Download 3MF</span>
            </button>
          </div>

          <p className="cad-modal-note">
            Exports use millimeter units (Z-up) ready for Bambu Studio, OrcaSlicer, PrusaSlicer, and Cura.
          </p>
        </div>
      </div>
    </div>
  );
}
