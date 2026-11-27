/**
 * Types for the falcon-fees JSON API.
 *
 * Mirrors falcon-fees' API.md (the service is private; the README of this
 * package lists the endpoints). Field names are the contract's field names;
 * do not rename or add fields here without changing the service first.
 * Nulls are normal everywhere the contract says they may appear.
 *
 * One optional field is read here ahead of the service: `fees_withheld` on
 * the drop-off list and the quote (see `FeesWithheld`). Absent means false.
 */
export {};
