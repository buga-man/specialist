/**
 * Tests for host-core.mjs — the pi/omp host detection.
 * Pure functions, no I/O and no mocks.
 * Run: node --test hooks/lib/host-core.test.mjs
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { OMP_ONLY_MEMBERS, isOmpHost } from "./host-core.mjs";

test("host detection: an empty API is pi", () => {
  assert.equal(isOmpHost({}), false);
});

test("host detection: an API carrying a member of the set is omp", () => {
  for (const member of OMP_ONLY_MEMBERS) {
    assert.equal(isOmpHost({ [member]: () => {} }), true, member);
  }
});

test("host detection: an API carrying none of the members is pi", () => {
  const api = { on: () => {}, sendMessage: () => {}, exec: () => {} };
  assert.equal(isOmpHost(api), false);
  for (const member of OMP_ONLY_MEMBERS) {
    assert.equal(isOmpHost({ ...api, [member]: undefined }), false, member);
  }
});

test("host detection: a member that is not a function is pi — only registrations count", () => {
  assert.equal(isOmpHost({ registerLinkScheme: null }), false);
  assert.equal(isOmpHost({ registerLinkScheme: false }), false);
  assert.equal(isOmpHost({ registerLinkScheme: "register" }), false);
});

test("host detection: a real pi API — registerTool/registerCommand and friends — is pi", () => {
  const api = {
    on: () => {},
    sendMessage: () => {},
    exec: () => {},
    registerTool: () => {},
    registerCommand: () => {},
    registerShortcut: () => {},
    registerFlag: () => {},
    registerProvider: () => {},
  };
  assert.equal(isOmpHost(api), false);
  assert.ok(!OMP_ONLY_MEMBERS.includes("registerCommand"), "registerCommand is a plain pi member");
});

test("host detection: an unrelated member is pi", () => {
  assert.equal(isOmpHost({ registerLinkSchemes: () => {} }), false);
  assert.equal(isOmpHost({ on: () => {} }), false);
});

test("host detection: a missing API is pi — the wiring every host understands", () => {
  assert.equal(isOmpHost(null), false);
  assert.equal(isOmpHost(undefined), false);
  assert.equal(isOmpHost("not-an-api"), false);
});

test("host detection: the set is the union of the two former sets — narrowing it would split the hosts again", () => {
  // The members kb-gate.ts and product-gate.ts used to probe on their own. The
  // shared set keeps every one of them, so no host changes its verdict.
  const formerKbGate = [
    "registerLinkScheme",
    "registerTodoBackend",
    "registerComposerShape",
    "registerFileWriteFallback",
    "registerTranscriptPresenter",
  ];
  // registerCommand is deliberately NOT here: it is a member of plain pi's
  // ExtensionAPI as well, so probing it made every pi session read as omp and both
  // gate extensions took the omp wiring there — kb-gate and product-gate never fired.
  const formerProductGate = ["registerLinkScheme", "registerReloadHook"];
  for (const member of [...formerKbGate, ...formerProductGate]) {
    assert.ok(OMP_ONLY_MEMBERS.includes(member), member);
  }
});
