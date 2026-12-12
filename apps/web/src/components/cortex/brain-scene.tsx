"use client";

import { useEffect, useMemo, useRef, useState, type MutableRefObject, type ReactNode } from "react";
import { Canvas, useFrame, type ThreeEvent } from "@react-three/fiber";
import { Billboard, Html, Line } from "@react-three/drei";
import { Bloom, EffectComposer } from "@react-three/postprocessing";
import * as THREE from "three";

import {
  CAPABILITIES,
  CAPABILITY_BY_ID,
  LOBE_BY_ID,
  isCapabilityId,
  pinDirection,
  type Capability,
  type CapabilityId,
} from "@/lib/cortex/capabilities";
import { useCortex, type Flow } from "@/store/cortex-store";
import {
  CORE_FRAGMENT,
  CORE_VERTEX,
  DOT_FRAGMENT,
  DOT_VERTEX,
  HALO_FRAGMENT,
  HALO_VERTEX,
  LINE_FRAGMENT,
  LINE_VERTEX,
  CORE_COLORS,
  SHELL_COLORS,
  buildFilaments,
} from "./brain-parts";

const CORE_RADIUS = 1;
const SHELL_RADIUS = 3;
const PIN_RADIUS = 2.55;
/** Share of a wide screen the open panel takes; the brain shrinks into the rest. */
const PANEL_SHARE = 2 / 3;
/** A light shell: about a third of the default filaments, so the shell never reads as more pins. */
const SHELL_DENSITY = { around: 30, latStep: 15, minPerBand: 6, lineChance: 0.55, twinChance: 0.2 } as const;
/** Pointer travel (px) above which a press counts as a drag, not a click. */
const DRAG_SLOP = 6;
/**
 * Adding to Cortex (add-to-cortex.tsx): on a wide screen the sheet takes the left half
 * and the brain sits in the centre of the right half; on a narrow one the sheet is
 * below (from 46vh) and the brain rises above it.
 */
const ADDING_SHARE = 0.5;
/** The pin menu's right edge on a wide screen, in px (cortex-workspace.tsx: 17rem from 1.5rem), and a margin. */
const MENU_CLEAR_PX = 24 + 272 + 20;
const ADDING_NARROW = { scale: 0.5, rise: 0.48 } as const;
/** Where an upload's spark sets off, in normalised screen coordinates: the sheet's right edge, or its top edge. */
const SPARK_START_NDC = { wideX: 0.02, narrowY: 0.1 } as const;
const SPARK_IN_MS = 2000;
const SPARK_OUT_MS = 1200;
const SPARK_TRAIL = 12;
/** Spacing of the tail, as a share of the path. */
const SPARK_GAP = 0.035;
/** The ring round the core when a document goes in. */
const CORE_RIPPLE_MS = 1000;
const SPARK_IN_COLOR = "#FFF8D6";

type Control = {
  yaw: number;
  pitch: number;
  dragging: boolean;
  moved: number;
  reduced: boolean;
};

function wrapAngle(angle: number): number {
  const twoPi = Math.PI * 2;
  return ((((angle + Math.PI) % twoPi) + twoPi) % twoPi) - Math.PI;
}

/** Turns the brain so a pin sits in front, a little to the side: a spark to it is seen travelling. */
function turnTowards(control: Control, pin: CapabilityId) {
  const [x, y, z] = pinDirection(pin);
  const yaw = Math.atan2(-x, z) - 1.05;
  const pitch = Math.atan2(y, Math.hypot(x, z)) * 0.5;
  control.yaw += wrapAngle(yaw - control.yaw);
  control.pitch = THREE.MathUtils.clamp(pitch, -0.6, 0.6);
}

// ── Backdrop ────────────────────────────────────────────────────────────────

