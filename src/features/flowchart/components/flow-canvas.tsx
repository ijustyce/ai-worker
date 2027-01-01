import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useTranslation } from '@/i18n'
import {
  Background,
  BackgroundVariant,
  Controls,
  Handle,
  MarkerType,
  MiniMap,
  Panel,
  Position,
  ReactFlow,
  addEdge,
  useEdgesState,
  useNodesState,
  useReactFlow,
  type Connection,
  type Edge,
  type NodeProps,
  type Viewport,
} from '@xyflow/react'
import '@xyflow/react/style.css'
import {
  CircleCheck,
  CircleSlash,
  CircleX,
  CornerDownRight,
  Eraser,
  LayoutGrid,
  Minus,
  MoreHorizontal,
  Plus,
  Square,
  Trash2,
} from 'lucide-react'
import type { FlowGraphPayload } from '@/api/flows'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import {
  DEFAULT_EDGE_OPTIONS,
  DEFAULT_VIEW_ZOOM,
  H_GAP,
  KIND_STYLES,
  V_GAP,
  createId,
  loadViewport,
  saveViewport,
  serializeGraph,
  type FlowGraph,
  type FlowNode,
  type FlowNodeData,
  type FlowNodeKind,
  type NodeResult,
} from '../lib/flow'

const RESULT_META: Record<
  NodeResult,
  { icon: typeof CircleCheck; cls: string } | null
> = {
  0: null,
  1: { icon: CircleCheck, cls: 'text-emerald-500' },
  2: { icon: CircleX, cls: 'text-rose-500' },
  3: { icon: CircleSlash, cls: 'text-amber-500' },
}

const RESULT_BADGE: Record<NodeResult, string> = {
  0: '',
  1: 'bg-emerald-500',
  2: 'bg-rose-500',
  3: 'bg-amber-500',
}

/** Per-branch palette, like the colored mind-map branches in the reference. */
const BRANCH_PALETTE = [
  {
    edge: '#3b82f6',
    node: 'border-blue-500 bg-blue-50 dark:border-blue-400 dark:bg-blue-950',
    text: 'text-blue-900 dark:text-blue-200',
  },
  {
    edge: '#10b981',
    node: 'border-emerald-500 bg-emerald-50 dark:border-emerald-400 dark:bg-emerald-950',
    text: 'text-emerald-900 dark:text-emerald-200',
  },
  {
    edge: '#f59e0b',
    node: 'border-amber-500 bg-amber-50 dark:border-amber-400 dark:bg-amber-950',
    text: 'text-amber-900 dark:text-amber-200',
  },
  {
    edge: '#8b5cf6',
    node: 'border-violet-500 bg-violet-50 dark:border-violet-400 dark:bg-violet-950',
    text: 'text-violet-900 dark:text-violet-200',
  },
  {
    edge: '#f43f5e',
    node: 'border-rose-500 bg-rose-50 dark:border-rose-400 dark:bg-rose-950',
    text: 'text-rose-900 dark:text-rose-200',
  },
  {
    edge: '#06b6d4',
    node: 'border-cyan-500 bg-cyan-50 dark:border-cyan-400 dark:bg-cyan-950',
    text: 'text-cyan-900 dark:text-cyan-200',
  },
]

const NEUTRAL_STYLE = {
  node: 'border-slate-400 bg-card dark:border-slate-500',
  text: 'text-foreground',
}

const ROOT_STYLE = {
  node: 'border-blue-600 bg-blue-600 text-white dark:border-blue-500 dark:bg-blue-600',
  text: 'text-white',
}

const KIND_HEX: Record<FlowNodeKind, string> = {
  module: '#0ea5e9',
  case: '#6366f1',
  step: '#94a3b8',
}

/** Nodes hidden because an ancestor is collapsed. */
function computeHidden(nodes: FlowNode[], edges: Edge[]): Set<string> {
  const childrenOf = new Map<string, string[]>()
  for (const edge of edges) {
    const list = childrenOf.get(edge.source) ?? []
    list.push(edge.target)
    childrenOf.set(edge.source, list)
  }
  const hidden = new Set<string>()
  const collect = (id: string) => {
    for (const childId of childrenOf.get(id) ?? []) {
      if (!hidden.has(childId)) {
        hidden.add(childId)
        collect(childId)
      }
    }
  }
  for (const node of nodes) {
    if (node.data.collapsed) collect(node.id)
  }
  return hidden
}

/**
 * Two-sided tidy-tree layout (root centered, children on both sides),
 * plus per-node dir/branch/hasChildren metadata used by the renderer.
 */
