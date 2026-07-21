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
  expandedGrades: ReadonlySet<number>;
  selectedId: string | null;
  onSelect: (id: string) => void;
  onGradeSelect: (grade: number) => void;
  resetSignal: number;
}

interface SceneProps extends GraphProps {
  expandedCategoryIds: ReadonlySet<string>;
  mobileMode: boolean;
  onCategoryToggle: (categoryId: string) => void;
  verticalOffset: number;
}

interface PositionedPoint extends KnowledgePoint {
  categoryId: string;
  position: [number, number, number];
}

interface PositionedCategory {
  id: string;
  grade: number;
  title: string;
  pointCount: number;
  position: [number, number, number];
}

const GRADE_GAP = 1.82;
const MOBILE_VISIBLE_POINT_LIMIT = 24;

function gradePosition(grade: number): [number, number, number] {
  return [0, (grade - 5) * GRADE_GAP, 0];
}

function pointCategoryTitle(point: KnowledgePoint): string {
  return point.prerequisites.find((item) => item.trim())?.trim() || "基础知识";
}

function categoryId(subjectId: string, grade: number, title: string): string {
  return `${subjectId}:${grade}:${title}`;
}

function categoryPosition(grade: number, index: number, total: number, expandedCount: number, mobileMode: boolean): [number, number, number] {
  const baseY = gradePosition(grade)[1];
  const angle = grade * 0.72 + (index / Math.max(total, 1)) * Math.PI * 2;
  // 分类越多、同时展开的分支越多，整圈分类节点越向外扩；移动端采用更紧凑的安全系数。
  const categoryPressure = Math.max(0, total - 3) * (mobileMode ? 0.1 : 0.17);
  const expansionPressure = Math.max(0, expandedCount - 1) * (mobileMode ? 0.08 : 0.2);
  const radius = (mobileMode ? 1.78 : 2.02)
    + Math.min(mobileMode ? 0.35 : 0.68, categoryPressure)
    + Math.min(mobileMode ? 0.16 : 0.5, expansionPressure);
  const depthOffset = Math.sin(angle * 2 + grade * 0.31) * (mobileMode ? 0.16 : 0.32);
  return [Math.cos(angle) * radius, baseY + depthOffset, Math.sin(angle) * radius];
}

function childPointPosition(category: PositionedCategory, index: number, total: number, mobileMode: boolean): [number, number, number] {
  // 知识点以分类节点为圆心向外扇形展开，避免重新退化为围绕年级的一整圈平铺。
  const ringCapacity = total >= 12 ? 6 : total >= 6 ? 5 : Math.max(total, 1);
  const ring = Math.floor(index / ringCapacity);
  const ringIndex = index % ringCapacity;
  const ringSize = Math.max(1, Math.min(ringCapacity, total - ring * ringCapacity));
  const outwardAngle = Math.atan2(category.position[2], category.position[0]);
  const angularSpread = mobileMode ? 1.78 : 2.12;
  const spread = ringSize === 1 ? 0 : (ringIndex / (ringSize - 1) - 0.5) * angularSpread;
  const angle = outwardAngle + spread + ring * 0.09;
  // 密集分类会增大首环半径并减少单环容量，确保相邻球体之间保留可点击空隙。
  const densityBoost = Math.min(mobileMode ? 0.28 : 0.38, Math.max(0, total - 6) * 0.025);
  const radius = (mobileMode ? 1 : 1.12) + densityBoost + ring * (mobileMode ? 0.58 : 0.72);
  const ringCount = Math.ceil(total / ringCapacity);
  const verticalLayer = (ring - (ringCount - 1) / 2) * (mobileMode ? 0.22 : 0.32);
  const alternatingOffset = (ringIndex % 2 === 0 ? -1 : 1) * (mobileMode ? 0.08 : 0.12);
  return [
    category.position[0] + Math.cos(angle) * radius,
    category.position[1] + verticalLayer + alternatingOffset,
    category.position[2] + Math.sin(angle) * radius,
  ];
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
  const [hovered, setHovered] = useState(false);
  useFrame((state) => {
    // 逐帧脉冲直接修改 Three.js mesh，避免每帧触发 React 状态更新。
    if (!mesh.current) return;
    const pulse = selected ? 1.15 + Math.sin(state.clock.elapsedTime * 3) * 0.08 : 1;
    mesh.current.scale.lerp(new THREE.Vector3(pulse, pulse, pulse), 0.12);
  });
  return (
    <group position={point.position}>
      <mesh
        ref={mesh}
        onClick={(event) => { event.stopPropagation(); onSelect(point.id); }}
        onPointerOver={(event) => { event.stopPropagation(); setHovered(true); }}
        onPointerOut={() => setHovered(false)}
      >
        <sphereGeometry args={[selected ? 0.34 : 0.22, 20, 20]} />
        <meshStandardMaterial color={color} emissive={color} emissiveIntensity={selected ? 1.8 : active || hovered ? 0.8 : 0.28} roughness={0.3} transparent opacity={active || hovered ? 1 : 0.55} />
      </mesh>
      {(selected || hovered) ? (
        <Html center distanceFactor={10} zIndexRange={[5, 0]} style={{ pointerEvents: "none" }}>
          <span className={`node-label${selected ? " is-selected" : ""}`}>{point.title}</span>
        </Html>
      ) : null}
    </group>
  );
}

