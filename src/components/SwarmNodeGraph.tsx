import React, { useEffect, useRef, useState, useMemo } from 'react';
import * as d3 from 'd3';
import { Plan, SubTask, WorkerState } from '../types';

interface SwarmNodeGraphProps {
  plan: Plan;
  workers: WorkerState[];
  onNodeClick: (workerId: string) => void;
}

export default function SwarmNodeGraph({ plan, workers, onNodeClick }: SwarmNodeGraphProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [dimensions, setDimensions] = useState({ width: 800, height: 600 });
  const [nodes, setNodes] = useState<any[]>([]);
  const [links, setLinks] = useState<any[]>([]);

  // Calculate dimensions on mount and resize
  useEffect(() => {
    const updateDimensions = () => {
      if (containerRef.current) {
        setDimensions({
          width: containerRef.current.clientWidth,
          height: containerRef.current.clientHeight,
        });
      }
    };
    
    updateDimensions();
    window.addEventListener('resize', updateDimensions);
    return () => window.removeEventListener('resize', updateDimensions);
  }, []);

  // Run D3 simulation
  useEffect(() => {
    if (dimensions.width === 0 || dimensions.height === 0) return;

    // Create the central orchestrator node
    const orchestratorNode = {
      id: 'orchestrator',
      type: 'orchestrator',
      x: dimensions.width / 2,
      y: dimensions.height / 2,
    };

    // Create worker nodes
    const workerNodes = plan.sub_tasks.map(t => {
      const state = workers.find(w => w.id === t.id);
      return {
        id: t.id,
        type: 'worker',
        role: t.worker_role,
        status: state?.status || 'pending',
      };
    });

    const graphNodes = [orchestratorNode, ...workerNodes];

    // Connect orchestrator to all workers
    const graphLinks = workerNodes.map(w => ({
      source: 'orchestrator',
      target: w.id,
    }));

    // Setup simulation
    const simulation = d3.forceSimulation(graphNodes as any)
      .force('link', d3.forceLink(graphLinks).id((d: any) => d.id).distance(150))
      .force('charge', d3.forceManyBody().strength(-300))
      .force('center', d3.forceCenter(dimensions.width / 2, dimensions.height / 2))
      .force('collide', d3.forceCollide().radius(40))
      .on('tick', () => {
        setNodes([...graphNodes]);
        setLinks([...graphLinks]);
      });

    return () => {
      simulation.stop();
    };
  }, [plan, dimensions.width, dimensions.height]); // Re-run if plan or dimensions change

  // Update node statuses without restarting simulation completely, 
  // but since we want to be reactive, we can just map the current status onto the simulated nodes during render.
  
  const renderNodes = useMemo(() => {
    return nodes.map(node => {
      // Find current state for worker nodes to keep status fresh without restarting simulation
      let currentStatus = node.status;
      if (node.type === 'worker') {
         const w = workers.find(w => w.id === node.id);
         if (w) currentStatus = w.status;
      }

      const isOrch = node.type === 'orchestrator';
      
      let fillColor = '#27272a'; // zinc-800
      let strokeColor = '#3f3f46'; // zinc-700
      let animateClass = '';
      let radius = isOrch ? 30 : 20;

      if (isOrch) {
        fillColor = '#18181b'; // zinc-950
        strokeColor = '#a855f7'; // purple-500
      } else {
        switch (currentStatus) {
          case 'running':
            fillColor = '#1e3a8a'; // blue-900
            strokeColor = '#3b82f6'; // blue-500
            animateClass = 'animate-pulse';
            break;
          case 'resolved':
            fillColor = '#064e3b'; // emerald-900
            strokeColor = '#10b981'; // emerald-500
            break;
          case 'failed':
          case 'budget_exceeded':
            fillColor = '#7f1d1d'; // red-900
            strokeColor = '#ef4444'; // red-500
            break;
          case 'cancelled':
            fillColor = '#27272a'; // zinc-800
            strokeColor = '#3f3f46'; // zinc-700
            break;
          default: // pending
            fillColor = '#18181b'; // zinc-950
            strokeColor = '#3f3f46'; // zinc-700
            break;
        }
      }

      return (
        <g 
          key={node.id} 
          transform={`translate(${node.x || 0},${node.y || 0})`}
          onClick={() => !isOrch && onNodeClick(node.id)}
          className={isOrch ? '' : 'cursor-pointer transition-transform hover:scale-110'}
        >
          <circle 
            r={radius} 
            fill={fillColor} 
            stroke={strokeColor} 
            strokeWidth={2}
            className={animateClass}
          />
          {isOrch ? (
            <text textAnchor="middle" dy=".3em" fill="#e4e4e7" fontSize="12" fontWeight="bold">L0</text>
          ) : (
            <text textAnchor="middle" dy=".3em" fill="#a1a1aa" fontSize="10" className="pointer-events-none">
              {node.id.split('_')[1]}
            </text>
          )}
        </g>
      );
    });
  }, [nodes, workers, onNodeClick]);

  const renderLinks = useMemo(() => {
    return links.map((link, i) => {
      // Get current status of target worker to color the link
      let strokeColor = '#3f3f46'; // zinc-700
      let strokeWidth = 1;
      let strokeDasharray = "none";
      let animateClass = "";
      
      const targetWorker = workers.find(w => w.id === link.target.id);
      if (targetWorker) {
        if (targetWorker.status === 'running') {
          strokeColor = '#3b82f6'; // blue-500
          strokeWidth = 2;
          strokeDasharray = "5,5";
          animateClass = "animate-pulse";
        } else if (targetWorker.status === 'resolved') {
          strokeColor = '#10b981'; // emerald-500
        } else if (targetWorker.status === 'failed' || targetWorker.status === 'budget_exceeded') {
          strokeColor = '#ef4444'; // red-500
        }
      }

      return (
        <line
          key={`link-${i}`}
          x1={link.source.x || 0}
          y1={link.source.y || 0}
          x2={link.target.x || 0}
          y2={link.target.y || 0}
          stroke={strokeColor}
          strokeWidth={strokeWidth}
          strokeDasharray={strokeDasharray}
          className={`transition-colors duration-500 ${animateClass}`}
        />
      );
    });
  }, [links, workers]);

  return (
    <div ref={containerRef} className="w-full h-full bg-zinc-950/50 rounded-xl border border-zinc-800/50 overflow-hidden relative">
      <svg width="100%" height="100%">
        <g>
          {renderLinks}
          {renderNodes}
        </g>
      </svg>
      <div className="absolute top-4 left-4 bg-zinc-900/80 backdrop-blur-sm p-3 rounded-lg border border-zinc-800 text-xs text-zinc-400 space-y-2 pointer-events-none">
        <div className="flex items-center gap-2"><div className="w-3 h-3 rounded-full border-2 border-purple-500 bg-zinc-950"></div> Orchestrator (L0)</div>
        <div className="flex items-center gap-2"><div className="w-3 h-3 rounded-full border-2 border-zinc-700 bg-zinc-950"></div> Pending</div>
        <div className="flex items-center gap-2"><div className="w-3 h-3 rounded-full border-2 border-blue-500 bg-blue-900"></div> Running</div>
        <div className="flex items-center gap-2"><div className="w-3 h-3 rounded-full border-2 border-emerald-500 bg-emerald-900"></div> Resolved</div>
        <div className="flex items-center gap-2"><div className="w-3 h-3 rounded-full border-2 border-red-500 bg-red-900"></div> Failed</div>
      </div>
    </div>
  );
}
