import assert from "node:assert/strict";
import { test } from "node:test";
import { check, speak, type Person } from "../src/lines.ts";

const boy: Person = { id: "p1", looks: "a boy in a striped shirt", confirmed: false };

test("someone nobody has named is described, then referred back to", () => {
  assert.equal(speak("{p1} climbs up. {p1} waves.", [boy]), "A boy in a striped shirt climbs up. The boy in a striped shirt waves.");
});

test("a confirmed name replaces the description everywhere", () => {
  assert.equal(speak("{p1} climbs up. {p1} waves.", [{ ...boy, name: "Pam", confirmed: true }]), "Pam climbs up. Pam waves.");
});

test("a suggested name is never spoken before the family confirms it", () => {
  assert.doesNotMatch(speak("{p1} waves.", [{ ...boy, name: "Pam" }]), /Pam/);
});

test("the model cannot write a name itself", () => {
  assert.equal(check("Pam waves.", [boy], ["Pam"], 20).ok, false);
  assert.equal(check("{p1} opens a pamphlet.", [boy], ["Pam"], 20).ok, true);
});

test("rejects feelings, unknown people and lines that are too long", () => {
  assert.equal(check("{p1} happily waves.", [boy], [], 20).ok, false);
  assert.equal(check("{p9} waves.", [boy], [], 20).ok, false);
  assert.equal(check("{p1} waves at the dog.", [boy], [], 5).ok, false);
});

test("a line has to answer, not point again", () => {
  assert.equal(check("Look at him. He holds the reins.", [boy], [], 20).ok, false);
  assert.equal(check("He holds the reins.", [boy], [], 20).ok, false);
  assert.equal(check("{p1} sits on a black and white pony.", [boy], [], 20).ok, true);
});
