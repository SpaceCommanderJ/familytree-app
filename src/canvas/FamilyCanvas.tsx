import {
  ConnectionLineType,
  Controls,
  NodeChangeset,
  ReactFlow,
  useReactFlow,
  type FitViewOptions,
  type OnNodesChange,
} from '@xyflow/react';
import '@xyflow/react/dist/base.css';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { labelsFor } from '../kinship/kinship';
import { PERSON_HEIGHT, PERSON_WIDTH } from '../model/layout';
import { describeSharedChild, shareParentLines } from '../model/parentLines';
import { describeRelationship, endsOf } from '../model/relationships';
import { drawnShape, topOfShape } from '../model/shapes';
import { parentPairs, SNAP_DISTANCE, snapIntoLine, type Guide } from '../model/snapping';
import type { Group, Id, Point } from '../model/types';
import { isGroupVisible, visibleLines } from '../model/visibility';
import { ShownBar } from '../panels/ShownBar';
import { useTreeStore } from '../store/treeStore';
import { useViewStore } from '../store/viewStore';
import { GroupNode, GroupShapes, type GroupNodeType } from './GroupNode';
import { GuideLines } from './GuideLines';
import { PersonNode, type PersonNodeType } from './PersonNode';
import {
  RelationshipEdge,
  SharedParentEdge,
  type RelationshipEdgeType,
  type SharedParentEdgeType,
} from './RelationshipEdge';
import { treeEdgesFor } from './treeEdges';
import { TreeLineEdge, TreeRoutes, type TreeLineEdgeType } from './TreeLineEdge';
import { planTreeRoutes, type TreePlan } from './treeRoutes';

export const CANVAS_ID = 'family-canvas';

type CanvasNode = PersonNodeType | GroupNodeType;
type CanvasEdge = RelationshipEdgeType | SharedParentEdgeType | TreeLineEdgeType;

const nodeTypes = { person: PersonNode, familyGroup: GroupNode };
const edgeTypes = { relationship: RelationshipEdge, sharedParent: SharedParentEdge, treeLine: TreeLineEdge };
const NO_ROUTES: TreePlan['routes'] = new Map();
const EDGE_GAP = 24;
/** The wider left side keeps bubbles clear of the zoom buttons. */
const FIT_PADDING = { top: '32px', right: '40px', bottom: '32px', left: '90px' } as const;
/** Leaves room for the bar that says who is shown. */
const PADDING_BELOW_BAR = { ...FIT_PADDING, top: '104px' } as const;

/** How far to slide so that [start, end] fits between 0 and size. */
function slideIntoView(start: number, end: number, size: number): number {
  if (start < EDGE_GAP) return EDGE_GAP - start;
  if (end > size - EDGE_GAP) return Math.max(size - EDGE_GAP - end, EDGE_GAP - start);
  return 0;
}

const sameItems = (a: Group[], b: Group[]) => a.length === b.length && a.every((item, i) => item === b[i]);

/** Snaps someone who is being dragged to `position` into line with the people who are visible. */
function snapPerson(id: Id, position: Point, zoom: number) {
  const { tree, visibility } = useTreeStore.getState();
  const hidden = new Set(visibility.hidden);
  const spots = tree.canvas.people;
  const others = Object.keys(spots).filter((other) => other !== id && !hidden.has(other));
  const parents = parentPairs(visibleLines(tree.family.relationships, hidden, []), id);
  return snapIntoLine(
    position,
    others.map((other) => spots[other]!),
    parents.map(([a, b]): [Point, Point] => [spots[a]!, spots[b]!]),
    SNAP_DISTANCE / zoom,
  );
}

