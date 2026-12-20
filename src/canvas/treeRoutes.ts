import { AVATAR_CENTER, AVATAR_RADIUS } from '../model/layout';
import type { Box, Id, Point } from '../model/types';
import { ARROW_LENGTH } from './sharedRoute';

/*
 * Plans the lines of the "Family tree" style, for all families together.
 *
 * Every family has one horizontal bar. Each parent has a line down to it, and each child hangs from it. There are a few
 * ways to draw each of those, and the plan picks the ones that cost least: running behind a bubble or on top of another
 * family's line costs a lot, crossing a line costs a little, and so do detours. Families take turns until nobody can do
 * better. Every choice has a name, so that the next plan can stick with it until another is clearly better.
 */

export interface RouteRequest {
  id: string;
  /** Two partners, one parent, or nobody when the children are siblings who share a bracket above them. */
  parents: Id[];
  children: Id[];
}

export interface RoutedBranch {
  /** Usually one line. The last one ends at the child. */
  lines: Point[][];
  /** Only for a child who isn't below the bar, since their place then doesn't show who is the parent. */
  hasArrow: boolean;
}

export interface FamilyRoute {
  /** The lines that belong to the parents, or to the siblings together. Empty for one parent with one child. */
  bracket: Point[][];
  branches: Map<Id, RoutedBranch>;
  barY: number;
  /** Where horizontal lines pass behind a line of another family. */
  gaps: Point[];
}

interface Choice {
  bar: string;
  /** How everyone's line is drawn, with the parents first. */
  links: string[];
  arrows: Set<Id>;
}

export interface TreePlan {
  routes: Map<string, FamilyRoute>;
  // The rest is remembered for the next plan.
  people: Map<Id, Person>;
  layouts: Map<string, Layout>;
  ranks: Map<string, number>;
}

/** Space between bars that are close together. */
const LANE = 18;
/** Lines closer than this look like one line. */
const TOO_CLOSE = 14;
/** Space between a bar and the people above and below it. */
const ROOM = 14;
/** How far from someone's middle a line goes past them. */
const PASSING = 98;
/** Space between lines that start at the same person. */
const PORT_GAP = 28;
/** How round the corners are. */
const CORNER = 10;
/** Half of the opening where a horizontal line passes behind another line. */
const GAP = 9;

/** How far from a family its lines could go. */
const REACH = 180;
/** How much better another way must be before a line changes. */
const LOYALTY = 50;
const MOST_ROUNDS = 5;

interface Person {
  id: Id;
  /** The middle of the photo. */
  x: number;
  y: number;
  top: number;
  bottom: number;
}

interface Segment {
  isFlat: boolean;
  /** The y of a horizontal line, or the x of a vertical one. */
  at: number;
  from: number;
  to: number;
  /** Someone this line may touch, because it ends there. */
  owner?: Id;
}

/** One way to draw the line from someone to the bar. */
interface Link {
  name: string;
  points: Point[];
  segments: Segment[];
  cost: number;
  hasArrow: boolean;
}

interface Layout {
  choice: Choice;
  /** Where everyone's line starts, with the parents first. */
  ports: number[];
  barY: number;
  links: Link[];
  segments: Segment[];
  cost: number;
}

interface Area {
  left: number;
  right: number;
  top: number;
  bottom: number;
}

const overlaps = (a: Area, b: Area) => a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top;
const areaOfPerson = ({ x, top, bottom }: Person): Area => ({ left: x - 90, right: x + 90, top, bottom });
const areaOfSegment = ({ isFlat, at, from, to }: Segment): Area =>
  isFlat ? { left: from, right: to, top: at, bottom: at } : { left: at, right: at, top: from, bottom: to };

const between = (low: number, value: number, high: number) => Math.min(high, Math.max(low, value));
const endOf = (link: Link): number => link.points.at(-1)!.x;

function segmentsOf(points: Point[]): Segment[] {
  return points.slice(1).flatMap((b, i) => {
    const a = points[i]!;
    if (a.x === b.x && a.y === b.y) return [];
    const isFlat = a.y === b.y;
    const [from, to] = isFlat ? [a.x, b.x] : [a.y, b.y];
    return [{ isFlat, at: isFlat ? a.y : a.x, from: Math.min(from, to), to: Math.max(from, to) }];
  });
}