function layoutTree(nodes: FlowNode[], edges: Edge[]): FlowNode[] {
  if (nodes.length === 0) return []
  const childrenOf = new Map<string, string[]>()
  for (const edge of edges) {
    const list = childrenOf.get(edge.source) ?? []
    list.push(edge.target)
    childrenOf.set(edge.source, list)
  }
  const roots = nodes.filter((n) => !edges.some((e) => e.target === n.id))
  const rootId = (roots[0] ?? nodes[0]).id
  const hidden = computeHidden(nodes, edges)

  const out = new Map<string, { x: number; y: number }>()
  const dirs = new Map<string, number>()
  const branches = new Map<string, number>()
  dirs.set(rootId, 0)
  out.set(rootId, { x: 0, y: 0 })

  const rootKids = (childrenOf.get(rootId) ?? []).filter(
    (id) => !hidden.has(id)
  )
  const sideOf = (id: string) => {
    const node = nodes.find((n) => n.id === id)
    return (node?.data.dir ?? 1) < 0 ? -1 : 1
  }
  const rightList = rootKids.filter((id) => sideOf(id) === 1)
  const leftList = rootKids.filter((id) => sideOf(id) === -1)

  let branchCursor = 0
  const placeSide = (ids: string[], dir: 1 | -1) => {
    if (ids.length === 0) return
    let cursor = 0
    const ys = new Map<string, number>()
    const place = (id: string, depth: number, branch: number): number => {
      dirs.set(id, dir)
      branches.set(id, branch)
      const kids = (childrenOf.get(id) ?? []).filter((k) => !hidden.has(k))
      let y: number
      if (kids.length === 0) {
        y = cursor
        cursor += V_GAP
      } else {
        const kidYs = kids.map((k) => place(k, depth + 1, branch))
        y = (kidYs[0] + kidYs[kidYs.length - 1]) / 2
      }
      ys.set(id, y)
      return y
    }
    for (const id of ids) place(id, 1, branchCursor++)
    // Center this side vertically around the root.
    const values = [...ys.values()]
    const mid = (Math.min(...values) + Math.max(...values)) / 2
    for (const [id, y] of ys) {
      const depth = depthOf(id)
      out.set(id, { x: dir * depth * H_GAP, y: y - mid })
    }
  }
  const depthOf = (id: string): number => {
    let depth = 1
    let current = id
    for (let guard = 0; guard < nodes.length; guard++) {
      const parent = edges.find((e) => e.target === current)?.source
      if (!parent || parent === rootId) break
      current = parent
      depth++
    }
    return depth
  }
  placeSide(rightList, 1)
  placeSide(leftList, -1)

  return nodes.map((node) => ({
    ...node,
    position: out.get(node.id) ?? node.position,
    data: {
      ...node.data,
      dir: dirs.get(node.id) ?? node.data.dir ?? 0,
      branch: branches.get(node.id) ?? node.data.branch ?? -1,
      hasChildren: (childrenOf.get(node.id) ?? []).length > 0,
    },
  }))
}

type MinderNodeProps = {
  data: FlowNode['data']
  selected?: boolean
  /** Canvas zoom; buttons counter-scale so they stay clickable. */
  zoom: number
  /** Inline rename mode: render an input instead of the label. */
  editing: boolean
  onToggle: (id: string) => void
  onAdd: (id: string) => void
  onCommitLabel: (id: string, label: string) => void
  onCancelLabel: () => void
  labelPlaceholder: string
  collapseTitle: string
  expandTitle: string
  addTitle: string
}

type NodeLabelEditorProps = {
  id: string
  initialValue: string
  textClassName: string
  labelPlaceholder: string
  onCommit: (id: string, value: string) => void
  onCancel: () => void
}

/** 节点原地编辑：支持 Shift+Enter 换行，Enter 提交，Esc 取消。 */
function NodeLabelEditor({
  id,
  initialValue,
  textClassName,
  labelPlaceholder,
  onCommit,
  onCancel,
}: NodeLabelEditorProps) {
  const [value, setValue] = useState(initialValue)
  // Escape 取消后输入框会被卸载（不触发 blur），用该标记跳过下次误判。
  const cancelRef = useRef(false)

  return (
    <>
      {/* 隐藏的文字占位保持节点宽高，输入框覆盖其上实现原地编辑。 */}
      <span
        aria-hidden
        className={`invisible line-clamp-2 font-medium break-all whitespace-pre-wrap ${textClassName}`}
      >
        {value}
      </span>
      <textarea
        autoFocus
        rows={1}
        value={value}
        onChange={(event) => setValue(event.target.value)}
        onFocus={(event) => {
          cancelRef.current = false
          event.currentTarget.select()
        }}
        onKeyDown={(event) => {
          // 阻止冒泡，避免触发画布的键盘快捷键与节点拖拽。
          event.stopPropagation()
          if (event.key === 'Enter' && !event.shiftKey) {
            event.preventDefault()
            onCommit(id, event.currentTarget.value)
          } else if (event.key === 'Escape') {
            event.preventDefault()
            cancelRef.current = true
            onCancel()
          }
        }}
        onBlur={(event) => {
          if (cancelRef.current) {
            cancelRef.current = false
            return
          }
          onCommit(id, event.currentTarget.value)
        }}
        aria-label={labelPlaceholder}
        placeholder={labelPlaceholder}
        className={`nodrag absolute inset-0 resize-none overflow-hidden rounded-lg bg-transparent px-4 py-2.5 text-center font-medium break-all whitespace-pre-wrap outline-none ${textClassName}`}
      />
    </>
  )
}