function GradeNode({ grade, color, active, expanded, onSelect }: { grade: number; color: string; active: boolean; expanded: boolean; onSelect: (grade: number) => void }) {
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
        <octahedronGeometry args={[active ? 0.42 : expanded ? 0.35 : 0.29, 0]} />
        <meshStandardMaterial color={color} emissive={color} emissiveIntensity={active ? 1.3 : expanded ? 0.85 : hovered ? 0.9 : 0.45} transparent opacity={active ? 1 : expanded || hovered ? 0.9 : 0.7} />
      </mesh>
      <Html center distanceFactor={11} position={[0.72, 0, 0]} zIndexRange={[5, 0]}>
        <button
          className={`grade-label${active ? " is-active" : ""}${expanded ? " is-expanded" : ""}`}
          type="button"
          aria-label={`${active ? expanded ? "收起" : "展开" : expanded ? "切换到" : "展开并切换到"}${GRADE_NAMES[grade - 1]}`}
          aria-expanded={expanded}
          aria-pressed={active}
          onClick={() => onSelect(grade)}
        >
          {GRADE_NAMES[grade - 1]}
          <span className="grade-label-state" aria-hidden="true">{expanded ? "−" : "+"}</span>
        </button>
      </Html>
    </group>
  );
}

function CategoryNode({ category, color, active, expanded, onToggle }: { category: PositionedCategory; color: string; active: boolean; expanded: boolean; onToggle: (categoryId: string) => void }) {
  const [hovered, setHovered] = useState(false);
  const horizontalLength = Math.hypot(category.position[0], category.position[2]) || 1;
  const labelOffset: [number, number, number] = [
    category.position[0] / horizontalLength * 0.42,
    0,
    category.position[2] / horizontalLength * 0.42,
  ];

  return (
    <group position={category.position}>
      <mesh
        scale={hovered ? 1.12 : 1}
        onClick={(event) => {
          event.stopPropagation();
          if (event.delta <= 3) onToggle(category.id);
        }}
        onPointerOver={(event) => { event.stopPropagation(); setHovered(true); }}
        onPointerOut={() => setHovered(false)}
      >
        <icosahedronGeometry args={[expanded ? 0.28 : 0.22, 0]} />
        <meshStandardMaterial color={color} emissive={color} emissiveIntensity={expanded ? 1.05 : active || hovered ? 0.7 : 0.38} roughness={0.42} transparent opacity={active || expanded || hovered ? 0.96 : 0.68} />
      </mesh>
      <Html center distanceFactor={10.5} position={labelOffset} zIndexRange={[5, 0]}>
        <button
          className={`category-label${active ? " is-active" : ""}${expanded ? " is-expanded" : ""}`}
          type="button"
          aria-label={`${expanded ? "收起" : "展开"}${category.title}分类，共${category.pointCount}个知识点`}
          aria-expanded={expanded}
          onClick={() => onToggle(category.id)}
        >
          {category.title}
          <small>{category.pointCount}</small>
          <span aria-hidden="true">{expanded ? "−" : "+"}</span>
        </button>
      </Html>
    </group>
  );
}