// Prices rise gradually. If they jumped, a tiny movement could make every way to draw a line look bad at once, and the
// line would hop from one to another.

/** The price of running behind someone, or very close to them. */
function priceOfPassing(segment: Segment, person: Person): number {
  if (segment.owner === person.id) return 0;
  const left = person.x - AVATAR_RADIUS - 5;
  const right = person.x + AVATAR_RADIUS + 5;
  /** How far the line is inside the bubble, or below 0 how close it comes. */
  const depth = segment.isFlat
    ? Math.min(segment.at - person.top, person.bottom - segment.at, segment.to - left, right - segment.from)
    : Math.min(segment.at - left, right - segment.at, segment.to - person.top, person.bottom - segment.from);
  return depth <= -12 ? 0 : depth < 0 ? (12 + depth) * 5 : Math.min(400, 60 + depth * 30);
}

/** The price of two lines meeting. Lines of the same family may touch each other's ends. */
function priceOfMeeting(a: Segment, b: Segment, isSameFamily: boolean): number {
  if (a.isFlat === b.isFlat) {
    const apart = Math.abs(a.at - b.at);
    if (apart >= TOO_CLOSE) return 0;
    const overlap = Math.min(a.to, b.to) - Math.max(a.from, b.from) + (isSameFamily ? -2 : a.isFlat ? 20 : 6);
    return (1 - apart / TOO_CLOSE) * 2 * between(0, overlap * 8, 120 + overlap * 0.3);
  }
  const inside = Math.min(a.at - b.from, b.to - a.at, b.at - a.from, a.to - b.at);
  if (isSameFamily) return between(0, (inside - 2) * 5, 30);
  // Barely touching looks as if the lines are joined, so that costs more than crossing properly.
  return inside < 2 ? between(0, (inside + 8) * 7, 70) : between(22, 70 - (inside - 2) * 5, 70);
}

const portKey = (side: 'top' | 'bottom', personId: Id, familyId: string) => `${side} ${personId} ${familyId}`;

/**
 * Spreads out the lines that leave the top or the bottom of the same person, in the order of where they go.
 * `offsets` is how far each is from the middle.
 */
function spreadPorts(families: RouteRequest[], people: Map<Id, Person>, previous?: TreePlan) {
  const places = new Map<string, { key: string; toward: number }[]>();
  const middleOf = (ids: Id[]) => ids.reduce((sum, id) => sum + people.get(id)!.x, 0) / ids.length;
  const add = (side: 'top' | 'bottom', id: Id, familyId: string, toward: number) => {
    const key = portKey(side, id, familyId);
    const ports = places.get(`${side} ${id}`) ?? [];
    // Swapping places takes a clear difference, or two lines could keep trading places.
    ports.push({ key, toward: toward + (previous?.ranks.get(key) ?? 0) * 40 });
    places.set(`${side} ${id}`, ports);
  };
  for (const { id, parents, children } of families) {
    for (const parent of parents) {
      const partner = parents.filter((other) => other !== parent);
      const groups = [partner, children].filter((group) => group.length > 0).map(middleOf);
      add('bottom', parent, id, groups.reduce((a, b) => a + b, 0) / groups.length);
    }
    for (const child of children) {
      add('top', child, id, middleOf(parents.length > 0 ? parents : children.filter((other) => other !== child)));
    }
  }

  const offsets = new Map<string, number>();
  const ranks = new Map<string, number>();
  for (const ports of places.values()) {
    ports.sort((a, b) => a.toward - b.toward);
    const gap = Math.min(PORT_GAP, 84 / Math.max(1, ports.length - 1));
    ports.forEach(({ key }, rank) => {
      ranks.set(key, rank);
      offsets.set(key, (rank - (ports.length - 1) / 2) * gap);
    });
  }
  const isAlone = (side: 'top' | 'bottom', id: Id) => places.get(`${side} ${id}`)?.length === 1;
  return { offsets, ranks, isAlone };
}

