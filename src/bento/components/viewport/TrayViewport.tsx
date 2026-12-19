"use client";

import React, { useEffect, useRef, useState } from "react";
import { Canvas, useThree } from "@react-three/fiber";
import { GizmoHelper, GizmoViewport, Grid, OrbitControls } from "@react-three/drei";
import type { OrbitControls as OrbitControlsImpl } from "three-stdlib";
import * as THREE from "three";
import {
  Crosshair,
  Grid3x3,
  Loader2,
  Maximize2,
  RotateCcw,
  TriangleAlert,
  BoxSelect,
} from "lucide-react";
import { TrayMesh } from "@/bento/components/viewport/TrayMesh";
import { useGeometryStore } from "@/bento/stores/geometry-store";
import { useViewportStore } from "@/bento/stores/viewport-store";
import { useTrayStore } from "@/bento/stores/tray-store";

interface CanvasErrorBoundaryProps {
  onError: (message: string) => void;
  children: React.ReactNode;
}

interface CanvasErrorBoundaryState {
  hasError: boolean;
}

class CanvasErrorBoundary extends React.Component<
  CanvasErrorBoundaryProps,
  CanvasErrorBoundaryState
> {
  state: CanvasErrorBoundaryState = { hasError: false };

  static getDerivedStateFromError(): CanvasErrorBoundaryState {
    return { hasError: true };
  }

  componentDidCatch(error: Error) {
    this.props.onError(
      error?.message || "WebGL could not be initialized in this browser."
    );
  }

  render() {
    if (this.state.hasError) return null;
    return this.props.children;
  }
}

