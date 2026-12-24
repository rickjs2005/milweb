/**
 * Which point of one shape becomes which point of another. Every shape has as many points as every
 * other, and each is put in the same order by where its points are: the half furthest one way
 * first, of each half the half furthest another way, and so on down to single points. The point in a
 * place of the list is then the one in the same part of any shape — the leftmost of the top of the
 * right —, and a change of shape is every point going to its own number. Neighbours stay neighbours:
 * a shape comes undone in streams and not as noise.
 *
 * It is the idea of a space-filling curve (Morton's) made on how many points there are to each side
 * and not on how far they are: two clouds as unlike as a brain and a galaxy still split into equal
 * halves at every step, and never drift out of step along the list.
 */

/** Across the picture first, then up, then into it: the axes the eye tells apart best come first. */
const AXES = [2, 1, 0] as const;

/**
 * Orders the points of `position` (x, y, z each) a little at a time: each `next()` does about
 * `slice` points' worth of work, and the last gives the order — the index of the point in each
 * place of the list. Made in slices so that a floor that is on stage does not miss a frame for it.
 */
export function* ordering(position: Float32Array, slice = 6000): Generator<void, Uint32Array, void> {
  const count = position.length / 3;
  const order = new Uint32Array(count);
  for (let i = 0; i < count; i += 1) order[i] = i;
  // Each part still to be split: from, to, how many times it has been.
  const waiting: number[] = [0, count, 0];
  let spent = 0;
  while (waiting.length > 0) {
    const depth = waiting.pop()!;
    const to = waiting.pop()!;
    const from = waiting.pop()!;
    if (to - from < 2) continue;
    const half = from + ((to - from) >> 1);
    split(order, position, from, to - 1, half, AXES[depth % AXES.length]!);
    waiting.push(half, to, depth + 1, from, half, depth + 1);
    spent += to - from;
    if (spent >= slice) {
      spent = 0;
      yield;
    }
  }
  return order;
}

/** The order all at once. */
export function ordered(position: Float32Array): Uint32Array {
  const steps = ordering(position, Infinity);
  let step = steps.next();
  while (!step.done) step = steps.next();
  return step.value;
}

/** Puts the part's `middle`th point along `axis` in its place, those before it to its left and the rest to its right. */
function split(order: Uint32Array, position: Float32Array, from: number, to: number, middle: number, axis: number): void {
  let low = from;
  let high = to;
  while (low < high) {
    // The middle one of three: a part already in order is not the worst case.
    const a = position[order[low]! * 3 + axis]!;
    const b = position[order[(low + high) >> 1]! * 3 + axis]!;
    const c = position[order[high]! * 3 + axis]!;
    const pivot = Math.max(Math.min(a, b), Math.min(Math.max(a, b), c));
    let i = low;
    let j = high;
    while (i <= j) {
      while (position[order[i]! * 3 + axis]! < pivot) i += 1;
      while (position[order[j]! * 3 + axis]! > pivot) j -= 1;
      if (i <= j) {
        const held = order[i]!;
        order[i] = order[j]!;
        order[j] = held;
        i += 1;
        j -= 1;
      }
    }
    if (middle <= j) high = j;
    else if (middle >= i) low = i;
    else return;
  }
}
