import assert from "node:assert/strict";
import test from "node:test";
import {budget, nextStep, reviewStatus} from "./scripts/onyx-preflight.mjs";

const costs = budget({gas: "1000", price: "1ugnot"}, "100ugnot");
const ample = 81609100n;
const absent = {status: "absent"};
const live = {status: "live", review: "passed"};

function stage(stamps, book, balance = ample, guardians = live) {
  return nextStep({guardians, foo721: live, eventix: live, stamps: {path: "stamps", ...stamps}, book: {path: "book", ...book}}, balance, costs);
}

test("budget tracks the release measurement and rounds fractional gas fees up", () => {
  assert.deepEqual(costs.stamps, {fee: 150000n, deposit: 1280300n});
  assert.deepEqual(costs.book, {fee: 150000n, deposit: 4097800n});
  assert.equal(budget({gas: "7", price: "1ugnot"}, "200ugnot").book.fee, 21428572n);
  assert.throws(() => budget({gas: "0", price: "1ugnot"}, "100ugnot"));
});

test("the next submission requires verified dependencies and an empty path", () => {
  assert.deepEqual(stage(absent, absent), {ready: true, message: "Ready to submit stamps"});
  assert.deepEqual(stage(live, absent), {ready: true, message: "Ready to submit book"});
  assert.equal(stage(live, live, 0n).message, "All four v2 realms are live and verified.");
  assert.equal(stage(absent, absent, ample, {status: "live"}).ready, false);
  for (const occupied of [{status: "inert"}, {status: "live", review: "unconfirmed"}, {status: "unknown"}]) {
    assert.equal(stage(occupied, absent).ready, false);
    assert.equal(stage(live, occupied).ready, false);
  }
  assert.equal(stage(absent, live).ready, false);
});

test("budget checks the next stage's estimated funds and deposit ceiling", () => {
  assert.equal(stage(live, absent, 4247800n).ready, true);
  assert.equal(stage(live, absent, 4247799n).ready, false);
  const costly = budget({gas: "1000", price: "1ugnot"}, "2000ugnot");
  assert.equal(nextStep({guardians: live, foo721:live, eventix:live, stamps: absent, book: absent}, ample, costly).ready, false);
});

test("GPAS needs a pass on the exact package row without a conflicting verdict", () => {
  const row = (path, status) => '<tr><td><a>' + path + '</a></td><td>' + status + '</td></tr>';
  assert.equal(reviewStatus(row("other", "passed"), "stamps"), "unconfirmed");
  assert.equal(reviewStatus(row("stamps", "passed"), "stamps"), "passed");
  assert.equal(reviewStatus(row("stamps", "passed") + row("stamps", "reviewing"), "stamps"), "inspect GPAS");
});

test("Offers waits for both demo realms to pass source and GPAS checks", () => {
  const packages = {guardians:live, stamps:live, foo721:{...absent,path:"foo721"}, eventix:{...absent,path:"eventix"}, book:absent};
  assert.equal(nextStep(packages, ample, costs).message, "Ready to submit foo721");
  packages.foo721 = live;
  assert.equal(nextStep(packages, ample, costs).message, "Ready to submit eventix");
  packages.eventix = {status:"live",review:"unconfirmed",path:"eventix"};
  assert.equal(nextStep(packages, ample, costs).ready, false);
  assert.equal(costs.foo721.deposit, 1303600n);
  assert.equal(costs.eventix.deposit, 1307700n);
});