function Backdrop() {
  const texture = useMemo(() => {
    const canvas = document.createElement("canvas");
    canvas.width = 1024;
    canvas.height = 1024;
    const ctx = canvas.getContext("2d");
    if (!ctx) return null;
    // Peridotite: Earth with a low serpentine light, the host rock the CO2 goes into.
    const linear = ctx.createLinearGradient(0, 0, 1024, 1024);
    linear.addColorStop(0, "#0D1802");
    linear.addColorStop(0.55, "#182006");
    linear.addColorStop(1, "#262C10");
    ctx.fillStyle = linear;
    ctx.fillRect(0, 0, 1024, 1024);
    const radial = ctx.createRadialGradient(512, 470, 30, 512, 470, 680);
    radial.addColorStop(0, "rgba(111, 102, 63, 0.55)");
    radial.addColorStop(0.5, "rgba(55, 58, 27, 0.35)");
    radial.addColorStop(1, "rgba(13, 24, 2, 0)");
    ctx.fillStyle = radial;
    ctx.fillRect(0, 0, 1024, 1024);

    const gradient = new THREE.CanvasTexture(canvas);
    gradient.colorSpace = THREE.SRGBColorSpace;
    return gradient;
  }, []);

  useEffect(() => () => texture?.dispose(), [texture]);

  if (!texture) return <color attach="background" args={["#0D1802"]} />;
  return <primitive attach="background" object={texture} />;
}

// ── Core ────────────────────────────────────────────────────────────────────

function Core() {
  const meshRef = useRef<THREE.Mesh>(null);
  const coreMaterialRef = useRef<THREE.ShaderMaterial>(null);
  const haloMaterialRef = useRef<THREE.ShaderMaterial>(null);
  // Lit when pointed at, and while it takes documents in and reads them.
  const active = useCortex(
    (state) =>
      state.hovered === "core" ||
      state.selected === "core" ||
      state.reading ||
      state.flows.some((flow) => flow.kind === "in"),
  );
  const select = useCortex((state) => state.select);
  const hover = useCortex((state) => state.hover);

  const coreUniforms = useMemo(
    () => ({
      uTime: { value: 0 },
      uPulse: { value: 0 },
      uCellA: { value: new THREE.Color(CORE_COLORS.cellA) },
      uCellB: { value: new THREE.Color(CORE_COLORS.cellB) },
      uWall: { value: new THREE.Color(CORE_COLORS.wall) },
      uRim: { value: new THREE.Color(CORE_COLORS.rim) },
    }),
    [],
  );

  const haloUniforms = useMemo(
    () => ({
      uColor: { value: new THREE.Color(CORE_COLORS.halo) },
      uStrength: { value: 0.3 },
    }),
    [],
  );

  useFrame((state, delta) => {
    const core = coreMaterialRef.current;
    const halo = haloMaterialRef.current;
    if (!core || !halo) return;
    const d = Math.min(delta, 0.1);
    core.uniforms.uTime.value = state.clock.elapsedTime;
    const pulse = THREE.MathUtils.damp(core.uniforms.uPulse.value, active ? 1 : 0, 4, d);
    core.uniforms.uPulse.value = pulse;
    halo.uniforms.uStrength.value = 0.3 + pulse * 0.3;
    const breathe = 1 + Math.sin(state.clock.elapsedTime * 1.1) * 0.012 + pulse * 0.035;
    meshRef.current?.scale.setScalar(breathe);
  });

  const onClick = (event: ThreeEvent<MouseEvent>) => {
    event.stopPropagation();
    if (event.delta > DRAG_SLOP) return;
    select("core");
  };

  return (
    <group>
      <mesh
        ref={meshRef}
        onClick={onClick}
        onPointerOver={(event) => {
          event.stopPropagation();
          hover("core");
        }}
        onPointerOut={() => hover(null)}
      >
        <sphereGeometry args={[CORE_RADIUS, 128, 128]} />
        <shaderMaterial
          ref={coreMaterialRef}
          vertexShader={CORE_VERTEX}
          fragmentShader={CORE_FRAGMENT}
          uniforms={coreUniforms}
        />
      </mesh>
      <mesh scale={1.22} raycast={() => null}>
        <sphereGeometry args={[CORE_RADIUS, 64, 64]} />
        <shaderMaterial
          ref={haloMaterialRef}
          vertexShader={HALO_VERTEX}
          fragmentShader={HALO_FRAGMENT}
          uniforms={haloUniforms}
          side={THREE.BackSide}
          transparent
          depthWrite={false}
          blending={THREE.AdditiveBlending}
        />
      </mesh>
    </group>
  );
}

// ── Filaments and shell ─────────────────────────────────────────────────────

