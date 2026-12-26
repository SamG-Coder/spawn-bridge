/** A list the way browsers hand them out. */
export class List extends Array {
  item(index) {
    return this[index] ?? null;
  }
}
