"use client";

import { Canvas } from "@react-three/fiber";

import { CortexOrb } from "@/components/cortex/cortex-orb";

/** Cortex's core repainted as a pale moon: Calcite ground, Serpentine craters, Olivine among them. */
const MOON_COLORS = {
  cellA: "#EEE5DB",
  cellB: "#DCDFCE",
  wall: "#8D8465",
  rim: "#FFFFFF",
  halo: "#EADAC7",
} as const;

/**
 * Cortex as the board draws it: the same orb as the Cortex page, as a small moon
 * under the task it is on. `thinking` brightens it while it reviews or drafts;
 * `active` false stops drawing while the board is out of view.
 *
 * The board scales itself with a CSS transform (`zoom`). The canvas measures its
 * box before that transform (offsetSize), or it would size itself to the scaled box
 * and draw the moon off its centre; it draws at the zoomed resolution to stay sharp.
 */
export function CortexMoon({ thinking, active, zoom }: { thinking: boolean; active: boolean; zoom: number }) {
  const screen = typeof window === "undefined" ? 1 : window.devicePixelRatio || 1;
  return (
    <Canvas
      flat
      resize={{ offsetSize: true }}
      dpr={Math.min(3, Math.max(1, screen * zoom))}
      frameloop={active ? "always" : "demand"}
      camera={{ position: [0, 0, 6.4], fov: 30, near: 0.1, far: 50 }}
      gl={{ antialias: true, alpha: true, powerPreference: "low-power" }}
      style={{ background: "transparent", pointerEvents: "none" }}
    >
      <ambientLight intensity={0.9} color="#F1F0F0" />
      <directionalLight position={[3, 4, 5]} intensity={1.6} color="#FFF8EE" />
      <CortexOrb thinking={thinking} shell={1.25} dotSize={1.6} colors={MOON_COLORS} />
    </Canvas>
  );
}