/** Ways past whoever is in the way, and past the person themselves. */
function lanesFor(person: Person, barY: number, near: Person[]): { name: string; x: number }[] {
  const lanes = [-1, 1].flatMap((side) => [
    { name: `own ${side}`, x: person.x + side * PASSING },
    { name: `wide ${side}`, x: person.x + side * (PASSING + LANE) },
  ]);
  const top = Math.min(person.top, barY);
  const bottom = Math.max(person.bottom, barY);
  for (const other of near) {
    if (other === person || Math.abs(other.x - person.x) > 110 || other.bottom < top || other.top > bottom) continue;
    for (const side of [-1, 1]) lanes.push({ name: `${other.id} ${side}`, x: other.x + side * PASSING });
  }
  return lanes;
}

function makeLink(name: string, personId: Id, price: number, points: Point[], hasArrow = false): Link {
  // What is hidden behind their own photo can't get in anyone's way.
  const [start, next] = [points[0]!, points[1]!];
  const hidden = hasArrow ? 0 : AVATAR_RADIUS - 8;
  const visible = { x: start.x + Math.sign(next.x - start.x) * hidden, y: start.y + Math.sign(next.y - start.y) * hidden };
  const segments = segmentsOf([visible, ...points.slice(1)]);
  // Only the part that ends at the person themselves may touch them.
  if (segments[0]) segments[0].owner = personId;
  return { name, points, segments, cost: price + (points.length - 2) * 6, hasArrow };
}

/** Every way to draw the line from a parent down to the bar. Lines start behind the photo, so no space can show. */
function parentLinks(person: Person, portX: number, barY: number, near: Person[]): Link[] {
  const { id, x, y } = person;
  const turn = person.bottom + 10;
  const links = [makeLink('straight', id, 0, [{ x: portX, y }, { x: portX, y: barY }])];
  for (const lane of lanesFor(person, barY, near)) {
    links.push(makeLink(`side ${lane.name}`, id, 14, [{ x, y }, { x: lane.x, y }, { x: lane.x, y: barY }]));
    if (barY - turn <= 10) continue;
    const points = [{ x: portX, y }, { x: portX, y: turn }, { x: lane.x, y: turn }, { x: lane.x, y: barY }];
    links.push(makeLink(`turn ${lane.name}`, id, 8, points));
  }
  return links;
}

/** Every way to draw the line from a child to the bar. */
function childLinks(person: Person, portX: number, barY: number, near: Person[]): Link[] {
  const { id, x, y, top, bottom } = person;
  const lanes = lanesFor(person, barY, near);
  const links: Link[] = [];

  const roomAbove = top - barY;
  if (roomAbove >= 4) {
    const price = Math.max(0, ROOM - roomAbove) * 8;
    links.push(makeLink('straight', id, price, [{ x: portX, y }, { x: portX, y: barY }]));
    const turn = top - ROOM;
    for (const lane of lanes) {
      links.push(makeLink(`side ${lane.name}`, id, 20, [{ x, y }, { x: lane.x, y }, { x: lane.x, y: barY }]));
      if (turn - barY <= 10) continue;
      const points = [{ x: portX, y }, { x: portX, y: turn }, { x: lane.x, y: turn }, { x: lane.x, y: barY }];
      links.push(makeLink(`turn ${lane.name}`, id, 8, points));
    }
    return links;
  }

  const tip = bottom + 4;
  const roomBelow = barY - tip - ARROW_LENGTH;
  if (roomBelow >= 4) {
    const price = 50 + Math.max(0, 12 - roomBelow) * 6;
    links.push(makeLink('under', id, price, [{ x, y: tip }, { x, y: barY }], true));
  }
  for (const lane of lanes) {
    if (Math.abs(lane.x - x) < PASSING - 2) continue; // no space for the arrowhead
    const edge = x + Math.sign(lane.x - x) * (AVATAR_RADIUS + 3);
    links.push(makeLink(`into ${lane.name}`, id, 54, [{ x: edge, y }, { x: lane.x, y }, { x: lane.x, y: barY }], true));
  }
  return links;
}

interface Bars {
  options: { name: string; y: number; price: number }[];
  /** The height that looks best when nothing is in the way. */
  best: number;
  /** How much a bar at this height crowds the people it must stay clear of. Null when it can't be there at all. */
  crowding: (y: number) => number | null;
}