function MinderNode({
  id,
  data,
  selected,
  zoom,
  editing,
  onToggle,
  onAdd,
  onCommitLabel,
  onCancelLabel,
  labelPlaceholder,
  collapseTitle,
  expandTitle,
  addTitle,
}: MinderNodeProps & { id: string }) {
  const isRoot = (data.dir ?? 0) === 0
  const onLeftSide = (data.dir ?? 0) < 0
  const style = isRoot
    ? ROOT_STYLE
    : data.kind
      ? KIND_STYLES[data.kind]
      : data.branch !== undefined && data.branch >= 0
        ? BRANCH_PALETTE[data.branch % BRANCH_PALETTE.length]
        : NEUTRAL_STYLE
  const resultMeta = RESULT_META[data.result]
  const outwardRight = !onLeftSide
  // Keep the round buttons a constant on-screen size regardless of zoom.
  const buttonScale = Math.min(2, Math.max(1, 1 / zoom)) * 0.8
  const buttonStyle = {
    transform: `translateY(-50%) scale(${buttonScale})`,
  } as const

  return (
    <div
      className={`relative flex max-w-52 min-w-40 items-center justify-center gap-1.5 rounded-lg border-2 px-4 py-2.5 text-sm shadow-sm transition-shadow ${style.node} ${
        isRoot ? 'text-base font-semibold' : ''
      } ${selected ? 'ring-2 ring-primary ring-offset-2' : ''}`}
    >
      {/* Connection handles: target on the parent side, sources outward. */}
      <Handle
        type='target'
        id='in'
        position={onLeftSide ? Position.Right : Position.Left}
        className='!size-2 !border-2 !bg-muted-foreground/40'
      />
      {data.dir !== -1 ? (
        <Handle
          type='source'
          id='out-r'
          position={Position.Right}
          className='!size-2 !border-2 !bg-muted-foreground/40'
        />
      ) : null}
      {data.dir !== 1 ? (
        <Handle
          type='source'
          id='out-l'
          position={Position.Left}
          className='!size-2 !border-2 !bg-muted-foreground/40'
        />
      ) : null}

      {resultMeta ? (
        <span
          className={`absolute -top-1.5 -right-1.5 size-3 rounded-full border-2 border-background ${RESULT_BADGE[data.result]}`}
        />
      ) : null}
      {editing ? (
        <NodeLabelEditor
          key={id}
          id={id}
          initialValue={String(data.label ?? '')}
          textClassName={style.text}
          labelPlaceholder={labelPlaceholder}
          onCommit={onCommitLabel}
          onCancel={onCancelLabel}
        />
      ) : (
        <span
          className={`line-clamp-2 font-medium break-all whitespace-pre-wrap ${style.text}`}
        >
          {String(data.label ?? '')}
        </span>
      )}

      {/* Collapse / expand toggle for nodes with children. */}
      {data.hasChildren ? (
        <button
          type='button'
          title={data.collapsed ? expandTitle : collapseTitle}
          aria-label={data.collapsed ? expandTitle : collapseTitle}
          onClick={(event) => {
            event.stopPropagation()
            onToggle(id)
          }}
          className={`absolute top-1/2 flex size-7 items-center justify-center rounded-full border bg-background text-muted-foreground shadow-sm transition-colors hover:text-foreground ${
            outwardRight ? '-right-8' : '-left-8'
          }`}
          style={buttonStyle}
        >
          {data.collapsed ? (
            <Plus className='size-4' />
          ) : (
            <Minus className='size-4' />
          )}
        </button>
      ) : null}

      {/* Add-child affordance for the selected leaf node. */}
      {!data.hasChildren && selected ? (
        <button
          type='button'
          title={addTitle}
          aria-label={addTitle}
          onClick={(event) => {
            event.stopPropagation()
            onAdd(id)
          }}
          className={`absolute top-1/2 flex size-7 items-center justify-center rounded-full border bg-background text-muted-foreground shadow-sm transition-colors hover:text-foreground ${
            outwardRight ? '-right-8' : '-left-8'
          }`}
          style={buttonStyle}
        >
          <Plus className='size-4' />
        </button>
      ) : null}
    </div>
  )
}

