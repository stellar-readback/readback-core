// Scaffold for CORE-4 and CORE-5. Not connected. No behaviour yet.
// Task: https://github.com/stellar-readback/readback-core/blob/main/ROADMAP.md#m1-correct-and-honest-results
// What belongs here: the counts of values with no label, in one place.
// Refactor first: `unshownItems` in `src/values.ts` walks all paths to count list items. The count of members needs the same walk.
// Make one walk that gives both counts. Do not add a second copy of the walk.

/**
 * What the labels of one described call do not show.
 *
 * Open question: does `InvocationView` get two new keys beside `omitted` and `unshownItems`, or one object?
 */
export interface LabelGaps {
  /** As now, and as the standard demands: parameters that no field shows, plus fields that point outside a list. */
  omitted: number;
  /** As now: list items that no field shows. */
  unshownItems: number;
  /**
   * CORE-4: members of a struct or a tuple that no field reaches, when a field reaches a different member of it.
   * Do not count the members of a parameter or a list item that is already in one of the counts above.
   *
   * Open question: a hidden member can be a struct with members. Draft: it counts as 1.
   */
  unshownMembers: number;
  /**
   * CORE-5: the part of `omitted` for fields that point outside a list. These are not values in the call.
   * `omitted` minus this number is the number of parameters with no label.
   */
  outsideFields: number;
}
