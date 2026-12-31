import assert from "node:assert/strict";
import { test } from "node:test";
import { check, speak, speakAll, type Person } from "../src/lines.ts";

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
  assert.equal(check("{p1} waves at the dog.", [boy], [], 7).ok, false);
});

test("a line has to answer, not point again", () => {
  assert.equal(check("Look at him. He holds the reins.", [boy], [], 20).ok, false);
  assert.equal(check("He holds the reins.", [boy], [], 20).ok, false);
  assert.equal(check("{p1} sits on a black and white pony.", [boy], [], 20).ok, true);
});

test("people outside a slot are refused, because their name could never change", () => {
  assert.equal(check("A boy sits in a toy fire engine.", [boy], [], 20).ok, false);
  assert.equal(check("{p1} and a woman wave at the car.", [boy], [], 20).ok, false);
  assert.equal(check("A baby elephant swings its trunk.", [boy], [], 20).ok, true);
});

test("a label is not an answer", () => {
  assert.equal(check("The scene changes to a driveway and a white house.", [boy], [], 20).ok, false);
  assert.equal(check("A large shark swims slowly across the frame in the deep sea.", [], [], 20).ok, false);
  assert.equal(check("African zebra sign.", [boy], [], 20).ok, false);
});

test("somebody described earlier in the video is not introduced again", () => {
  assert.deepEqual(speakAll(["{p1} climbs up.", "A dog runs past {p1}."], [boy]), ["A boy in a striped shirt climbs up.", "A dog runs past the boy in a striped shirt."]);
});

test("a name with dots does not start a new sentence", () => {
  assert.equal(speak("{p1} walks holding a basket.", [{ ...boy, name: "R.B.", confirmed: true }]), "R.B. walks holding a basket.");
  assert.equal(speak("A dog runs to {p1}.", [{ ...boy, name: "R.B.", confirmed: true }]), "A dog runs to R.B.");
});