function Filaments() {
  const dim = useCortex((state) => state.selected !== null && state.selected !== "core");
  const { lines, dots } = useMemo(() => buildFilaments(CORE_RADIUS, SHELL_RADIUS, SHELL_DENSITY), []);
  const lineMaterialRef = useRef<THREE.ShaderMaterial>(null);
  const dotMaterialRef = useRef<THREE.ShaderMaterial>(null);
  const pointsRef = useRef<THREE.Points>(null);
  const worldScale = useMemo(() => new THREE.Vector3(), []);

  const lineUniforms = useMemo(() => ({ uOpacity: { value: 1 } }), []);
  const dotUniforms = useMemo(
    () => ({ uOpacity: { value: 1 }, uSize: { value: 3.4 }, uPixelRatio: { value: 1 } }),
    [],
  );

  useEffect(
    () => () => {
      lines.dispose();
      dots.dispose();
    },
    [lines, dots],
  );

  useFrame((state, delta) => {
    const lineMaterial = lineMaterialRef.current;
    const dotMaterial = dotMaterialRef.current;
    if (!lineMaterial || !dotMaterial) return;
    const d = Math.min(delta, 0.1);
    lineMaterial.uniforms.uOpacity.value = THREE.MathUtils.damp(
      lineMaterial.uniforms.uOpacity.value,
      dim ? 0.4 : 0.85,
      3,
      d,
    );
    dotMaterial.uniforms.uOpacity.value = THREE.MathUtils.damp(
      dotMaterial.uniforms.uOpacity.value,
      dim ? 0.4 : 0.7,
      3,
      d,
    );
    dotMaterial.uniforms.uPixelRatio.value = state.viewport.dpr;
    // Smaller dots while the brain is shrunk beside the panel.
    const scale = pointsRef.current?.getWorldScale(worldScale).x ?? 1;
    dotMaterial.uniforms.uSize.value = 2.8 * (0.4 + 0.6 * scale);
  });

  return (
    <>
      <lineSegments geometry={lines} raycast={() => null}>
        <shaderMaterial
          ref={lineMaterialRef}
          vertexShader={LINE_VERTEX}
          fragmentShader={LINE_FRAGMENT}
          uniforms={lineUniforms}
          transparent
          depthWrite={false}
          blending={THREE.AdditiveBlending}
        />
      </lineSegments>
      <points ref={pointsRef} geometry={dots} raycast={() => null}>
        <shaderMaterial
          ref={dotMaterialRef}
          vertexShader={DOT_VERTEX}
          fragmentShader={DOT_FRAGMENT}
          uniforms={dotUniforms}
          transparent
          depthWrite={false}
        />
      </points>
    </>
  );
}

// ── Capability pins ─────────────────────────────────────────────────────────

