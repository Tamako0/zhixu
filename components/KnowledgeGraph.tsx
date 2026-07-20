"use client";

import { Html, Line, OrbitControls, Stars } from "@react-three/drei";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { memo, useEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";
import type { KnowledgePoint, SubjectMeta } from "@/types/knowledge";
import { GRADE_NAMES } from "@/data/meta";

interface GraphProps {
  points: KnowledgePoint[];
  subject: SubjectMeta;
  activeGrade: number;
  selectedId: string | null;
  onSelect: (id: string) => void;
  onGradeSelect: (grade: number) => void;
  resetSignal: number;
}

interface SceneProps extends GraphProps {
  verticalOffset: number;
}

interface PositionedPoint extends KnowledgePoint {
  position: [number, number, number];
}

const GRADE_GAP = 1.82;

function pointPosition(grade: number, index: number, total: number): [number, number, number] {
  // Y 轴随年级递增，确保画面从下到上对应低年级到高年级。
  const gradeY = (grade - 5) * GRADE_GAP;
  const gradeAngle = grade * 0.78;
  // 每环最多 8 个点，更多节点向外扩环，减少标签与球体重叠。
  const ringCapacity = 8;
  const ring = Math.floor(index / ringCapacity);
  const ringIndex = index % ringCapacity;
  const ringSize = Math.max(1, Math.min(ringCapacity, total - ring * ringCapacity));
  const orbitAngle = gradeAngle + ring * 0.31 + (ringIndex / ringSize) * Math.PI * 2;
  const radius = 2.2 + ring * 0.72;
  const verticalOffset = ((index % 3) - 1) * 0.22;
  return [Math.cos(orbitAngle) * radius, gradeY + verticalOffset, Math.sin(orbitAngle) * radius];
}

function gradePosition(grade: number): [number, number, number] {
  return [0, (grade - 5) * GRADE_GAP, 0];
}

const INITIAL_CAMERA_POSITION = new THREE.Vector3(9.5, 0, 18);
const GRAPH_CENTER: [number, number, number] = [0, 0, 0];

function CameraControls({ resetSignal }: { resetSignal: number }) {
  const { camera } = useThree();
  const lastReset = useRef(resetSignal);

  useEffect(() => {
    // 普通拖动、节点选择和年级切换都不复位；只响应显式递增的重置信号。
    if (lastReset.current === resetSignal) return;
    camera.position.copy(INITIAL_CAMERA_POSITION);
    camera.up.set(0, 1, 0);
    camera.lookAt(...GRAPH_CENTER);
    camera.updateProjectionMatrix();
    lastReset.current = resetSignal;
  }, [camera, resetSignal]);

  return (
    <OrbitControls
      key={resetSignal}
      enablePan
      enableRotate
      enableDamping
      dampingFactor={0.07}
      rotateSpeed={0.72}
      panSpeed={0.85}
      screenSpacePanning
      minDistance={7}
      maxDistance={34}
      minPolarAngle={0.18}
      maxPolarAngle={Math.PI - 0.18}
      target={GRAPH_CENTER}
    />
  );
}

function KnowledgeNode({ point, color, selected, active, onSelect }: { point: PositionedPoint; color: string; selected: boolean; active: boolean; onSelect: (id: string) => void }) {
  const mesh = useRef<THREE.Mesh>(null);
  useFrame((state) => {
    // 逐帧脉冲直接修改 Three.js mesh，避免每帧触发 React 状态更新。
    if (!mesh.current) return;
    const pulse = selected ? 1.15 + Math.sin(state.clock.elapsedTime * 3) * 0.08 : 1;
    mesh.current.scale.lerp(new THREE.Vector3(pulse, pulse, pulse), 0.12);
  });
  return (
    <group position={point.position}>
      <mesh ref={mesh} onClick={(event) => { event.stopPropagation(); onSelect(point.id); }}>
        <sphereGeometry args={[selected ? 0.34 : 0.22, 20, 20]} />
        <meshStandardMaterial color={color} emissive={color} emissiveIntensity={selected ? 1.8 : active ? 0.8 : 0.28} roughness={0.3} transparent opacity={active ? 1 : 0.55} />
      </mesh>
      {(selected || active) ? (
        <Html center distanceFactor={10} zIndexRange={[5, 0]} style={{ pointerEvents: "none" }}>
          <span className={`node-label${selected ? " is-selected" : ""}`}>{point.title}</span>
        </Html>
      ) : null}
    </group>
  );
}

function GradeNode({ grade, color, active, onSelect }: { grade: number; color: string; active: boolean; onSelect: (grade: number) => void }) {
  const [hovered, setHovered] = useState(false);

  useEffect(() => () => {
    document.body.style.cursor = "";
  }, []);

  return (
    <group position={gradePosition(grade)}>
      <mesh
        scale={hovered ? 1.14 : 1}
        onClick={(event) => {
          event.stopPropagation();
          if (event.delta <= 3) onSelect(grade);
        }}
        onPointerOver={(event) => {
          event.stopPropagation();
          setHovered(true);
          document.body.style.cursor = "pointer";
        }}
        onPointerOut={() => {
          setHovered(false);
          document.body.style.cursor = "";
        }}
      >
        <octahedronGeometry args={[active ? 0.42 : 0.29, 0]} />
        <meshStandardMaterial color={color} emissive={color} emissiveIntensity={active ? 1.3 : hovered ? 0.9 : 0.45} transparent opacity={active ? 1 : hovered ? 0.9 : 0.7} />
      </mesh>
      <Html center distanceFactor={11} position={[0.72, 0, 0]} zIndexRange={[5, 0]}>
        <button className={`grade-label${active ? " is-active" : ""}`} type="button" aria-label={`切换到${GRADE_NAMES[grade - 1]}`} onClick={() => onSelect(grade)}>{GRADE_NAMES[grade - 1]}</button>
      </Html>
    </group>
  );
}

const Scene = memo(function Scene({ points, subject, activeGrade, selectedId, onSelect, onGradeSelect, resetSignal, verticalOffset }: SceneProps) {
  const positioned = useMemo<PositionedPoint[]>(() => {
    // 先统计每个年级容量，再为同年级节点分配稳定的环内索引。
    const totals = new Map<number, number>();
    const indexes = new Map<number, number>();
    for (const point of points) totals.set(point.grade, (totals.get(point.grade) ?? 0) + 1);
    return points.map((point) => {
      const index = indexes.get(point.grade) ?? 0;
      indexes.set(point.grade, index + 1);
      return { ...point, position: pointPosition(point.grade, index, totals.get(point.grade) ?? 1) };
    });
  }, [points]);
  const gradeLinks = useMemo(() => Array.from({ length: 8 }, (_, index) => [gradePosition(index + 1), gradePosition(index + 2)] as [[number, number, number], [number, number, number]]), []);

  return (
    <>
      <color attach="background" args={["#07111d"]} />
      <fog attach="fog" args={["#07111d", 13, 34]} />
      <ambientLight intensity={0.65} />
      <pointLight position={[8, 8, 10]} intensity={60} color={subject.color} />
      <Stars radius={38} depth={24} count={600} factor={2.2} saturation={0.15} fade speed={0.35} />
      <group position={[0, verticalOffset, 0]}>
        {gradeLinks.map((link, index) => <Line key={`spine-${index}`} points={link} color={subject.color} lineWidth={0.75} transparent opacity={0.32} />)}
        {Array.from({ length: 9 }, (_, index) => {
          const grade = index + 1;
          return <GradeNode key={grade} grade={grade} color={subject.color} active={grade === activeGrade} onSelect={onGradeSelect} />;
        })}
        {positioned.map((point) => {
          const anchor = gradePosition(point.grade);
          return <Line key={`link-${point.id}`} points={[anchor, point.position]} color={subject.color} lineWidth={point.grade === activeGrade ? 0.85 : 0.45} transparent opacity={point.grade === activeGrade ? 0.52 : 0.15} />;
        })}
        {positioned.map((point) => <KnowledgeNode key={point.id} point={point} color={subject.color} selected={point.id === selectedId} active={point.grade === activeGrade} onSelect={onSelect} />)}
      </group>
      <CameraControls resetSignal={resetSignal} />
    </>
  );
});

export default function KnowledgeGraph(props: GraphProps) {
  // 移动端滑块移动整个场景组，不改变用户已经旋转过的相机姿态。
  const [verticalPosition, setVerticalPosition] = useState(0);

  useEffect(() => {
    setVerticalPosition(0);
  }, [props.resetSignal]);

  return (
    <div className="graph-canvas-shell">
      <Canvas camera={{ position: INITIAL_CAMERA_POSITION.toArray(), fov: 50 }} dpr={[1, 1.7]} gl={{ antialias: true, alpha: false, powerPreference: "high-performance" }}>
        <Scene {...props} verticalOffset={-verticalPosition} />
      </Canvas>
      <div className="graph-vertical-slider" role="group" aria-label="上下查看年级">
        <button type="button" aria-label="向上查看高年级" onClick={() => setVerticalPosition((value) => Math.min(5.5, value + 1.1))}>高</button>
        <input
          type="range"
          min={-5.5}
          max={5.5}
          step={0.1}
          value={verticalPosition}
          onChange={(event) => setVerticalPosition(Number(event.target.value))}
          aria-label="上下滑动查看年级"
          aria-valuetext={verticalPosition > 0.2 ? "查看高年级区域" : verticalPosition < -0.2 ? "查看低年级区域" : "查看全部年级"}
        />
        <button type="button" aria-label="向下查看低年级" onClick={() => setVerticalPosition((value) => Math.max(-5.5, value - 1.1))}>低</button>
      </div>
    </div>
  );
}