export function FamilyCanvas() {
  const positions = useTreeStore((state) => state.tree.canvas.people);
  const boxes = useTreeStore((state) => state.tree.canvas.groups);
  const family = useTreeStore((state) => state.tree.family);
  const hiddenPeople = useTreeStore((state) => state.visibility.hidden);
  const hiddenLines = useTreeStore((state) => state.hiddenLines);
  const fitNumber = useTreeStore((state) => state.fitNumber);
  const lineStyle = useViewStore((view) => view.lineStyle);
  const whoAmI = useTreeStore((state) => state.tree.whoAmI);
  const selectedId = useTreeStore((state) => state.selectedId);
  const { select, movePeople, moveGroup, startChoosing, startConnecting } = useTreeStore.getState();
  const { fitView, getViewport, setViewport } = useReactFlow<CanvasNode, CanvasEdge>();
  const container = useRef<HTMLDivElement>(null);

  // Only what is visible is drawn. The tree itself always has everyone.
  const { people, groups, relationships } = useMemo(() => {
    const hidden = new Set(hiddenPeople);
    return {
      people: family.people.filter((person) => !hidden.has(person.id)),
      groups: family.groups.filter((group) => isGroupVisible(group, hidden)),
      relationships: visibleLines(family.relationships, hidden, hiddenLines),
    };
  }, [family, hiddenPeople, hiddenLines]);

  /** What everyone is to the person chosen in "Who am I?" */
  const kinLabels = useMemo(
    () => (whoAmI === undefined ? null : labelsFor(family, whoAmI).set(whoAmI, 'Me')),
    [family, whoAmI],
  );

  // React Flow's working copy. The tree itself only changes when a drag ends, so one drag is one change.
  const [nodes, setNodes] = useState<CanvasNode[]>([]);

  useEffect(() => {
    setNodes((previous) => {
      const byId = new Map(previous.map((node) => [node.id, node]));

      // Groups come first so that bubbles are always on top of name tags.
      const groupNodes = groups.map((group): GroupNodeType => {
        const old = byId.get(group.id) as GroupNodeType | undefined;
        const { x, y, width, height } = boxes[group.id]!;
        return {
          ...old,
          id: group.id,
          type: 'familyGroup',
          position: old?.dragging ? old.position : { x, y },
          width,
          height,
          data: old?.data.group === group ? old.data : { group },
          selected: group.id === selectedId,
          dragHandle: '.group-name',
          ariaLabel: `Group: ${group.name}`,
        };
      });

      const personNodes = people.map((person): PersonNodeType => {
        const old = byId.get(person.id) as PersonNodeType | undefined;
        const theirs = groups.filter((group) => group.memberIds.includes(person.id));
        const kin = kinLabels?.get(person.id);
        const isSame =
          old && old.data.person === person && old.data.kin === kin && sameItems(old.data.groups, theirs);
        return {
          ...old,
          id: person.id,
          type: 'person',
          position: old?.dragging ? old.position : positions[person.id]!,
          data: isSame ? old.data : { person, groups: theirs, kin },
          selected: person.id === selectedId,
          ariaLabel: [person.name, ...(kin ? [kin] : []), ...theirs.map((group) => group.name)].join(', '),
        };
      });

      return [...groupNodes, ...personNodes];
    });
  }, [people, groups, positions, boxes, selectedId, kinLabels]);

  const [guides, setGuides] = useState<Guide[]>([]);
  /** Set while a person is dragged with the mouse. Pressing Alt turns snapping off until they are let go. */
  const drag = useRef<{ id: Id; isFree: boolean; shown?: Point } | null>(null);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Alt' || !drag.current) return;
      drag.current.isFree = true;
      event.preventDefault(); // or some browsers would open their menu
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  /** Where to show someone who is being dragged, which isn't always exactly where the mouse is. */
  const placeDragged = useCallback(
    (id: Id, position: Point, dragging: boolean): Point => {
      const current = drag.current;
      if (current?.id !== id) return position; // the arrow keys, or a group
      // Letting go keeps the last place shown, so that nobody jumps.
      if (!dragging) {
        drag.current = null;
        setGuides([]);
        return current.shown ?? position;
      }
      const isSnapping = !current.isFree && useViewStore.getState().snap;
      const snap = isSnapping ? snapPerson(id, position, getViewport().zoom) : { position, guides: [] };
      setGuides((old) => (old.length === 0 && snap.guides.length === 0 ? old : snap.guides));
      current.shown = snap.position;
      return snap.position;
    },
    [getViewport],
  );

  const onNodesChange = useCallback<OnNodesChange<CanvasNode>>(
    (changes) => {
      const { tree, selectedId: chosen } = useTreeStore.getState();

      // Dragging sets `dragging`. Resizing can change the position too, but doesn't, and is saved by GroupNode.
      const drags = changes
        .getByType('position')
        .flatMap(({ id, position, dragging }) =>
          position && dragging !== undefined ? [{ id, position: placeDragged(id, position, dragging), dragging }] : [],
        );
      const placed = new Map(drags.map((drag) => [drag.id, drag.position]));
      const groupDrags = drags.flatMap((drag) => {
        const group = tree.family.groups.find(({ id }) => id === drag.id);
        return group ? [{ ...drag, members: new Set(group.memberIds) }] : [];
      });

      // Copied because React may run the updater after React Flow has reused its own changeset.
      const copy = new NodeChangeset<CanvasNode>(
        changes.toArray().map((item) => {
          const position = item.type === 'position' && item.dragging !== undefined && placed.get(item.id);
          return position ? { ...item, position } : item;
        }),
      );
      setNodes((current) => {
        // Everyone in a group travels with it.
        const shifts = groupDrags.map(({ id, position, members }) => {
          const from = current.find((node) => node.id === id)?.position ?? position;
          return { members, dx: position.x - from.x, dy: position.y - from.y };
        });
        let next = copy.applyTo(current);
        for (const { members, dx, dy } of shifts) {
          if (dx === 0 && dy === 0) continue;
          next = next.map((node) =>
            members.has(node.id)
              ? { ...node, position: { x: node.position.x + dx, y: node.position.y + dy } }
              : node,
          );
        }
        return next;
      });

      const moves: Record<Id, Point> = {};
      for (const { id, position, dragging } of drags) {
        if (!dragging && tree.canvas.people[id]) moves[id] = position;
      }
      if (Object.keys(moves).length > 0) movePeople(moves);
      for (const { id, position, dragging } of groupDrags) if (!dragging) moveGroup(id, position);

      const selections = changes.getByType('select');
      const picked = selections.find((change) => change.selected);
      if (picked) select(picked.id);
      else if (selections.some((change) => change.id === chosen)) select(null);
    },
    [movePeople, moveGroup, select, placeDragged],
  );

  // Worked out from where people are right now, so that snug outlines follow a drag.
  const drawings = useMemo(() => {
    const spots = new Map(nodes.map(({ id, position }) => [id, position]));
    return nodes.flatMap((node) => {
      if (node.type !== 'familyGroup') return [];
      const { group } = node.data;
      const box = { ...node.position, width: node.width!, height: node.height! };
      const shape = drawnShape(group, box, group.memberIds.flatMap((id) => spots.get(id) ?? []));
      return [{ group, shape, selected: node.selected === true }];
    });
  }, [nodes]);

  const taggedNodes = useMemo(
    () =>
      nodes.map((node) => {
        if (node.type !== 'familyGroup' || node.data.group.shape !== 'snug') return node;
        const drawing = drawings.find(({ group }) => group.id === node.id);
        if (!drawing) return node;
        const top = topOfShape(drawing.shape);
        return { ...node, data: { ...node.data, tag: { x: top.x - node.position.x, y: top.y - node.position.y } } };
      }),
    [nodes, drawings],
  );

  /** A snug group's own box is only a spare, so it doesn't count when fitting everything on screen. */
  const fitOptions = useMemo<FitViewOptions<CanvasNode>>(() => {
    const spares = groups.filter((group) => group.shape === 'snug' && group.memberIds.length > 0);
    const shown = [...people, ...groups.filter((group) => !spares.includes(group))];
    const padding = hiddenPeople.length > 0 ? PADDING_BELOW_BAR : FIT_PADDING;
    return { padding, maxZoom: 1, nodes: shown.map(({ id }) => ({ id })) };
  }, [people, groups, hiddenPeople]);

  // After someone is shown or hidden, fit everyone who is left. The bubbles need a moment to appear and be measured,
  // and the side panel may be closing too.
  const latestFit = useRef(fitOptions);
  latestFit.current = fitOptions;
  useEffect(() => {
    if (fitNumber === 0) return;
    const timer = setTimeout(() => {
      if (latestFit.current.nodes?.length) void fitView({ ...latestFit.current, duration: 300 });
    }, 60);
    return () => clearTimeout(timer);
  }, [fitNumber, fitView]);

  // Clicking a line, or pressing Enter on it, opens the picker to change it. Lines aren't selectable,
  // because React Flow reports a selection only once, so the same line couldn't be opened twice in a row.
  const openLine = useCallback(
    (edge: CanvasEdge) => {
      let pairs: [Id, Id][] = [[edge.source, edge.target]];
      if (edge.type === 'sharedParent' && edge.data) pairs = edge.data.child.lines.map(endsOf);
      if (edge.type === 'treeLine' && edge.data) pairs = edge.data.part.pairs;
      if (pairs.length === 1) startConnecting(...pairs[0]!);
      else startChoosing(pairs);
    },
    [startChoosing, startConnecting],
  );

  const nameOf = useMemo(() => {
    const names = new Map(people.map((person) => [person.id, person.name]));
    return (id: Id) => names.get(id) ?? '';
  }, [people]);

  const treeEdges = useMemo(
    () => (lineStyle === 'tree' ? treeEdgesFor(relationships, nameOf) : null),
    [lineStyle, relationships, nameOf],
  );

  // Planned from where people are right now, so that the lines follow a drag. Each plan starts from the one before it,
  // which keeps lines from switching back and forth.
  const latestPlan = useRef<TreePlan | undefined>(undefined);
  const routes = useMemo(() => {
    if (!treeEdges) return undefined;
    const boxes = new Map(
      nodes
        .filter((node) => node.type === 'person')
        .map(({ id, position, measured }) => [
          id,
          { ...position, width: PERSON_WIDTH, height: measured?.height ?? PERSON_HEIGHT },
        ]),
    );
    latestPlan.current = planTreeRoutes(treeEdges.requests, boxes, latestPlan.current);
    return latestPlan.current.routes;
  }, [treeEdges, nodes]);

  const arrowEdges = useMemo<CanvasEdge[]>(() => {
    if (lineStyle !== 'arrows') return [];
    const { couples, single } = shareParentLines(relationships);

    const shared = couples.flatMap(({ partner, children }) => {
      const childIds = children.map(({ childId }) => childId);
      return children.map((child): SharedParentEdgeType => ({
        id: `shared ${child.lines[0].id} ${child.lines[1].id}`,
        type: 'sharedParent',
        source: partner.a,
        target: child.childId,
        data: { child, otherParentId: partner.b, childIds },
        ariaLabel: describeSharedChild(child, nameOf),
      }));
    });

    const own = relationships
      .filter((rel) => rel.type !== 'parent' || single.includes(rel))
      .map((rel): RelationshipEdgeType => {
        const [source, target] = endsOf(rel);
        return {
          id: rel.id,
          type: 'relationship',
          source,
          target,
          data: { rel },
          ariaLabel: describeRelationship(rel, nameOf),
        };
      });

    // Shared arrows come first, so that where one starts, a click still goes to the partner line.
    return [...shared, ...own];
  }, [lineStyle, relationships, nameOf]);

  const edges = useMemo<CanvasEdge[]>(() => {
    const drawn: CanvasEdge[] = !treeEdges
      ? arrowEdges
      : treeEdges.edges.map((part): TreeLineEdgeType => ({
          id: part.id,
          type: 'treeLine',
          source: part.pairs[0]![0],
          target: part.pairs[0]![1],
          data: { part },
          ariaLabel: part.label,
          focusable: part.isFocusable,
        }));
    return drawn.map((edge) => ({
      ...edge,
      selectable: false,
      focusable: edge.focusable ?? true,
      ariaRole: 'button',
      domAttributes: {
        onKeyDown: (event) => {
          if (event.key !== 'Enter' && event.key !== ' ') return;
          event.preventDefault();
          openLine(edge);
        },
      },
    }));
  }, [treeEdges, arrowEdges, openLine]);

  // Opening the side panel makes the canvas narrower, so slide the chosen bubble back into view if needed.
  useEffect(() => {
    const spot = selectedId && useTreeStore.getState().tree.canvas.people[selectedId];
    if (!spot || !container.current) return;
    const { clientWidth, clientHeight } = container.current;
    const { x, y, zoom } = getViewport();
    const left = x + spot.x * zoom;
    const top = y + spot.y * zoom;
    const dx = slideIntoView(left, left + PERSON_WIDTH * zoom, clientWidth);
    const dy = slideIntoView(top, top + PERSON_HEIGHT * zoom, clientHeight);
    if (dx || dy) void setViewport({ x: x + dx, y: y + dy, zoom }, { duration: 200 });
  }, [selectedId, getViewport, setViewport]);

  return (
    <div id={CANVAS_ID} className="canvas" ref={container}>
      <TreeRoutes value={routes ?? NO_ROUTES}>
        <ReactFlow
          nodes={taggedNodes}
          nodeTypes={nodeTypes}
          onNodesChange={onNodesChange}
          edges={edges}
          edgeTypes={edgeTypes}
          onNodeDragStart={(event, node) => {
            drag.current = node.type === 'person' ? { id: node.id, isFree: event.altKey } : null;
          }}
          onEdgeClick={(_event, edge) => openLine(edge)}
          onConnect={({ source, target }) => startConnecting(source, target)}
          isValidConnection={({ source, target }) => source !== target}
          connectionLineType={ConnectionLineType.Straight}
          connectionRadius={60}
          connectOnClick={false}
          onNodeClick={(_event, node) => select(node.id)}
          onPaneClick={() => select(null)}
          fitView
          fitViewOptions={fitOptions}
          forceColorMode="light"
          zIndexMode="manual" // keeps lines behind every bubble, even when someone is selected
          minZoom={0.2}
          maxZoom={2}
          nodeDragThreshold={5}
          selectNodesOnDrag={false}
          zoomOnDoubleClick={false}
          deleteKeyCode={null}
          selectionKeyCode={null}
          multiSelectionKeyCode={null}
        >
          <GroupShapes drawings={drawings} />
          <GuideLines guides={guides} />
          <Controls showInteractive={false} fitViewOptions={fitOptions} />
        </ReactFlow>
      </TreeRoutes>
      <ShownBar />
      {family.people.length === 0 && <p className="empty-hint">Click Add Person to begin.</p>}
    </div>
  );
}