const Scene = memo(function Scene({ points, subject, activeGrade, expandedGrades, expandedCategoryIds, mobileMode, selectedId, onSelect, onGradeSelect, onCategoryToggle, resetSignal, verticalOffset }: SceneProps) {
  const hierarchy = useMemo(() => {
    const groupedByGrade = new Map<number, Map<string, KnowledgePoint[]>>();
    for (const point of points) {
      if (!expandedGrades.has(point.grade)) continue;
      const title = pointCategoryTitle(point);
      const gradeGroups = groupedByGrade.get(point.grade) ?? new Map<string, KnowledgePoint[]>();
      const categoryPoints = gradeGroups.get(title) ?? [];
      categoryPoints.push(point);
      gradeGroups.set(title, categoryPoints);
      groupedByGrade.set(point.grade, gradeGroups);
    }

    const categories: PositionedCategory[] = [];
    const positionedPoints: PositionedPoint[] = [];
    let remainingMobilePoints = MOBILE_VISIBLE_POINT_LIMIT;
    // 当前年级优先获得移动端预算，避免同时展开多个年级后当前上下文反而不可见。
    const grades = [...groupedByGrade.keys()].sort((left, right) => left === activeGrade ? -1 : right === activeGrade ? 1 : left - right);

    for (const grade of grades) {
      const groups = groupedByGrade.get(grade);
      if (!groups) continue;
      const entries = [...groups.entries()];
      const expandedCount = entries.reduce((count, [title]) => count + Number(expandedCategoryIds.has(categoryId(subject.id, grade, title))), 0);
      entries.forEach(([title, categoryPoints], categoryIndex) => {
        const category: PositionedCategory = {
          id: categoryId(subject.id, grade, title),
          grade,
          title,
          pointCount: categoryPoints.length,
          position: categoryPosition(grade, categoryIndex, entries.length, expandedCount, mobileMode),
        };
        categories.push(category);
        if (!expandedCategoryIds.has(category.id)) return;

        const visiblePoints = mobileMode ? categoryPoints.slice(0, remainingMobilePoints) : categoryPoints;
        remainingMobilePoints -= visiblePoints.length;
        visiblePoints.forEach((point, pointIndex) => {
          positionedPoints.push({
            ...point,
            categoryId: category.id,
            position: childPointPosition(category, pointIndex, visiblePoints.length, mobileMode),
          });
        });
      });
    }

    return { categories, points: positionedPoints };
  }, [activeGrade, expandedCategoryIds, expandedGrades, mobileMode, points, subject.id]);
  const categoryById = useMemo(() => new Map(hierarchy.categories.map((category) => [category.id, category])), [hierarchy.categories]);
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
          return <GradeNode key={grade} grade={grade} color={subject.color} active={grade === activeGrade} expanded={expandedGrades.has(grade)} onSelect={onGradeSelect} />;
        })}
        {hierarchy.categories.map((category) => {
          const active = category.grade === activeGrade;
          return <Line key={`category-link-${category.id}`} points={[gradePosition(category.grade), category.position]} color={subject.color} lineWidth={active ? 0.9 : 0.55} transparent opacity={active ? 0.48 : 0.2} />;
        })}
        {hierarchy.categories.map((category) => <CategoryNode key={category.id} category={category} color={subject.color} active={category.grade === activeGrade} expanded={expandedCategoryIds.has(category.id)} onToggle={onCategoryToggle} />)}
        {hierarchy.points.map((point) => {
          const category = categoryById.get(point.categoryId);
          if (!category) return null;
          const active = point.grade === activeGrade;
          return <Line key={`link-${point.id}`} points={[category.position, point.position]} color={subject.color} lineWidth={active ? 0.8 : 0.45} transparent opacity={active ? 0.46 : 0.16} />;
        })}
        {hierarchy.points.map((point) => <KnowledgeNode key={point.id} point={point} color={subject.color} selected={point.id === selectedId} active={point.grade === activeGrade} onSelect={onSelect} />)}
      </group>
      <CameraControls resetSignal={resetSignal} />
    </>
  );
});

export default function KnowledgeGraph(props: GraphProps) {
  // 移动端滑块移动整个场景组，不改变用户已经旋转过的相机姿态。
  const [verticalPosition, setVerticalPosition] = useState(0);
  const [mobileMode, setMobileMode] = useState(false);
  const [expandedCategoryIds, setExpandedCategoryIds] = useState<Set<string>>(() => new Set());

  const validCategoryIds = useMemo(() => new Set(
    props.points
      .filter((point) => props.expandedGrades.has(point.grade))
      .map((point) => categoryId(props.subject.id, point.grade, pointCategoryTitle(point))),
  ), [props.expandedGrades, props.points, props.subject.id]);

  useEffect(() => {
    setVerticalPosition(0);
  }, [props.resetSignal]);

  useEffect(() => {
    const media = window.matchMedia("(max-width: 780px)");
    const updateMode = () => setMobileMode(media.matches);
    updateMode();
    media.addEventListener("change", updateMode);
    return () => media.removeEventListener("change", updateMode);
  }, []);

  useEffect(() => {
    setExpandedCategoryIds((current) => {
      // 收起年级或切换学科后丢弃对应分类状态，使再次展开时仍从清晰的分类层开始。
      const next = new Set([...current].filter((id) => validCategoryIds.has(id)));
      if (mobileMode && next.size > 1) {
        const latest = [...next].at(-1);
        return latest ? new Set([latest]) : new Set();
      }
      if (next.size === current.size && [...next].every((id) => current.has(id))) return current;
      return next;
    });
  }, [mobileMode, validCategoryIds]);

  const toggleCategory = (id: string) => {
    setExpandedCategoryIds((current) => {
      if (current.has(id)) {
        const next = new Set(current);
        next.delete(id);
        return next;
      }
      // 移动端只保留最近打开的一个分类；桌面端允许自由组合多个分类。
      if (mobileMode) return new Set([id]);
      const next = new Set(current);
      next.add(id);
      return next;
    });
  };

  return (
    <div className="graph-canvas-shell">
      <Canvas camera={{ position: INITIAL_CAMERA_POSITION.toArray(), fov: 50 }} dpr={[1, 1.7]} gl={{ antialias: true, alpha: false, powerPreference: "high-performance" }}>
        <Scene {...props} expandedCategoryIds={expandedCategoryIds} mobileMode={mobileMode} onCategoryToggle={toggleCategory} verticalOffset={-verticalPosition} />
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