/** Where a family's bar could go. Every height is measured from people, so that bars move smoothly along with them. */
function barsFor(parents: Person[], children: Person[], near: Person[], old?: Choice): Bars {
  const everyone = [...parents, ...children];
  const left = Math.min(...everyone.map((p) => p.x)) - 80;
  const right = Math.max(...everyone.map((p) => p.x)) + 80;
  const inTheWay = near.filter((p) => !parents.includes(p) && p.x > left && p.x < right);
  const options: Bars['options'] = [];

  if (parents.length === 0) {
    const highest = Math.min(...children.map((p) => p.top));
    const best = highest - ROOM - LANE;
    for (let i = -1; i <= 4; i++) options.push({ name: `up ${i}`, y: best - i * LANE, price: 0 });
    for (const { id, top } of inTheWay) {
      if (Math.abs(top - best) < 260) options.push({ name: `over ${id}`, y: top - ROOM, price: 4 });
    }
    return { options, best, crowding: (y) => (y > highest - 5 ? null : Math.max(0, y - (highest - ROOM))) };
  }

  const lowest = Math.max(...parents.map((p) => p.bottom));
  const first = lowest + ROOM;
  const below = children.filter((p) => p.top - lowest >= (old?.arrows.has(p.id) ? 34 : 14));
  const last = Math.min(...below.map((p) => p.top)) - ROOM;
  const best = below.length > 0 ? Math.min((first + last) / 2, first + 46) : first + LANE;
  options.push({ name: 'first', y: first, price: 0 });
  if (below.length > 0) options.push({ name: 'last', y: last, price: 0 });
  for (let i = -3; i <= 4; i++) options.push({ name: `down ${i}`, y: best + i * LANE, price: 0 });
  for (const { id, top, bottom } of inTheWay) {
    if (bottom < first - 40 || top > first + 120) continue;
    options.push({ name: `under ${id}`, y: bottom + ROOM, price: 4 }, { name: `over ${id}`, y: top - ROOM, price: 4 });
  }
  return { options, best, crowding: (y) => (y < lowest + 5 ? null : Math.max(0, first - y)) };
}