function Pin({ capability }: { capability: Capability }) {
  const lobe = LOBE_BY_ID[capability.lobe];
  const isSelected = useCortex((state) => state.selected === capability.id);
  const isHovered = useCortex((state) => state.hovered === capability.id);
  const quiet = useCortex(
    (state) =>
      state.selected !== null && state.selected !== "core" && state.selected !== capability.id,
  );
  // While a panel is open the brain is small: only the open and hovered pins keep a label.
  const panelOpen = useCortex((state) => state.selected !== null);
  // Adding to Cortex: the pin a document was just filed on lights up and keeps its label.
  const adding = useCortex((state) => state.adding);
  // Filed on it ("out", once its spark arrives) or found on it ("here", at once).
  const litFlow = useCortex((state) => state.flows.findLast((flow) => flow.kind !== "in" && flow.pin === capability.id) ?? null);
  const lit = litFlow !== null;
  const rippleRef = useRef<THREE.Mesh>(null);
  const select = useCortex((state) => state.select);
  const hover = useCortex((state) => state.hover);

  const { start, node } = useMemo(() => {
    const direction = new THREE.Vector3(...pinDirection(capability.id));
    return {
      start: direction.clone().multiplyScalar(CORE_RADIUS * 1.02),
      node: direction.clone().multiplyScalar(PIN_RADIUS),
    };
  }, [capability.id]);

  const nodeRef = useRef<THREE.Group>(null);
  const labelRef = useRef<HTMLDivElement>(null);
  const world = useMemo(() => new THREE.Vector3(), []);
  const origin = useMemo(() => new THREE.Vector3(), []);
  const scale = useMemo(() => new THREE.Vector3(), []);

  useFrame((_, delta) => {
    const group = nodeRef.current;
    if (!group) return;
    const d = Math.min(delta, 0.1);
    group.getWorldPosition(world);
    group.parent?.getWorldPosition(origin);
    group.parent?.getWorldScale(scale);
    // +1 faces the viewer, -1 sits behind the core, whatever size the brain is drawn at.
    const facing = (world.z - origin.z) / (PIN_RADIUS * Math.max(scale.z, 0.01));
    const front = THREE.MathUtils.clamp((facing + 0.35) / 0.6, 0, 1);

    const label = labelRef.current;
    if (label) {
      const emphasis = isSelected || isHovered || lit ? 1 : panelOpen ? 0 : adding ? 0.45 : quiet ? 0.5 : 0.92;
      label.style.opacity = emphasis === 0 ? "0" : String(Math.max(0.1, front) * emphasis);
      label.style.pointerEvents = emphasis > 0 && front > 0.35 ? "auto" : "none";
    }

    // Pins keep most of their size when the brain shrinks beside the panel.
    const keep = Math.pow(1 / Math.max(scale.x, 0.3), 0.6);
    const target = (isSelected || lit ? 1.6 : isHovered ? 1.35 : 1) * keep;
    group.scale.setScalar(THREE.MathUtils.damp(group.scale.x, target, 8, d));

    // A ripple where a filed document lands, once its spark arrives.
    const ripple = rippleRef.current;
    if (ripple) {
      const delay = litFlow?.kind === "out" ? SPARK_OUT_MS : 0;
      const since = litFlow === null ? -1 : (performance.now() - litFlow.at - delay) / 1400;
      ripple.visible = since >= 0 && since <= 1;
      if (ripple.visible) {
        ripple.scale.setScalar(1 + since * 3.2);
        (ripple.material as THREE.MeshBasicMaterial).opacity = (1 - since) * 0.9;
      }
    }
  });

  const onClick = (event: ThreeEvent<MouseEvent>) => {
    event.stopPropagation();
    if (event.delta > DRAG_SLOP) return;
    select(capability.id);
  };

  return (
    <group>
      <Line
        points={[start, node]}
        color={lobe.glow}
        lineWidth={isSelected ? 2.8 : isHovered ? 2.1 : 1.3}
        transparent
        opacity={quiet ? 0.32 : 0.95}
        toneMapped={false}
      />
      <group ref={nodeRef} position={node}>
        <mesh raycast={() => null}>
          <sphereGeometry args={[0.035, 24, 24]} />
          <meshBasicMaterial color={SHELL_COLORS.node} toneMapped={false} />
        </mesh>
        <Billboard>
          {/* A soft halo and a solid lobe disc: a pin reads apart from the shell dots. */}
          <mesh raycast={() => null}>
            <circleGeometry args={[0.17, 48]} />
            <meshBasicMaterial
              color={lobe.glow}
              transparent
              opacity={quiet ? 0.07 : 0.2}
              depthWrite={false}
              side={THREE.DoubleSide}
              toneMapped={false}
            />
          </mesh>
          <mesh raycast={() => null}>
            <circleGeometry args={[0.085, 40]} />
            <meshBasicMaterial
              color={lobe.glow}
              transparent
              opacity={quiet ? 0.5 : 1}
              side={THREE.DoubleSide}
              toneMapped={false}
            />
          </mesh>
          <mesh raycast={() => null}>
            <ringGeometry args={[0.105, 0.12, 48]} />
            <meshBasicMaterial
              color={lobe.glow}
              transparent
              opacity={quiet ? 0.4 : 0.9}
              side={THREE.DoubleSide}
              toneMapped={false}
            />
          </mesh>
          <mesh ref={rippleRef} visible={false} raycast={() => null}>
            <ringGeometry args={[0.13, 0.155, 48]} />
            <meshBasicMaterial color={lobe.glow} transparent opacity={0} depthWrite={false} side={THREE.DoubleSide} toneMapped={false} />
          </mesh>
          {(isSelected || lit) && (
            <mesh raycast={() => null}>
              <ringGeometry args={[0.17, 0.182, 64]} />
              <meshBasicMaterial
                color={SHELL_COLORS.node}
                transparent
                opacity={0.8}
                side={THREE.DoubleSide}
                toneMapped={false}
              />
            </mesh>
          )}
        </Billboard>
        <mesh
          onClick={onClick}
          onPointerOver={(event) => {
            event.stopPropagation();
            hover(capability.id);
          }}
          onPointerOut={() => hover(null)}
        >
          <sphereGeometry args={[0.26, 12, 12]} />
          <meshBasicMaterial transparent opacity={0} depthWrite={false} />
        </mesh>
        <Html zIndexRange={[30, 10]} style={{ pointerEvents: "none" }}>
          <div ref={labelRef} data-cortex-label className="-translate-y-1/2 translate-x-3.5">
            <button
              type="button"
              // A label press is not a drag of the brain.
              onPointerDown={(event) => event.stopPropagation()}
              onClick={() => select(capability.id)}
              onMouseEnter={() => hover(capability.id)}
              onMouseLeave={() => hover(null)}
              onFocus={() => hover(capability.id)}
              onBlur={() => hover(null)}
              className={`flex items-center gap-1.5 whitespace-nowrap rounded-full border px-2.5 py-1 text-[11.5px] font-semibold tracking-[0.01em] backdrop-blur-md transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-calcite ${
                isSelected
                  ? "border-calcite bg-calcite text-earth"
                  : "border-calcite/20 bg-earth/45 text-calcite hover:bg-earth/70"
              }`}
            >
              <span className="size-1.5 rounded-full" style={{ background: lobe.glow }} />
              {capability.name}
            </button>
          </div>
        </Html>
      </group>
    </group>
  );
}