type FlowCanvasProps = {
  /** 所属流程图 ID，用于持久化视口（缩放/平移位置）。 */
  flowId: number
  /** 初始画布内容（编辑页加载后端数据后传入）。 */
  initialGraph: FlowGraph
  /** 画布内容变化后（防抖）回调，用于持久化到后端。 */
  onGraphChange: (graph: FlowGraphPayload) => void
}

/**
 * Two-sided mind-map editor (kityminder-style interactions + the colored
 * branch layout of the reference screenshot), built on React Flow:
 * - Tab: append child node        - Enter: append sibling node
 * - F2 / double click: rename inline on the node
 * - Delete/Backspace: remove subtree
 * - Right click: context menu; ⊕/⊖ buttons collapse/expand subtrees
 * - Optional node type and execution result per node
 * - Viewport (zoom/pan) is restored from localStorage on revisit
 */
export function FlowCanvas({
  flowId,
  initialGraph,
  onGraphChange,
}: FlowCanvasProps) {
  const { t } = useTranslation('flowchart')
  const { getNodes, fitView } = useReactFlow()

  const [nodes, setNodes, onNodesChange] = useNodesState<FlowNode>(
    initialGraph.nodes
  )
  const [edges, setEdges, onEdgesChange] = useEdgesState<Edge>(
    initialGraph.edges
  )

  const [editingNodeId, setEditingNodeId] = useState<string | null>(null)
  // 上次离开时的视口；有记录时直接恢复，不再 fitView。
  const [savedViewport] = useState(() => loadViewport(flowId))
  const viewportRef = useRef<Viewport | null>(savedViewport)
  const [zoom, setZoom] = useState(savedViewport?.zoom ?? 1)
  const [contextMenu, setContextMenu] = useState({
    open: false,
    x: 0,
    y: 0,
    nodeId: null as string | null,
  })

  // Synchronous mirrors so keyboard/context handlers always see the latest
  // graph, including inside functional state updaters.
  const nodesRef = useRef(nodes)
  const edgesRef = useRef(edges)
  useEffect(() => {
    nodesRef.current = nodes
  }, [nodes])
  useEffect(() => {
    edgesRef.current = edges
  }, [edges])

  // 防抖自动保存：仅当序列化后的内容真正变化时才持久化（选中、测量等
  // 运行时差异已被 serializeGraph 剔除），避免打开画布就刷新更新时间。
  const lastSavedRef = useRef<string | null>(null)
  const pendingRef = useRef<{
    serialized: string
    payload: FlowGraphPayload
  } | null>(null)

  useEffect(() => {
    const payload = serializeGraph({ nodes, edges })
    const serialized = JSON.stringify(payload)
    if (lastSavedRef.current === null) {
      // 首次运行仅记录基线，不触发保存。
      lastSavedRef.current = serialized
      return
    }
    if (serialized === lastSavedRef.current) {
      pendingRef.current = null
      return
    }
    pendingRef.current = { serialized, payload }
    const timer = setTimeout(() => {
      lastSavedRef.current = serialized
      pendingRef.current = null
      onGraphChange(payload)
    }, 300)
    return () => clearTimeout(timer)
  }, [nodes, edges, onGraphChange])

  // 离开页面时flush未保存的变更，避免丢失编辑。
  useEffect(() => {
    return () => {
      const pending = pendingRef.current
      if (pending) {
        lastSavedRef.current = pending.serialized
        pendingRef.current = null
        onGraphChange(pending.payload)
      }
    }
  }, [onGraphChange])

  // 离开页面时保存视口，下次打开恢复缩放与平移位置。
  useEffect(() => {
    return () => {
      if (viewportRef.current) saveViewport(flowId, viewportRef.current)
    }
  }, [flowId])

  /** Applies a graph mutation: re-runs the tidy layout, then commits both. */
  const applyGraph = useCallback(
    (mutate: (nodes: FlowNode[], edges: Edge[]) => [FlowNode[], Edge[]]) => {
      const [nextNodes, nextEdges] = mutate(nodesRef.current, edgesRef.current)
      const positioned = layoutTree(nextNodes, nextEdges)
      nodesRef.current = positioned
      edgesRef.current = nextEdges
      setNodes(positioned)
      setEdges(nextEdges)
      return positioned
    },
    [setEdges, setNodes]
  )

  const selectedNode = useMemo(
    () => nodes.find((node) => node.selected) ?? null,
    [nodes]
  )
  const contextNode = useMemo(
    () => nodes.find((node) => node.id === contextMenu.nodeId) ?? null,
    [contextMenu.nodeId, nodes]
  )

  const hidden = useMemo(() => computeHidden(nodes, edges), [nodes, edges])
  const renderNodes = useMemo(
    () => nodes.filter((node) => !hidden.has(node.id)),
    [nodes, hidden]
  )

  const branchOf = useMemo(
    () => new Map(nodes.map((n) => [n.id, n.data.branch ?? -1])),
    [nodes]
  )
  const renderEdges = useMemo(
    () =>
      edges
        .filter((e) => !hidden.has(e.source) && !hidden.has(e.target))
        .map((e) => {
          const branch = branchOf.get(e.target) ?? branchOf.get(e.source) ?? -1
          if (branch < 0) return e
          const color = BRANCH_PALETTE[branch % BRANCH_PALETTE.length].edge
          return {
            ...e,
            style: { ...e.style, stroke: color },
            markerEnd: { type: MarkerType.ArrowClosed, color },
          }
        }),
    [edges, hidden, branchOf]
  )

  const onConnect = useCallback(
    (params: Connection) => {
      setEdges((eds) => addEdge({ ...params, id: createId() }, eds))
    },
    [setEdges]
  )

  /** Chooses the side for a new root child: whichever is less full. */
  const nextRootSide = useCallback((): 1 | -1 => {
    const kids = edgesRef.current.filter(
      (e) => e.source === nodesRef.current[0]?.id
    )
    const rightCount = kids.filter(
      (e) =>
        (nodesRef.current.find((n) => n.id === e.target)?.data.dir ?? 1) >= 0
    ).length
    const target = Math.ceil((kids.length + 1) / 2)
    return rightCount < target ? 1 : -1
  }, [])

  /** Creates the first (root) node; used when the canvas is still empty. */
  const addRoot = useCallback(() => {
    applyGraph((nds, eds) => [
      [
        ...nds.map((node) => ({ ...node, selected: false })),
        {
          id: createId(),
          type: 'minder',
          position: { x: 0, y: 0 },
          data: { label: t('newNode'), kind: null, result: 0, dir: 0 },
          selected: true,
        },
      ],
      eds,
    ])
    void fitView({
      padding: 0.15,
      duration: 300,
      maxZoom: DEFAULT_VIEW_ZOOM,
    })
  }, [applyGraph, fitView, t])

  /** Appends a child under `parent` (kityminder: append child node). */
  const appendChild = useCallback(
    (parent: FlowNode) => {
      const side: 1 | -1 =
        parent.data.dir === 0
          ? nextRootSide()
          : ((parent.data.dir ?? 1) as 1 | -1)
      const child: FlowNode = {
        id: createId(),
        type: 'minder',
        position: { x: parent.position.x + side * H_GAP, y: parent.position.y },
        data: { label: t('newNode'), kind: null, result: 0, dir: side },
        selected: true,
      }
      applyGraph((nds, eds) => [
        [...nds.map((node) => ({ ...node, selected: false })), child],
        [
          ...eds,
          {
            id: createId(),
            source: parent.id,
            target: child.id,
            sourceHandle: side === 1 ? 'out-r' : 'out-l',
            targetHandle: 'in',
            ...DEFAULT_EDGE_OPTIONS,
          },
        ],
      ])
    },
    [applyGraph, nextRootSide, t]
  )

  /** Appends a sibling after `node` (kityminder: append sibling node). */
  const appendSibling = useCallback(
    (node: FlowNode) => {
      const parentId = edgesRef.current.find(
        (e) => e.target === node.id
      )?.source
      const parent = parentId
        ? nodesRef.current.find((n) => n.id === parentId)
        : null
      if (!parent) {
        // Root node has no siblings; behave like "append child".
        appendChild(node)
        return
      }
      appendChild(parent)
    },
    [appendChild]
  )

  /** Inserts a new parent above `node`, moving its children under it. */
  const insertParent = useCallback(
    (node: FlowNode) => {
      if (node.id === nodesRef.current[0]?.id) return
      applyGraph((nds, eds) => {
        const side = ((node.data.dir ?? 1) as 1 | -1) === -1 ? -1 : 1
        const newParent: FlowNode = {
          id: createId(),
          type: 'minder',
          position: { x: node.position.x - side * H_GAP, y: node.position.y },
          data: { label: t('newNode'), kind: null, result: 0, dir: side },
          selected: true,
        }
        const movedChildren = new Set(
          eds.filter((e) => e.source === node.id).map((e) => e.target)
        )
        const childSide = (childId: string): 1 | -1 =>
          (nds.find((n) => n.id === childId)?.data.dir ?? 1) < 0 ? -1 : 1
        const nextEdges = [
          ...eds
            .filter((e) => !movedChildren.has(e.target))
            .map((e) =>
              e.target === node.id
                ? {
                    ...e,
                    target: newParent.id,
                    targetHandle: 'in',
                  }
                : e
            ),
          ...[...movedChildren].map((id) => ({
            id: createId(),
            source: newParent.id,
            target: id,
            sourceHandle: childSide(id) === 1 ? 'out-r' : 'out-l',
            targetHandle: 'in',
            ...DEFAULT_EDGE_OPTIONS,
          })),
        ]
        return [
          [...nds.map((n) => ({ ...n, selected: false })), newParent],
          nextEdges,
        ]
      })
    },
    [applyGraph, t]
  )

  /** Removes a node together with its descendants. */
  const removeNode = useCallback(
    (target: FlowNode) => {
      if (target.id === nodesRef.current[0]?.id) return
      applyGraph((nds, eds) => {
        const doomed = new Set<string>([target.id])
        let grew = true
        while (grew) {
          grew = false
          for (const edge of eds) {
            if (doomed.has(edge.source) && !doomed.has(edge.target)) {
              doomed.add(edge.target)
              grew = true
            }
          }
        }
        return [
          nds.filter((n) => !doomed.has(n.id)),
          eds.filter((e) => !doomed.has(e.source) && !doomed.has(e.target)),
        ]
      })
    },
    [applyGraph]
  )

  const toggleCollapse = useCallback(
    (id: string) => {
      if (!id) return
      applyGraph((nds, eds) => [
        nds.map((n) =>
          n.id === id
            ? { ...n, data: { ...n.data, collapsed: !n.data.collapsed } }
            : n
        ),
        eds,
      ])
    },
    [applyGraph]
  )

  /** Re-runs the tidy layout on the whole graph and fits the viewport. */
  const relayout = useCallback(() => {
    applyGraph((nds, eds) => [nds, eds])
    void fitView({
      padding: 0.15,
      duration: 300,
      maxZoom: DEFAULT_VIEW_ZOOM,
    })
  }, [applyGraph, fitView])

  const setResult = useCallback(
    (result: NodeResult) => {
      setNodes((nds) =>
        nds.map((node) =>
          node.selected ? { ...node, data: { ...node.data, result } } : node
        )
      )
    },
    [setNodes]
  )

  const setKind = useCallback(
    (kind: FlowNodeKind | null) => {
      setNodes((nds) =>
        nds.map((node) =>
          node.selected ? { ...node, data: { ...node.data, kind } } : node
        )
      )
    },
    [setNodes]
  )

  /** 进入节点原地重命名（F2 / 双击 / 菜单）。 */
  const startRename = useCallback((node: FlowNode) => {
    setEditingNodeId(node.id)
  }, [])

  /** 提交原地重命名；空名称时保留原值。 */
  const commitLabel = useCallback(
    (id: string, raw: string) => {
      const label = raw.trim()
      setNodes((nds) =>
        nds.map((node) =>
          node.id === id
            ? {
                ...node,
                data: {
                  ...node.data,
                  label: label || String(node.data.label ?? ''),
                },
              }
            : node
        )
      )
      setEditingNodeId(null)
    },
    [setNodes]
  )

  /** 取消原地重命名（Esc），丢弃草稿。 */
  const cancelRename = useCallback(() => {
    setEditingNodeId(null)
  }, [])

  const nodeTypes = useMemo(
    () => ({
      minder: (props: NodeProps) => (
        <MinderNode
          id={props.id}
          data={props.data as FlowNodeData}
          selected={props.selected}
          zoom={zoom}
          editing={editingNodeId === props.id}
          onToggle={toggleCollapse}
          onAdd={(id) => {
            const node = nodesRef.current.find((n) => n.id === id)
            if (node) appendChild(node)
          }}
          onCommitLabel={commitLabel}
          onCancelLabel={cancelRename}
          labelPlaceholder={t('nodeLabelPlaceholder')}
          collapseTitle={t('collapse')}
          expandTitle={t('expand')}
          addTitle={t('addChild')}
        />
      ),
    }),
    [
      appendChild,
      cancelRename,
      commitLabel,
      editingNodeId,
      toggleCollapse,
      t,
      zoom,
    ]
  )

  // kityminder-style keyboard model.
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const active = document.activeElement
      const typing =
        active instanceof HTMLElement &&
        (active.tagName === 'INPUT' ||
          active.tagName === 'TEXTAREA' ||
          active.isContentEditable)
      if (typing || event.metaKey || event.ctrlKey || event.altKey) return

      const selected = getNodes().find((node) => node.selected) as
        | FlowNode
        | undefined
      if (!selected) return

      if (event.key === 'Tab') {
        event.preventDefault()
        appendChild(selected)
      } else if (event.key === 'Enter') {
        event.preventDefault()
        appendSibling(selected)
      } else if (event.key === 'F2') {
        event.preventDefault()
        startRename(selected)
      } else if (event.key === 'Delete' || event.key === 'Backspace') {
        event.preventDefault()
        removeNode(selected)
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [appendChild, appendSibling, getNodes, startRename, removeNode])

  const kindOf = (node: FlowNode | null) => node?.data.kind ?? null

  return (
    <div className='relative min-h-0 flex-1 overflow-hidden rounded-lg border bg-muted/20'>
      <ReactFlow
        nodes={renderNodes}
        edges={renderEdges}
        onNodesChange={onNodesChange}
        onEdgesChange={onEdgesChange}
        onConnect={onConnect}
        onNodeDoubleClick={(_, node) => startRename(node as FlowNode)}
        onNodeClick={() => {
          // Drop focus from the node div so React Flow's focus-based
          // selection can't fight our keyboard shortcuts.
          const el = document.activeElement
          if (
            el instanceof HTMLElement &&
            el.classList.contains('react-flow__node')
          ) {
            el.blur()
          }
        }}
        onNodeContextMenu={(event, node) => {
          event.preventDefault()
          const target = node as FlowNode
          setNodes((nds) =>
            nds.map((n) => ({ ...n, selected: n.id === target.id }))
          )
          setContextMenu({
            open: true,
            x: event.clientX,
            y: event.clientY,
            nodeId: target.id,
          })
        }}
        onPaneClick={() =>
          setContextMenu((c) => (c.open ? { ...c, open: false } : c))
        }
        nodeTypes={nodeTypes}
        onMove={(_, viewport) => {
          setZoom(viewport.zoom)
          viewportRef.current = viewport
        }}
        onMoveEnd={(_, viewport) => {
          viewportRef.current = viewport
          saveViewport(flowId, viewport)
        }}
        defaultEdgeOptions={DEFAULT_EDGE_OPTIONS}
        deleteKeyCode={null}
        defaultViewport={savedViewport ?? undefined}
        fitView={savedViewport === null}
        fitViewOptions={{ padding: 0.15, maxZoom: DEFAULT_VIEW_ZOOM }}
        minZoom={0.2}
        proOptions={{ hideAttribution: true }}
        className='bg-transparent'
      >
        <Background variant={BackgroundVariant.Dots} gap={16} size={1.5} />
        <MiniMap
          pannable
          zoomable
          className='!bg-background'
          nodeColor={(node) => {
            const d = node.data as FlowNodeData | undefined
            if (!d) return '#94a3b8'
            if ((d.dir ?? 0) === 0) return '#2563eb'
            if (d.kind) return KIND_HEX[d.kind]
            const branch = d.branch ?? -1
            return branch >= 0
              ? BRANCH_PALETTE[branch % BRANCH_PALETTE.length].edge
              : '#94a3b8'
          }}
        />
        <Controls />
        <Panel position='top-left'>
          <div className='flex items-center gap-1 rounded-md border bg-background/95 p-1 shadow-sm backdrop-blur supports-[backdrop-filter]:bg-background/75'>
            <Button
              variant='ghost'
              size='icon'
              title={t('addChild')}
              aria-label={t('addChild')}
              disabled={nodes.length > 0 && !selectedNode}
              onClick={() => {
                // 空画布时创建根节点，否则向选中节点追加子节点。
                if (selectedNode) appendChild(selectedNode)
                else addRoot()
              }}
            >
              <CornerDownRight />
            </Button>
            <Button
              variant='ghost'
              size='icon'
              title={t('relayout')}
              aria-label={t('relayout')}
              onClick={relayout}
            >
              <LayoutGrid />
            </Button>
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button
                  variant='ghost'
                  size='sm'
                  title={t('setKind')}
                  disabled={!selectedNode}
                >
                  {selectedNode
                    ? kindOf(selectedNode)
                      ? t(kindOf(selectedNode) as 'module')
                      : t('noType')
                    : t('kind')}
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent>
                <DropdownMenuItem onClick={() => setKind(null)}>
                  {t('noType')}
                </DropdownMenuItem>
                <DropdownMenuItem onClick={() => setKind('module')}>
                  {t('module')}
                </DropdownMenuItem>
                <DropdownMenuItem onClick={() => setKind('case')}>
                  {t('case')}
                </DropdownMenuItem>
                <DropdownMenuItem onClick={() => setKind('step')}>
                  {t('step')}
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
            <Button
              variant='ghost'
              size='icon'
              title={t('resultPass')}
              aria-label={t('resultPass')}
              disabled={!selectedNode}
              onClick={() => setResult(1)}
            >
              <CircleCheck className='text-emerald-500' />
            </Button>
            <Button
              variant='ghost'
              size='icon'
              title={t('resultFail')}
              aria-label={t('resultFail')}
              disabled={!selectedNode}
              onClick={() => setResult(2)}
            >
              <CircleX className='text-rose-500' />
            </Button>
            <Button
              variant='ghost'
              size='icon'
              title={t('resultBlocked')}
              aria-label={t('resultBlocked')}
              disabled={!selectedNode}
              onClick={() => setResult(3)}
            >
              <CircleSlash className='text-amber-500' />
            </Button>
            <Button
              variant='ghost'
              size='icon'
              title={t('clearResult')}
              aria-label={t('clearResult')}
              disabled={!selectedNode || !selectedNode.data.result}
              onClick={() => setResult(0)}
            >
              <Square />
            </Button>
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button
                  variant='ghost'
                  size='icon'
                  title={t('moreActions')}
                  aria-label={t('moreActions')}
                  disabled={!selectedNode}
                >
                  <MoreHorizontal />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align='start'>
                <DropdownMenuItem
                  onClick={() => selectedNode && appendSibling(selectedNode)}
                >
                  {t('addSibling')}
                </DropdownMenuItem>
                <DropdownMenuItem
                  onClick={() => selectedNode && insertParent(selectedNode)}
                >
                  {t('addParent')}
                </DropdownMenuItem>
                <DropdownMenuItem
                  onClick={() => selectedNode && startRename(selectedNode)}
                >
                  {t('rename')}
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
            <Button
              variant='ghost'
              size='icon'
              title={t('deleteSelected')}
              aria-label={t('deleteSelected')}
              disabled={!selectedNode || selectedNode.id === nodes[0]?.id}
              onClick={() => selectedNode && removeNode(selectedNode)}
            >
              <Trash2 />
            </Button>
            <Button
              variant='ghost'
              size='icon'
              title={t('clearAll')}
              aria-label={t('clearAll')}
              onClick={() => {
                nodesRef.current = []
                edgesRef.current = []
                setNodes([])
                setEdges([])
              }}
            >
              <Eraser />
            </Button>
          </div>
        </Panel>
      </ReactFlow>

      {/* Right-click context menu, anchored at the pointer position. */}
      <DropdownMenu
        open={contextMenu.open}
        onOpenChange={(open) => setContextMenu((c) => ({ ...c, open }))}
      >
        <DropdownMenuTrigger asChild>
          <button
            type='button'
            aria-hidden
            tabIndex={-1}
            className='pointer-events-none fixed size-px'
            style={{ left: contextMenu.x, top: contextMenu.y }}
          />
        </DropdownMenuTrigger>
        <DropdownMenuContent>
          <DropdownMenuItem
            disabled={!contextNode}
            onClick={() => contextNode && appendChild(contextNode)}
          >
            {t('addChild')}
          </DropdownMenuItem>
          <DropdownMenuItem
            disabled={!contextNode}
            onClick={() => contextNode && appendSibling(contextNode)}
          >
            {t('addSibling')}
          </DropdownMenuItem>
          <DropdownMenuItem
            disabled={!contextNode}
            onClick={() => contextNode && insertParent(contextNode)}
          >
            {t('addParent')}
          </DropdownMenuItem>
          <DropdownMenuItem
            disabled={!contextNode}
            onClick={() => contextNode && startRename(contextNode)}
          >
            {t('rename')}
          </DropdownMenuItem>
          <DropdownMenuItem
            variant='destructive'
            disabled={!contextNode || contextNode.id === nodes[0]?.id}
            onClick={() => contextNode && removeNode(contextNode)}
          >
            {t('deleteSelected')}
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>

      {nodes.length === 0 ? (
        <div className='pointer-events-none absolute inset-0 flex items-center justify-center'>
          <p className='max-w-xs text-center text-sm text-muted-foreground'>
            {t('empty')}
          </p>
        </div>
      ) : null}
    </div>
  )
}