/** Plans every family's lines. The boxes are everyone's bubbles. Families with someone missing are left out. */
export function planTreeRoutes(requests: RouteRequest[], boxes: ReadonlyMap<Id, Box>, previous?: TreePlan): TreePlan {
  const people = new Map<Id, Person>();
  for (const [id, { x, y, height }] of boxes) {
    people.set(id, { id, x: x + AVATAR_CENTER.x, y: y + AVATAR_CENTER.y, top: y, bottom: y + height });
  }
  const families = requests.filter(({ parents, children }) => [...parents, ...children].every((id) => people.has(id)));
  const { offsets, ranks, isAlone } = spreadPorts(families, people, previous);
  const layouts = new Map<string, Layout>();

  const portOf = (side: 'top' | 'bottom', id: Id, family: RouteRequest) =>
    people.get(id)!.x + offsets.get(portKey(side, id, family.id))!;

  /** Where everyone's line starts, with the parents first. */
  function portsOf(family: RouteRequest): number[] {
    const parents = family.parents.map((id) => portOf('bottom', id, family));
    const children = family.children.map((id) => {
      const x = portOf('top', id, family);
      if (parents.length === 0 || !isAlone('top', id)) return x;
      // A line that would be nearly straight becomes straight. Fading that out keeps it from jumping.
      const offset = parents.map((port) => port - x).reduce((a, b) => (Math.abs(b) < Math.abs(a) ? b : a));
      return x + (Math.abs(offset) <= 16 ? offset : Math.sign(offset) * Math.max(0, 32 - Math.abs(offset)));
    });
    return [...parents, ...children];
  }

  /** Whatever is outside this can't get in a family's way. */
  function areaAround({ parents, children }: RouteRequest): Area {
    const everyone = [...parents, ...children].map((id) => people.get(id)!);
    return {
      left: Math.min(...everyone.map((p) => p.x)) - REACH,
      right: Math.max(...everyone.map((p) => p.x)) + REACH,
      top: Math.min(...everyone.map((p) => p.top)) - REACH,
      bottom: Math.max(...everyone.map((p) => p.bottom)) + REACH,
    };
  }

  /** The best way to draw one family, given how the others are drawn right now. Or exactly the old way, if it still exists. */
  function layOut(family: RouteRequest, old?: Choice, mustKeep = false): Layout {
    const parents = family.parents.map((id) => people.get(id)!);
    const children = family.children.map((id) => people.get(id)!);
    const everyone = [...parents, ...children];
    const ports = portsOf(family);
    const reach = areaAround(family);
    const near = [...people.values()].filter((person) => overlaps(areaOfPerson(person), reach));
    const others: Segment[] = [];
    const barsToAvoid: number[] = [];
    for (const other of families) {
      const layout = layouts.get(other.id);
      if (other === family || !layout) continue;
      if (other.parents.some((id) => family.parents.includes(id))) barsToAvoid.push(layout.barY);
      others.push(...layout.segments.filter((segment) => overlaps(areaOfSegment(segment), reach)));
    }
    /** Stops adding once it is clear that something else is cheaper. */
    const priceOf = (segments: Segment[], own: Segment[], limit: number) => {
      let price = 0;
      for (const segment of segments) {
        price += (segment.to - segment.from) * 0.03;
        for (const person of near) price += priceOfPassing(segment, person);
        for (const other of own) price += priceOfMeeting(segment, other, true);
        if (price >= limit) return price;
        for (const other of others) price += priceOfMeeting(segment, other, false);
      }
      return price;
    };

    const main = parents.length > 0 ? ports.slice(0, parents.length) : ports;
    const middle = main.reduce((a, b) => a + b, 0) / main.length;
    const { options, best, crowding } = barsFor(parents, children, near, old);
    const oldBar = options.find((bar) => bar.name === old?.bar && crowding(bar.y) !== null);
    const bars = mustKeep && oldBar ? [oldBar] : options;

    let found: Layout | null = null;
    for (const bar of bars) {
      const crowded = crowding(bar.y);
      if (crowded === null) continue;
      const isOldBar = bar === oldBar;
      let cost = bar.price + Math.abs(bar.y - best) * 0.25 + crowded * 6 - (isOldBar ? LOYALTY : 0);
      // Bars of the same person at the same height would look like one long bar.
      for (const y of barsToAvoid) if (Math.abs(y - bar.y) < LANE - 3) cost += 150;

      const own: Segment[] = [];
      const links = everyone.map((person, i) => {
        const all = (i < parents.length ? parentLinks : childLinks)(person, ports[i]!, bar.y, near);
        const oldLink = isOldBar ? all.find((link) => link.name === old!.links[i]) : undefined;
        let chosen = all[0]!;
        let lowest = Infinity;
        for (const link of mustKeep && oldLink ? [oldLink] : all) {
          const base = link.cost + Math.abs(endOf(link) - middle) * 0.03 - (link === oldLink ? LOYALTY : 0);
          if (base >= lowest) continue;
          const price = base + priceOf(link.segments, own, lowest - base);
          if (price < lowest) [chosen, lowest] = [link, price];
        }
        own.push(...chosen.segments);
        cost += lowest;
        return chosen;
      });

      const ends = links.map(endOf);
      const barLine = segmentsOf([
        { x: Math.min(...ends), y: bar.y },
        { x: Math.max(...ends), y: bar.y },
      ]);
      cost += priceOf(barLine, own, Infinity);
      if (found && cost >= found.cost) continue;
      const arrows = new Set(family.children.filter((_id, i) => links[parents.length + i]!.hasArrow));
      const choice = { bar: bar.name, links: links.map((link) => link.name), arrows };
      found = { choice, ports, barY: bar.y, links, segments: [...own, ...barLine], cost };
    }
    return found!; // the best height itself is never too crowded
  }

  // Only families near something that changed need another look. Start from how things were, so that moving one person
  // doesn't rearrange everyone else.
  const changed: Area[] = [];
  for (const id of new Set([...people.keys(), ...(previous?.people.keys() ?? [])])) {
    const [was, is] = [previous?.people.get(id), people.get(id)];
    if (was && is && was.x === is.x && was.y === is.y && was.bottom === is.bottom) continue;
    for (const person of [was, is]) if (person) changed.push(areaOfPerson(person));
  }
  const noteChange = (was?: Layout, is?: Layout) => {
    for (const layout of [was, is]) if (layout) changed.push(...layout.segments.map(areaOfSegment));
  };
  const familyIds = new Set(families.map(({ id }) => id));
  for (const [id, was] of previous?.layouts ?? []) if (!familyIds.has(id)) noteChange(was);
  for (const family of families) {
    const was = previous?.layouts.get(family.id);
    if (!was) continue;
    const hasMoved = [...family.parents, ...family.children].some((id) => {
      const [before, now] = [previous!.people.get(id), people.get(id)!];
      return !before || before.x !== now.x || before.y !== now.y || before.bottom !== now.bottom;
    });
    const isSame =
      !hasMoved &&
      was.links.length === family.parents.length + family.children.length &&
      was.ports.every((port, i) => port === portsOf(family)[i]);
    const is = isSame ? was : layOut(family, was.choice, true);
    layouts.set(family.id, is);
    if (!isSame) noteChange(was, is);
  }

  for (let round = 0; round < MOST_ROUNDS; round++) {
    const areas = changed.splice(0);
    let hasChanged = false;
    for (const family of families) {
      const was = layouts.get(family.id);
      const reach = areaAround(family);
      if (was && ![...areas, ...changed].some((area) => overlaps(area, reach))) continue;
      const is = layOut(family, was?.choice);
      layouts.set(family.id, is);
      if (was?.choice.bar === is.choice.bar && was.choice.links.join() === is.choice.links.join()) continue;
      hasChanged = true;
      noteChange(was, is);
    }
    if (!hasChanged) break;
  }
  const routes = new Map<string, FamilyRoute>();
  for (const family of families) {
    const layout = layouts.get(family.id)!;
    const uprights = families
      .filter((other) => other !== family)
      .flatMap((other) => layouts.get(other.id)!.segments.filter((segment) => !segment.isFlat));
    const gaps = layout.segments
      .filter((segment) => segment.isFlat)
      .flatMap((flat) =>
        uprights
          .filter(({ at, from, to }) => at > flat.from && at < flat.to && flat.at > from + 4 && flat.at < to - 4)
          .map(({ at }) => ({ x: at, y: flat.at })),
      );
    routes.set(family.id, { ...joinUp(family, layout), barY: layout.barY, gaps });
  }
  return { routes, people, layouts, ranks };
}