// ── Documents going in and out ──────────────────────────────────────────────

function easeInOut(t: number): number {
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
}

function easeOut(t: number): number {
  return 1 - Math.pow(1 - t, 3);
}

/**
 * One document as a spark with a tail: from the sheet into the core once Cortex has
 * read it, with a ring round the core as it goes in; or from the core out along its
 * pin's filament once filed there.
 */
function Spark({ flow, brainRef }: { flow: Flow; brainRef: MutableRefObject<THREE.Group | null> }) {
  const groupRef = useRef<THREE.Group>(null);
  const partsRef = useRef<(THREE.Mesh | null)[]>([]);
  const rippleRef = useRef<THREE.Mesh>(null);
  const color = useMemo(() => {
    const capability = flow.pin ? CAPABILITY_BY_ID[flow.pin] : null;
    return flow.kind === "out" && capability ? LOBE_BY_ID[capability.lobe].glow : SPARK_IN_COLOR;
  }, [flow.kind, flow.pin]);
  // Documents arc in from either side, so several at once do not draw one line.
  const side = useMemo(() => (flow.id.charCodeAt(0) % 2 === 0 ? 1 : -1) * (0.7 + (flow.id.charCodeAt(1) % 5) * 0.12), [flow.id]);
  const v = useMemo(
    () => ({
      start: new THREE.Vector3(),
      end: new THREE.Vector3(),
      bend: new THREE.Vector3(),
      at: new THREE.Vector3(),
      ray: new THREE.Vector3(),
      core: new THREE.Vector3(),
      scale: new THREE.Vector3(),
    }),
    [],
  );

  useFrame((state) => {
    const group = groupRef.current;
    const brain = brainRef.current;
    if (!group || !brain) return;
    const elapsed = performance.now() - flow.at;
    const duration = flow.kind === "in" ? SPARK_IN_MS : SPARK_OUT_MS;
    const head = elapsed / duration;
    // The ring starts as the spark goes through the core's face, a little before its path ends inside.
    const rippling = flow.kind === "in" ? (elapsed - duration * 0.8) / CORE_RIPPLE_MS : -1;
    if (head > 1 + SPARK_TRAIL * SPARK_GAP && !(rippling >= 0 && rippling <= 1)) {
      group.visible = false;
      return;
    }
    group.visible = true;
    const camera = state.camera;
    brain.getWorldScale(v.scale);
    brain.getWorldPosition(v.core);
    const coreRadius = CORE_RADIUS * 1.12 * v.scale.x;
    if (flow.kind === "in") {
      // From the sheet's edge (right on a wide screen, top on a narrow one), a little
      // in front of the brain, to the near face of the core, where it goes in.
      const wide = state.size.width >= 1024;
      if (wide) v.ray.set(SPARK_START_NDC.wideX, side * 0.14, 0.5);
      else v.ray.set(side * 0.16, SPARK_START_NDC.narrowY, 0.5);
      v.ray.unproject(camera).sub(camera.position).normalize();
      const t = (2 - camera.position.z) / v.ray.z;
      v.start.copy(camera.position).addScaledVector(v.ray, t);
      v.end.copy(camera.position).sub(v.core).normalize().multiplyScalar(coreRadius * 0.8).add(v.core);
      if (wide) v.bend.set((v.start.x + v.end.x) / 2, v.start.y + side * 1.3, 1.4);
      else v.bend.set(v.start.x + side * 1.4, (v.start.y + v.end.y) / 2, 1.4);
    } else if (flow.pin) {
      const direction = pinDirection(flow.pin);
      v.start.set(...direction).multiplyScalar(CORE_RADIUS * 1.05);
      v.end.set(...direction).multiplyScalar(PIN_RADIUS);
      brain.localToWorld(v.start);
      brain.localToWorld(v.end);
      v.bend.lerpVectors(v.start, v.end, 0.5);
    }
    partsRef.current.forEach((part, index) => {
      if (!part) return;
      const raw = head - index * SPARK_GAP;
      if (raw < 0 || raw > 1) {
        part.visible = false;
        return;
      }
      const t = flow.kind === "in" ? easeInOut(raw) : easeOut(raw);
      // A quadratic curve: start, bend, end.
      const a = (1 - t) * (1 - t);
      const b = 2 * (1 - t) * t;
      const c = t * t;
      v.at.set(
        a * v.start.x + b * v.bend.x + c * v.end.x,
        a * v.start.y + b * v.bend.y + c * v.end.y,
        a * v.start.z + b * v.bend.z + c * v.end.z,
      );
      part.visible = true;
      part.position.copy(v.at);
      const fade = 1 - index / SPARK_TRAIL;
      part.scale.setScalar(fade * (0.65 + 0.35 * Math.max(v.scale.x, 0.4)) * (flow.kind === "in" ? 1 - 0.25 * t : 1));
      (part.material as THREE.MeshBasicMaterial).opacity = index === 0 ? 1 : fade * 0.75;
    });
    const ripple = rippleRef.current;
    if (ripple) {
      ripple.visible = rippling >= 0 && rippling <= 1;
      if (ripple.visible) {
        ripple.position.copy(v.core);
        ripple.quaternion.copy(camera.quaternion);
        ripple.scale.setScalar(coreRadius * (1 + rippling * 0.9));
        (ripple.material as THREE.MeshBasicMaterial).opacity = (1 - rippling) * 0.85;
      }
    }
  });

  return (
    <group ref={groupRef}>
      {Array.from({ length: SPARK_TRAIL }, (_, index) => (
        <mesh
          key={index}
          ref={(mesh) => {
            partsRef.current[index] = mesh;
          }}
          visible={false}
          raycast={() => null}
        >
          <sphereGeometry args={[index === 0 ? 0.17 : 0.11, 20, 20]} />
          <meshBasicMaterial color={color} transparent depthWrite={false} toneMapped={false} />
          {/* A soft glow round the head. */}
          {index === 0 && (
            <mesh raycast={() => null}>
              <sphereGeometry args={[0.4, 24, 24]} />
              <meshBasicMaterial color={color} transparent opacity={0.22} depthWrite={false} blending={THREE.AdditiveBlending} toneMapped={false} />
            </mesh>
          )}
        </mesh>
      ))}
      {flow.kind === "in" && (
        <mesh ref={rippleRef} visible={false} raycast={() => null}>
          <ringGeometry args={[1, 1.07, 96]} />
          <meshBasicMaterial color={color} transparent opacity={0} depthWrite={false} side={THREE.DoubleSide} toneMapped={false} />
        </mesh>
      )}
    </group>
  );
}