function CameraController() {
  const controlsRef = useRef<OrbitControlsImpl>(null);
  const { camera, size } = useThree();
  const resetCameraNonce = useViewportStore((s) => s.resetCameraNonce);
  const fitCameraNonce = useViewportStore((s) => s.fitCameraNonce);
  const hasInitializedRef = useRef(false);
  const framedProduct = useRef<string | undefined>(undefined);
  const mesh = useGeometryStore((state) => state.meshData);
  const product = useTrayStore((state) => state.config.product ?? "Partition");

  useEffect(() => {
    if (!(camera instanceof THREE.PerspectiveCamera) || !size.height) return;
    camera.zoom = Math.min(1, (size.width / size.height) / 0.95);
    camera.updateProjectionMatrix();
  }, [camera, size.width, size.height]);

  const fitToCurrentDimensions = (isReset: boolean) => {
    const { width, depth, height } = useTrayStore.getState().config.dimensions;
    const bounds = useGeometryStore.getState().meshData?.bounds;
    const maxDim = Math.max(...(bounds?.size ?? [width, depth, height]), 60);
    const dist = maxDim * 1.72;
    const target = bounds
      ? new THREE.Vector3(
          (bounds.min[0] + bounds.max[0]) / 2,
          bounds.max[2] * 0.4,
          -(bounds.min[1] + bounds.max[1]) / 2
        )
      : new THREE.Vector3(0, height * 0.4, 0);

    if (isReset || !hasInitializedRef.current) {
      camera.position.set(dist * 0.78, dist * 0.72, dist * 0.85).add(target);
    } else {
      const dir = camera.position
        .clone()
        .sub(controlsRef.current?.target ?? target)
        .normalize();
      if (dir.lengthSq() < 0.001) {
        dir.set(0.6, 0.55, 0.65).normalize();
      }
      camera.position.copy(dir.multiplyScalar(dist).add(target));
    }

    if (controlsRef.current) {
      controlsRef.current.target.copy(target);
      controlsRef.current.update();
    }
  };

  useEffect(() => {
    if (
      mesh?.revision !== useTrayStore.getState().revision ||
      framedProduct.current === product
    )
      return;
    framedProduct.current = product;
    fitToCurrentDimensions(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mesh, product]);

  useEffect(() => {
    if (!hasInitializedRef.current) {
      fitToCurrentDimensions(true);
      hasInitializedRef.current = true;
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (resetCameraNonce > 0) {
      fitToCurrentDimensions(true);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [resetCameraNonce]);

  useEffect(() => {
    if (fitCameraNonce > 0) {
      fitToCurrentDimensions(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fitCameraNonce]);

  return (
    <OrbitControls
      ref={controlsRef}
      makeDefault
      enableDamping
      dampingFactor={0.08}
      minDistance={30}
      maxDistance={2500}
      maxPolarAngle={Math.PI * 0.85}
    />
  );
}

export function TrayViewport() {
  const showGrid = useViewportStore((s) => s.showGrid);
  const showWireframe = useViewportStore((s) => s.showWireframe);
  const showBoundsOverlay = useViewportStore((s) => s.showBoundsOverlay);
  const webglError = useViewportStore((s) => s.webglError);
  const setShowGrid = useViewportStore((s) => s.setShowGrid);
  const setShowWireframe = useViewportStore((s) => s.setShowWireframe);
  const triggerResetCamera = useViewportStore((s) => s.triggerResetCamera);
  const triggerFitCamera = useViewportStore((s) => s.triggerFitCamera);
  const setWebglError = useViewportStore((s) => s.setWebglError);

  const meshData = useGeometryStore((s) => s.meshData);
  const isGenerating = useGeometryStore((s) => s.isGenerating);
  const geometryError = useGeometryStore((s) => s.error);

  const [canvasKey, setCanvasKey] = useState(0);
  const mountedRef = useRef(true);
  const listenerCleanupRef = useRef<(() => void) | null>(null);

  useEffect(() => {
    mountedRef.current = true;
    setWebglError(null);
    return () => {
      mountedRef.current = false;
      listenerCleanupRef.current?.();
      listenerCleanupRef.current = null;
      setWebglError(null);
    };
  }, [setWebglError]);

  const handleReloadViewport = () => {
    listenerCleanupRef.current?.();
    listenerCleanupRef.current = null;
    setWebglError(null);
    setCanvasKey((k) => k + 1);
  };

  return (
    <div className="tray-viewport">
      {/* Keep Canvas mounted during webglcontextlost so webglcontextrestored can fire */}
      <div
        className={`tray-canvas-wrap${webglError ? " is-hidden" : ""}`}
        aria-hidden={Boolean(webglError)}
      >
        <CanvasErrorBoundary
          key={canvasKey}
          onError={(message) => {
            if (mountedRef.current) setWebglError(message);
          }}
        >
          <Canvas
            shadows
            dpr={[1, 2]}
            camera={{ fov: 40, near: 1, far: 3000, position: [180, 160, 190] }}
            gl={{
              antialias: true,
              powerPreference: "default",
              failIfMajorPerformanceCaveat: false,
              toneMapping: THREE.ACESFilmicToneMapping,
              toneMappingExposure: 1.0,
            }}
            onCreated={({ gl }) => {
              const canvas = gl.domElement;
              listenerCleanupRef.current?.();

              const handleLost = (e: Event) => {
                e.preventDefault();
                if (!mountedRef.current) return;
                setWebglError(
                  "The graphics context was interrupted. Reload the 3D view if it does not resume automatically."
                );
              };

              const handleRestored = () => {
                if (!mountedRef.current) return;
                setWebglError(null);
              };

              canvas.addEventListener("webglcontextlost", handleLost);
              canvas.addEventListener("webglcontextrestored", handleRestored);
              listenerCleanupRef.current = () => {
                canvas.removeEventListener("webglcontextlost", handleLost);
                canvas.removeEventListener("webglcontextrestored", handleRestored);
              };
            }}
            className="touch-none"
          >
            <color attach="background" args={["#eaedf2"]} />

            {/* Studio CAD Lighting */}
            <ambientLight intensity={0.68} />
            <directionalLight
              position={[180, 280, 200]}
              intensity={1.15}
              castShadow
              shadow-mapSize-width={1024}
              shadow-mapSize-height={1024}
              shadow-camera-near={10}
              shadow-camera-far={900}
              shadow-camera-left={-250}
              shadow-camera-right={250}
              shadow-camera-top={250}
              shadow-camera-bottom={-250}
              shadow-bias={-0.0004}
            />
            <directionalLight position={[-160, 120, -140]} intensity={0.45} />

            {/* Build Plate Grid */}
            {showGrid && (
              <Grid
                position={[0, -0.05, 0]}
                args={[420, 420]}
                cellSize={5}
                cellThickness={0.35}
                cellColor="#d2d9e4"
                sectionSize={25}
                sectionThickness={0.65}
                sectionColor="#b8c3d4"
                fadeDistance={550}
                fadeStrength={1.2}
                infiniteGrid
              />
            )}

            {/* Ground shadow receiver */}
            <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.06, 0]} receiveShadow>
              <planeGeometry args={[800, 800]} />
              <shadowMaterial transparent opacity={0.12} />
            </mesh>

            <TrayMesh />
            <CameraController />
            <GizmoHelper alignment="bottom-right" margin={[54, 58]}>
              <GizmoViewport
                axisColors={["#d95883", "#3f81ca", "#359574"]}
                labels={["X", "Z", "−Y"]}
                labelColor="#fff"
                axisHeadScale={0.9}
              />
            </GizmoHelper>
          </Canvas>
        </CanvasErrorBoundary>
      </div>

      {webglError && (
        <div className="viewport-error" role="alert">
          <div className="viewport-error-card">
            <span className="viewport-error-icon" aria-hidden="true">
              <TriangleAlert />
            </span>
            <strong>3D viewport paused</strong>
            <p>{webglError}</p>
            <button
              type="button"
              className="cad-btn-primary"
              onClick={handleReloadViewport}
            >
              <RotateCcw aria-hidden="true" />
              <span>Reload 3D view</span>
            </button>
          </div>
        </div>
      )}

      {!webglError && (
        <div className="viewport-tools" role="toolbar" aria-label="Viewport controls">
          <button
            type="button"
            onClick={triggerResetCamera}
            title="Reset camera angle"
            aria-label="Reset camera angle"
          >
            <Crosshair aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={triggerFitCamera}
            title="Fit model to view"
            aria-label="Fit model to view"
          >
            <Maximize2 aria-hidden="true" />
          </button>
          <span className="viewport-tools-sep" aria-hidden="true" />
          <button
            type="button"
            onClick={() => setShowGrid(!showGrid)}
            title="Toggle build plate grid"
            aria-label="Toggle grid"
            aria-pressed={showGrid}
            className={showGrid ? "active" : ""}
          >
            <Grid3x3 aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={() => setShowWireframe(!showWireframe)}
            title="Toggle wireframe"
            aria-label="Toggle wireframe"
            aria-pressed={showWireframe}
            className={showWireframe ? "active" : ""}
          >
            <BoxSelect aria-hidden="true" />
          </button>
        </div>
      )}

      {/* Bottom-Left Geometry Status & Bounds Readout */}
      {!webglError && showBoundsOverlay && (meshData || isGenerating) && (
        <div className="viewport-hud">
          {meshData && (
            <div className="viewport-readout font-mono-num">
              <span>
                {meshData.bounds.size[0].toFixed(1)} ×{" "}
                {meshData.bounds.size[1].toFixed(1)} ×{" "}
                {meshData.bounds.size[2].toFixed(1)} mm
              </span>
              <span className="viewport-readout-sep" aria-hidden="true">·</span>
              <span>{(meshData.volumeMm3 / 1000).toFixed(1)} cm³</span>
              <span className="viewport-readout-sep viewport-readout-tris" aria-hidden="true">·</span>
              <span className="viewport-readout-tris">
                {meshData.triangleCount.toLocaleString()} tris
              </span>
            </div>
          )}

          {isGenerating && (
            <div className="viewport-status">
              <Loader2 className="cad-spin" aria-hidden="true" />
              <span>Updating mesh…</span>
            </div>
          )}
        </div>
      )}

      {/* Non-disruptive Geometry Error Banner */}
      {!webglError && geometryError && (
        <div role="alert" className="cad-alert">
          <TriangleAlert aria-hidden="true" />
          <span>{geometryError}</span>
        </div>
      )}
    </div>
  );
}