/** Leaves out points that don't change the line. */
function tidy(points: Point[]): Point[] {
  const kept: Point[] = [];
  for (const point of points) {
    const last = kept.at(-1);
    if (last && last.x === point.x && last.y === point.y) continue;
    const before = kept.at(-2);
    const goesOn =
      before &&
      last &&
      ((before.x === last.x && last.x === point.x && (last.y - before.y) * (point.y - last.y) > 0) ||
        (before.y === last.y && last.y === point.y && (last.x - before.x) * (point.x - last.x) > 0));
    if (goesOn) kept.pop();
    kept.push(point);
  }
  return kept;
}

/** Divides a family's lines between its bracket and each child, so that each part can be clicked. */
function joinUp({ parents, children }: RouteRequest, { links, barY }: Layout): Pick<FamilyRoute, 'bracket' | 'branches'> {
  const fromBar = (link: Link) => [...link.points].reverse();
  const onBar = (x: number): Point => ({ x, y: barY });
  const branches = new Map<Id, RoutedBranch>();

  if (parents.length === 0) {
    const inOrder = [...links].sort((a, b) => endOf(a) - endOf(b));
    const around = tidy([...inOrder[0]!.points, ...fromBar(inOrder.at(-1)!)]);
    return { bracket: [around, ...inOrder.slice(1, -1).map((link) => tidy(link.points))], branches };
  }

  const hanging = children.map((id, i) => ({ id, link: links[parents.length + i]!, x: endOf(links[parents.length + i]!) }));
  const only = hanging[0];
  if (parents.length === 1 && only && hanging.length === 1) {
    branches.set(only.id, { lines: [tidy([...links[0]!.points, ...fromBar(only.link)])], hasArrow: only.link.hasArrow });
    return { bracket: [], branches };
  }

  const [first, last] = links.slice(0, parents.length).sort((a, b) => endOf(a) - endOf(b));
  const left = endOf(first!);
  const right = endOf(last ?? first!);
  const isPastLeft = hanging.some(({ x }) => x < left + CORNER);
  const isPastRight = hanging.some(({ x }) => x > right - CORNER);

  // A corner is only rounded where the bar ends. Where it goes on, or a child hangs, the lines meet at a right angle.
  let bracket: Point[][];
  let [startLeft, startRight] = [left, right];
  if (last) {
    const bar = [onBar(left), onBar(right)];
    if (isPastLeft && isPastRight) bracket = [first!.points, bar, last.points];
    else if (isPastLeft) bracket = [first!.points, [onBar(left), ...fromBar(last)]];
    else if (isPastRight) bracket = [[...first!.points, onBar(right)], last.points];
    else bracket = [[...first!.points, ...fromBar(last)]];
  } else {
    bracket = [[...first!.points]];
    if (hanging.every(({ x }) => x > left)) startRight = Math.min(left + 2 * CORNER, ...hanging.map(({ x }) => x));
    if (hanging.every(({ x }) => x < left)) startLeft = Math.max(left - 2 * CORNER, ...hanging.map(({ x }) => x));
    if (startRight > left) bracket[0]!.push(onBar(startRight));
    else if (startLeft < left) bracket[0]!.push(onBar(startLeft));
  }

  for (const { id, link, x } of hanging) {
    // Outside the parents, each child's part of the bar starts at the child before them, so that a click always means
    // the right child.
    let start = x;
    if (x > right) start = Math.max(startRight, ...hanging.filter((other) => other.x < x).map((other) => other.x));
    else if (x < left) start = Math.min(startLeft, ...hanging.filter((other) => other.x > x).map((other) => other.x));
    const goesOn = x > right ? hanging.some((other) => other.x > x) : x < left && hanging.some((other) => other.x < x);
    const lines = goesOn ? [[onBar(start), onBar(x)], fromBar(link)] : [[onBar(start), ...fromBar(link)]];
    branches.set(id, { lines: lines.map(tidy).filter((line) => line.length > 1), hasArrow: link.hasArrow });
  }
  return { bracket: bracket.map(tidy).filter((line) => line.length > 1), branches };
}
/** An SVG path along these points, with rounded corners. Horizontal parts are interrupted at the gaps. */
export function roundedPath(points: Point[], gaps: Point[] = []): string {
  const text = ({ x, y }: Point) => `${x.toFixed(1)} ${y.toFixed(1)}`;
  const distance = (a: Point, b: Point) => Math.hypot(b.x - a.x, b.y - a.y);
  const toward = (from: Point, to: Point, length: number): Point => {
    const t = length / (distance(from, to) || 1);
    return { x: from.x + (to.x - from.x) * t, y: from.y + (to.y - from.y) * t };
  };

  let from = points[0]!;
  let path = `M ${text(from)}`;
  for (let i = 1; i < points.length; i++) {
    const before = points[i - 1]!;
    const corner = points[i]!;
    const after = points[i + 1];
    const radius = after ? Math.min(CORNER, distance(before, corner) / 2, distance(corner, after) / 2) : 0;
    const end = toward(corner, before, radius);
    const direction = Math.sign(end.x - from.x);
    if (before.y === corner.y) {
      const crossed = gaps
        .filter(({ x, y }) => y === corner.y && (x - from.x) * direction > GAP && (end.x - x) * direction > GAP)
        .sort((a, b) => (a.x - b.x) * direction);
      for (const { x, y } of crossed) {
        path += ` L ${text({ x: x - direction * GAP, y })} M ${text({ x: x + direction * GAP, y })}`;
      }
    }
    path += ` L ${text(end)}`;
    if (!after) break;
    from = toward(corner, after, radius);
    path += ` Q ${text(corner)} ${text(from)}`;
  }
  return path;
}
