'use client';

import React, { useRef, useMemo, useState } from 'react';
import * as THREE from 'three';
import { useFrame } from '@react-three/fiber';
import { OrbitControls, Html } from '@react-three/drei';
import SceneCanvas from '../three/SceneCanvas';
import { Department, Team } from '../../lib/organizationApi';
import { Building2, Users, Plus, Eye } from 'lucide-react';

interface Organization3DGraphProps {
  organizationName?: string;
  departments: Department[];
  teams: Team[];
  onSelectDepartment?: (dept: Department) => void;
  onSelectTeam?: (team: Team) => void;
  onCreateDepartment?: () => void;
}

interface NodeData {
  id: string;
  name: string;
  type: 'org' | 'dept' | 'team';
  pos: [number, number, number];
  color: string;
  originalData?: Department | Team;
}

function GraphScene({
  organizationName = 'FieldPulse Inc.',
  departments,
  teams,
  onSelectDepartment,
  onSelectTeam,
}: Organization3DGraphProps) {
  const [hoveredNodeId, setHoveredNodeId] = useState<string | null>(null);

  // Layout 3D nodes
  const { nodes, links } = useMemo(() => {
    const nodeList: NodeData[] = [];
    const linkList: Array<[[number, number, number], [number, number, number], string]> = [];

    // Root Org Node
    const rootPos: [number, number, number] = [0, 0, 0];
    nodeList.push({
      id: 'root-org',
      name: organizationName,
      type: 'org',
      pos: rootPos,
      color: '#fa5d19',
    });

    // Departments in orbit around root
    const deptRadius = 3.6;
    departments.forEach((dept, deptIdx) => {
      const angle = (deptIdx / Math.max(1, departments.length)) * Math.PI * 2;
      const dx = Math.cos(angle) * deptRadius;
      const dz = Math.sin(angle) * deptRadius;
      const dy = (Math.sin(deptIdx * 1.5) * 0.8);
      const deptPos: [number, number, number] = [dx, dy, dz];

      nodeList.push({
        id: `dept-${dept.id}`,
        name: dept.name,
        type: 'dept',
        pos: deptPos,
        color: '#38bdf8',
        originalData: dept,
      });

      // Link Root -> Dept
      linkList.push([rootPos, deptPos, '#fa5d19']);

      // Teams under this department
      const deptTeams = teams.filter((t) => t.departmentId === dept.id);
      const teamRadius = 1.6;
      deptTeams.forEach((team, teamIdx) => {
        const teamAngle = angle - 0.5 + (teamIdx / Math.max(1, deptTeams.length)) * 1.0;
        const tx = dx + Math.cos(teamAngle) * teamRadius;
        const tz = dz + Math.sin(teamAngle) * teamRadius;
        const ty = dy + (teamIdx % 2 === 0 ? 0.6 : -0.6);
        const teamPos: [number, number, number] = [tx, ty, tz];

        nodeList.push({
          id: `team-${team.id}`,
          name: team.name,
          type: 'team',
          pos: teamPos,
          color: '#22c55e',
          originalData: team,
        });

        // Link Dept -> Team
        linkList.push([deptPos, teamPos, '#38bdf8']);
      });
    });

    return { nodes: nodeList, links: linkList };
  }, [organizationName, departments, teams]);

  return (
    <>
      <OrbitControls
        enableDamping
        dampingFactor={0.08}
        minDistance={3.5}
        maxDistance={18}
        autoRotate={false}
      />

      <ambientLight intensity={0.6} />
      <pointLight position={[0, 8, 4]} intensity={1.5} color="#ffffff" />
      <pointLight position={[0, -6, 2]} intensity={0.8} color="#fa5d19" />

      {/* Connection Links */}
      {links.map((link, idx) => {
        const pts = [new THREE.Vector3(...link[0]), new THREE.Vector3(...link[1])];
        const geo = new THREE.BufferGeometry().setFromPoints(pts);
        const ThreeLine = 'line' as any;
        return (
          <ThreeLine key={`link-${idx}`} geometry={geo}>
            <lineBasicMaterial
              color={link[2]}
              transparent
              opacity={0.4}
              linewidth={1}
            />
          </ThreeLine>
        );
      })}


      {/* Nodes */}
      {nodes.map((node) => {
        const isHovered = hoveredNodeId === node.id;
        const radius = node.type === 'org' ? 0.42 : node.type === 'dept' ? 0.32 : 0.22;

        return (
          <group key={node.id} position={node.pos}>
            {/* Glowing sphere */}
            <mesh
              onPointerOver={(e) => {
                e.stopPropagation();
                setHoveredNodeId(node.id);
              }}
              onPointerOut={() => setHoveredNodeId(null)}
              onClick={(e) => {
                e.stopPropagation();
                if (node.type === 'dept' && onSelectDepartment && node.originalData) {
                  onSelectDepartment(node.originalData as Department);
                } else if (node.type === 'team' && onSelectTeam && node.originalData) {
                  onSelectTeam(node.originalData as Team);
                }
              }}
            >
              <sphereGeometry args={[radius * (isHovered ? 1.25 : 1), 24, 24]} />
              <meshStandardMaterial
                color={node.color}
                emissive={node.color}
                emissiveIntensity={isHovered ? 0.8 : 0.35}
                roughness={0.2}
                metalness={0.8}
              />
            </mesh>

            {/* Orbiting halo ring */}
            <mesh rotation={[Math.PI / 2, 0, 0]}>
              <ringGeometry args={[radius * 1.35, radius * 1.45, 32]} />
              <meshBasicMaterial
                color={node.color}
                side={THREE.DoubleSide}
                transparent
                opacity={isHovered ? 0.8 : 0.25}
              />
            </mesh>

            {/* HTML Billboard Tag */}
            <Html
              position={[0, radius + 0.35, 0]}
              center
              distanceFactor={10}
              className="pointer-events-none select-none"
            >
              <div
                className={`px-2 py-0.8 rounded-lg text-xs font-mono whitespace-nowrap transition-all duration-200 backdrop-blur-md flex items-center gap-1.5 border shadow-lg ${
                  node.type === 'org'
                    ? 'bg-orange-950/90 text-orange-200 border-orange-500/60 font-bold'
                    : node.type === 'dept'
                    ? 'bg-sky-950/90 text-sky-200 border-sky-500/60 font-semibold'
                    : 'bg-emerald-950/90 text-emerald-200 border-emerald-500/50 text-[11px]'
                } ${isHovered ? 'scale-115 ring-2 ring-white/50' : 'opacity-85'}`}
              >
                {node.type === 'org' && <Building2 size={12} className="text-orange-400" />}
                {node.type === 'dept' && <Users size={12} className="text-sky-400" />}
                <span>{node.name}</span>
              </div>
            </Html>
          </group>
        );
      })}
    </>
  );
}