/** Every document on its way. Motion-reduced: none drawn; the core and pins still light. */
function Flows({ brainRef, reduced }: { brainRef: MutableRefObject<THREE.Group | null>; reduced: boolean }) {
  const flows = useCortex((state) => state.flows);
  if (reduced) return null;
  return (
    <>
      {flows.filter((flow) => flow.kind !== "here").map((flow) => (
        <Spark key={flow.id} flow={flow} brainRef={brainRef} />
      ))}
    </>
  );
}

// ── Rig: turns the brain and frames it ──────────────────────────────────────

function Rig({
  controlRef,
  groupRef,
  children,
}: {
  controlRef: MutableRefObject<Control>;
  groupRef: MutableRefObject<THREE.Group | null>;
  children: ReactNode;
}) {
  const selected = useCortex((state) => state.selected);
  const hovered = useCortex((state) => state.hovered);
  const adding = useCortex((state) => state.adding);
  // The pin the latest document was filed on or found on, with the flow's id so each one turns to it.
  const filedOn = useCortex((state) => {
    const last = state.flows.findLast((flow) => flow.kind !== "in" && flow.pin);
    return last ? `${last.id}|${last.pin}` : null;
  });

  // Pointing at a filing choice shows its pin.
  const previewing = useCortex((state) =>
    state.adding && state.hovered && state.hovered !== "core" ? state.hovered : null,
  );

  useEffect(() => {
    const pin = filedOn?.split("|")[1];
    if (isCapabilityId(pin)) turnTowards(controlRef.current, pin);
  }, [filedOn, controlRef]);

  useEffect(() => {
    if (previewing) turnTowards(controlRef.current, previewing);
  }, [previewing, controlRef]);

  useEffect(() => {
    if (!selected || selected === "core") return;
    const [x, y, z] = pinDirection(selected);
    const yaw = Math.atan2(-x, z);
    const pitch = Math.atan2(y, Math.hypot(x, z));
    controlRef.current.yaw += wrapAngle(yaw - controlRef.current.yaw);
    controlRef.current.pitch = THREE.MathUtils.clamp(pitch, -0.9, 0.9);
  }, [selected, controlRef]);

  useFrame((state, delta) => {
    const group = groupRef.current;
    if (!group) return;
    const d = Math.min(delta, 0.1);
    const control = controlRef.current;
    const focused = selected !== null && selected !== "core";
    if (!focused && !hovered && !control.dragging && !control.reduced) {
      controlRef.current.yaw += d * 0.055;
    }
    group.rotation.y = THREE.MathUtils.damp(group.rotation.y, control.yaw, 3.2, d);
    group.rotation.x = THREE.MathUtils.damp(group.rotation.x, control.pitch, 3.2, d);

    const camera = state.camera as THREE.PerspectiveCamera;
    const size = state.size;
    const aspect = size.width / Math.max(size.height, 1);
    // Portrait screens back the camera off so the shell and its right-hand labels fit the width.
    const fit = aspect >= 1 ? 10.4 : (10.4 / Math.max(aspect, 0.42)) * 1.15;
    const open = selected !== null;
    camera.position.z = THREE.MathUtils.damp(camera.position.z, fit, 2.6, d);

    const halfH = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) * camera.position.z;
    const halfW = halfH * aspect;
    const wide = size.width >= 1024;
    // Open on a wide screen: the panel takes the right two thirds and the brain
    // shrinks into the centre of the third that is left. On a narrow screen the
    // panel is a bottom sheet, so the brain shrinks a little and rises.
    let targetScale = 1;
    let targetY = 0;
    let targetShift = 0;
    if (adding && wide) {
      // Beside the sheet documents are added in: the centre of the right half.
      const room = halfW * 2 * (1 - ADDING_SHARE);
      targetScale = THREE.MathUtils.clamp((room * 0.8) / (SHELL_RADIUS * 2 + 1.2), 0.3, 0.68);
      const tanHalf = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
      targetShift = -ADDING_SHARE * tanHalf * aspect * camera.getFilmWidth();
    } else if (adding) {
      // Above the sheet, at the top of the screen.
      targetScale = ADDING_NARROW.scale;
      targetY = halfH * ADDING_NARROW.rise;
    } else if (open && wide) {
      const room = halfW * 2 * (1 - PANEL_SHARE);
      targetScale = THREE.MathUtils.clamp((room * 0.8) / (SHELL_RADIUS * 2 + 1.2), 0.3, 0.62);
      // Moving the brain off the camera axis would draw it as an oval. It stays on
      // the axis and the lens shifts instead, so it lands at the centre of the left
      // third (NDC x = -PANEL_SHARE) and stays round.
      const tanHalf = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
      targetShift = PANEL_SHARE * tanHalf * aspect * camera.getFilmWidth();
    } else if (open) {
      targetScale = 0.72;
      targetY = halfH * 0.42;
    } else if (wide) {
      // The pin menu is on the left: the brain moves right only as far as its pins need to clear it.
      const menuEdge = (MENU_CLEAR_PX / size.width) * 2 - 1;
      const reach = (PIN_RADIUS + 0.25) / halfW;
      const centre = Math.max(0, menuEdge + reach);
      const tanHalf = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
      targetShift = -centre * tanHalf * aspect * camera.getFilmWidth();
    }
    group.scale.setScalar(THREE.MathUtils.damp(group.scale.x, targetScale, 3, d));
    group.position.x = THREE.MathUtils.damp(group.position.x, 0, 3, d);
    group.position.y = THREE.MathUtils.damp(group.position.y, targetY, 3, d);
    const shift = THREE.MathUtils.damp(camera.filmOffset, targetShift, 3, d);
    if (Math.abs(shift - camera.filmOffset) > 1e-4) {
      camera.filmOffset = Math.abs(shift - targetShift) < 1e-3 ? targetShift : shift;
      camera.updateProjectionMatrix();
    }
  });

  return (
    <group ref={groupRef} rotation={[0.12, 0, 0]}>
      {children}
    </group>
  );
}

