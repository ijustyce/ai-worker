import { MarkerType, type Edge, type Node, type Viewport } from '@xyflow/react'
import type { FlowGraphPayload } from '@/api/flows'

/** Optional node types, mirroring kityminder-case's 模块 / 用例 / 步骤. */
export type FlowNodeKind = 'module' | 'case' | 'step'

/** Execution result of a case, mirroring kityminder-case's result command. */
export type NodeResult = 0 | 1 | 2 | 3

export type FlowNodeData = Record<string, unknown> & {
  label: string
  /** Optional; null = neutral node. */
  kind: FlowNodeKind | null
  result: NodeResult
  /** Set by the layout pass. */
  dir?: number
  branch?: number
  hasChildren?: boolean
  collapsed?: boolean
}

export type FlowNode = Node<FlowNodeData, 'minder'>

export type FlowGraph = { nodes: FlowNode[]; edges: Edge[] }

export const DEFAULT_EDGE_OPTIONS = {
  markerEnd: { type: MarkerType.ArrowClosed },
}

/**
 * 默认视口缩放：等于从 React Flow 默认最大缩放（2）连续点击 4 次缩小按钮后的
 * 缩放比例（每次缩小 ×5/6）。
 */
export const DEFAULT_VIEW_ZOOM = 2 * (5 / 6) ** 4

/** Horizontal gap between tree levels (node width + breathing room). */
export const H_GAP = 280
/** Vertical gap between sibling leaves in the tidy layout. */
export const V_GAP = 72

/** Colors for node kinds, echoing kityminder-case's palette. */
export const KIND_STYLES: Record<FlowNodeKind, { node: string; text: string }> =
  {
    module: {
      node: 'border-sky-500 bg-sky-50 dark:border-sky-400 dark:bg-sky-950',
      text: 'text-sky-800 dark:text-sky-200',
    },
    case: {
      node: 'border-indigo-500 bg-indigo-50 dark:border-indigo-400 dark:bg-indigo-950',
      text: 'text-indigo-800 dark:text-indigo-200',
    },
    step: {
      node: 'border-slate-400 bg-card dark:border-slate-500',
      text: 'text-foreground',
    },
  }

export function createId(): string {
  return crypto.randomUUID()
}

/** 将后端返回的画布内容解析为 React Flow 节点/边。 */
export function parseGraph(
  payload: FlowGraphPayload | null | undefined
): FlowGraph {
  return {
    nodes: (payload?.nodes ?? []) as FlowNode[],
    edges: (payload?.edges ?? []) as Edge[],
  }
}

/** 序列化画布内容用于持久化，剔除 React Flow 运行时附加字段。 */
export function serializeGraph({ nodes, edges }: FlowGraph): FlowGraphPayload {
  return {
    nodes: nodes.map(({ measured, selected, dragging, ...node }) => node),
    edges: edges.map(({ selected, ...edge }) => edge),
  }
}

/** 新建流程图时的初始画布：自动创建一个待命名的根节点。 */
export function createRootGraph(label: string): FlowGraph {
  return {
    nodes: [
      {
        id: createId(),
        type: 'minder',
        position: { x: 0, y: 0 },
        data: { label, kind: null, result: 0, dir: 0 },
        selected: true,
      },
    ],
    edges: [],
  }
}

const VIEWPORT_KEY_PREFIX = 'flowchart:viewport:'

/** 读取指定流程图上次离开时的视口（缩放/平移）；无记录或数据异常时返回 null。 */
export function loadViewport(flowId: number): Viewport | null {
  try {
    const raw = localStorage.getItem(`${VIEWPORT_KEY_PREFIX}${flowId}`)
    if (!raw) return null
    const parsed: unknown = JSON.parse(raw)
    if (
      typeof parsed !== 'object' ||
      parsed === null ||
      typeof (parsed as Viewport).x !== 'number' ||
      typeof (parsed as Viewport).y !== 'number' ||
      typeof (parsed as Viewport).zoom !== 'number'
    ) {
      return null
    }
    return parsed as Viewport
  } catch {
    return null
  }
}

/** 保存视口（缩放与平移位置），供下次打开时恢复。 */
export function saveViewport(flowId: number, viewport: Viewport): void {
  try {
    localStorage.setItem(
      `${VIEWPORT_KEY_PREFIX}${flowId}`,
      JSON.stringify(viewport)
    )
  } catch {
    // localStorage 不可用（隐私模式、配额等）时忽略。
  }
}