export default function Organization3DGraph({
  organizationName = 'FieldPulse Inc.',
  departments,
  teams,
  onSelectDepartment,
  onSelectTeam,
  onCreateDepartment,
}: Organization3DGraphProps) {
  const hasDepartments = departments.length > 0;

  return (
    <div className="relative w-full h-[520px] rounded-2xl bg-[var(--fp-bg-panel)] border border-[var(--fp-border)] overflow-hidden flex flex-col shadow-inner">
      {/* 3D Canvas */}
      <div className="w-full h-full relative">
        <SceneCanvas
          camera={{ position: [0, 5, 8.5], fov: 45 }}
          className="w-full h-full"
          enableFallbackGradient
        >
          <GraphScene
            organizationName={organizationName}
            departments={departments}
            teams={teams}
            onSelectDepartment={onSelectDepartment}
            onSelectTeam={onSelectTeam}
          />
        </SceneCanvas>

        {/* Floating Instruction & Legend */}
        <div className="absolute top-3 left-3 z-10 flex items-center gap-2 pointer-events-none">
          <div className="px-2.5 py-1 rounded-lg bg-zinc-950/80 border border-zinc-800 backdrop-blur-md text-[11px] font-mono text-zinc-400 flex items-center gap-2">
            <span className="w-2 h-2 rounded-full bg-orange-500" />
            <span>Tổ chức</span>
            <span className="w-2 h-2 rounded-full bg-sky-400 ml-1" />
            <span>Phòng ban</span>
            <span className="w-2 h-2 rounded-full bg-emerald-400 ml-1" />
            <span>Đội ngũ</span>
          </div>
        </div>

        <div className="absolute bottom-3 right-3 z-10 pointer-events-none">
          <div className="px-2.5 py-1 rounded-lg bg-zinc-950/80 border border-zinc-800 backdrop-blur-md text-[10px] font-mono text-zinc-500">
            Kéo chuột để xoay · Cuộn để thu phóng
          </div>
        </div>

        {/* Empty state overlay when no departments exist */}
        {!hasDepartments && (
          <div className="absolute inset-0 z-20 flex flex-col items-center justify-center bg-black/40 backdrop-blur-xs pointer-events-auto">
            <div className="bg-zinc-900/95 border border-zinc-700/80 rounded-2xl p-6 text-center max-w-sm shadow-2xl">
              <div className="w-12 h-12 rounded-xl bg-orange-500/15 text-orange-400 flex items-center justify-center mx-auto mb-3 border border-orange-500/30">
                <Building2 size={24} />
              </div>
              <h4 className="text-sm font-bold text-white mb-1">Chưa có phòng ban nào</h4>
              <p className="text-xs text-zinc-400 mb-4 leading-relaxed">
                Tạo phòng ban đầu tiên để kết nối mạng lưới tổ chức 3D của bạn.
              </p>
              {onCreateDepartment && (
                <button
                  type="button"
                  onClick={onCreateDepartment}
                  className="bg-[var(--fp-accent)] hover:bg-[var(--fp-accent-hover)] text-white px-4 py-2 rounded-xl text-xs font-bold uppercase tracking-wider shadow-lg transition-all flex items-center gap-2 mx-auto cursor-pointer"
                >
                  <Plus size={14} />
                  <span>Tạo Phòng Ban Đầu Tiên</span>
                </button>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