// ── Scene ───────────────────────────────────────────────────────────────────

export function BrainScene() {
  const select = useCortex((state) => state.select);
  const hovered = useCortex((state) => state.hovered);
  const controlRef = useRef<Control>({
    yaw: 0,
    pitch: 0.12,
    dragging: false,
    moved: 0,
    reduced: false,
  });
  const brainRef = useRef<THREE.Group | null>(null);
  const [reduced, setReduced] = useState(false);

  useEffect(() => {
    const query = window.matchMedia("(prefers-reduced-motion: reduce)");
    const apply = () => {
      controlRef.current.reduced = query.matches;
      setReduced(query.matches);
    };
    apply();
    query.addEventListener("change", apply);
    return () => query.removeEventListener("change", apply);
  }, []);

  const onPointerDown = (event: React.PointerEvent<HTMLDivElement>) => {
    if (event.button !== 0) return;
    controlRef.current.dragging = true;
    controlRef.current.moved = 0;
    let lastX = event.clientX;
    let lastY = event.clientY;

    const move = (e: PointerEvent) => {
      const dx = e.clientX - lastX;
      const dy = e.clientY - lastY;
      lastX = e.clientX;
      lastY = e.clientY;
      const control = controlRef.current;
      control.moved += Math.abs(dx) + Math.abs(dy);
      control.yaw += dx * 0.006;
      control.pitch = THREE.MathUtils.clamp(control.pitch + dy * 0.004, -0.9, 0.9);
    };
    const up = () => {
      controlRef.current.dragging = false;
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      window.removeEventListener("pointercancel", up);
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
    window.addEventListener("pointercancel", up);
  };

  return (
    <div
      className={`absolute inset-0 touch-none select-none ${hovered ? "cursor-pointer" : "cursor-grab active:cursor-grabbing"}`}
      onPointerDown={onPointerDown}
    >
      <Canvas
        flat
        dpr={[1, 2]}
        camera={{ position: [0, 0, 10.4], fov: 40, near: 0.1, far: 100 }}
        gl={{ antialias: true, powerPreference: "high-performance" }}
        onPointerMissed={(event) => {
          // Labels are DOM over the canvas: their clicks reach here with no 3D hit.
          const target = event.target as Element | null;
          if (target?.closest?.("[data-cortex-label]")) return;
          if (controlRef.current.moved > DRAG_SLOP) return;
          select(null);
        }}
      >
        <Backdrop />
        <Rig controlRef={controlRef} groupRef={brainRef}>
          <Core />
          <Filaments />
          {CAPABILITIES.map((capability) => (
            <Pin key={capability.id} capability={capability} />
          ))}
        </Rig>
        <Flows brainRef={brainRef} reduced={reduced} />
        <EffectComposer>
          <Bloom mipmapBlur intensity={0.5} luminanceThreshold={0.85} luminanceSmoothing={0.15} />
        </EffectComposer>
      </Canvas>
    </div>
  );
}
