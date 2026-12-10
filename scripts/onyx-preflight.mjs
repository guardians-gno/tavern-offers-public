import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import {readFile} from "node:fs/promises";
import {join} from "node:path";
import {query, rpc} from "../rpc.mjs";
import {deployer, onyx} from "../releases/onyx-v1/network.mjs";
import {candidateRealms} from "./candidate-network.mjs";

import measurement from "../releases/onyx-v2/demo-measurement.json" with {type:"json"};

const order = ["stamps", "foo721", "eventix", "book"];
const gasLimit = 150000000n;
const depositLimit = 20000000n;
const hash = bytes => createHash("sha256").update(bytes).digest("hex");
const gnot = n => n < 0n ? "-" + gnot(-n) : (n / 1000000n) + "." + (n % 1000000n).toString().padStart(6, "0");
const ugnot = coin => {
  assert.match(coin, /^\d+ugnot$/, "Expected a price in ugnot");
  return BigInt(coin.slice(0, -5));
};

export function budget(gas, storagePrice) {
  const units = BigInt(gas.gas);
  assert.ok(units > 0n);
  const fee = (gasLimit * ugnot(gas.price) + units - 1n) / units;
  const price = ugnot(storagePrice);
  return Object.fromEntries(Object.entries(measurement.activationBytes).map(([key, bytes]) =>
    [key, {fee, deposit: BigInt(bytes) * price}]));
}

export function nextStep(packages, balance, costs) {
  const hold = message => ({ready: false, message});
  const verified = pkg => pkg.status === "live" && pkg.review === "passed";
  if (!verified(packages.guardians))
    return hold("Wait for verified v1 Guardians.");
  if (packages.book.status !== "absent" && order.slice(0, -1).some(key => !verified(packages[key])))
    return hold("Inspect the existing Offers path and its collection dependencies.");
  for (const key of order) {
    const pkg = packages[key];
    if (verified(pkg)) continue;
    if (pkg.status === "absent") {
      const {deposit, fee} = costs[key];
      if (deposit > depositLimit) return hold("Review the storage deposit limit for " + pkg.path);
      if (balance < deposit + fee) return hold("Insufficient estimated funds for " + pkg.path);
      return {ready: true, message: "Ready to submit " + pkg.path};
    }
    return hold("Review the existing package before proceeding: " + pkg.path);
  }
  return {ready: true, message: "All four v2 realms are live and verified."};
}

export function reviewStatus(html, path) {
  const rows = (html.match(/<tr\b[^>]*>[\s\S]*?<\/tr>/gi) ?? [])
    .filter(row => row.includes(">" + path + "</a>"));
  if (!rows.length) return "unconfirmed";
  return rows.every(row => /<td>\s*passed\s*<\/td>/i.test(row)) ? "passed" : "inspect GPAS";
}

async function inspectPackage(read, path, directory, files) {
  const record = JSON.parse(await read("vm/qpkgmeta_json", path));
  assert.equal(record.path, path);
  if (record.status !== "live") return record;
  const names = Object.keys(files).filter(file => file.startsWith(path + "/"));
  assert.ok(names.length > 0);
  const remote = (await read("vm/qfile", path)).trim().split("\n").sort();
  assert.deepEqual(remote, names.map(file => file.slice(path.length + 1)).sort(), "File list differs at " + path);
  await Promise.all(names.map(async file => {
    const expected = await readFile(join(directory, file));
    assert.equal(hash(expected), files[file], "Local source differs at " + file);
    const source = await read("vm/qfile", file);
    if (file.endsWith("/gnomod.toml")) {
      const header = source.split(/^\s*\[addpkg\]\s*$/m)[0].trim().replaceAll("'", '"');
      assert.equal(header, expected.toString().trim(), "Module differs at " + file);
    } else assert.equal(hash(source), files[file], "Onyx source differs at " + file);
  }));
  const url = new URL("https://gpas.latest.testnets.gno.land/");
  url.searchParams.set("path", path);
  const response = await fetch(url, {signal: AbortSignal.timeout(20000)});
  assert.ok(response.ok, "Cannot read GPAS");
  return {...record, review: reviewStatus(await response.text(), path)};
}

export async function reviewCandidate(directory) {
  const bytes = await readFile(join(directory, "manifest.json"));
  assert.equal(hash(bytes), measurement.manifestSha256, "Remeasure storage for the new candidate manifest.");
  const manifest = JSON.parse(bytes);
  const archive = join(import.meta.dirname, "../releases/onyx-v1");
  const v1 = JSON.parse(await readFile(join(archive, "manifest.json")));
  const status = await rpc(onyx.rpc, "/status");
  assert.equal(status.node_info.network, onyx.chain);
  assert.equal(status.sync_info.catching_up, false);
  assert.equal(status.build_version, "v1.8.1-rc.1", "Remeasure storage for the current Onyx VM.");
  const height = status.sync_info.latest_block_height;
  assert.match(height, /^[1-9]\d*$/);
  const read = (path, data) => query(onyx.rpc, path, data, height);
  const [account, gas, storage, policy, limits, entries] = await Promise.all([
    read("auth/accounts/" + deployer).then(JSON.parse),
    read("auth/gasprice").then(JSON.parse),
    read("params/vm:p:storage_price").then(JSON.parse),
    read("params/vm:p:code_submission_policy").then(JSON.parse),
    rpc(onyx.rpc, "/consensus_params", {height}),
    Promise.all(Object.entries(candidateRealms).map(async ([key, path]) => {
      const pilot = key === "guardians";
      return [key, await inspectPackage(read, path, pilot ? archive : directory, pilot ? v1.files : manifest.files)];
    }))
  ]);
  assert.equal(account.BaseAccount.address, deployer);
  assert.equal(policy, "inert", "Review the changed submission policy.");
  assert.equal(limits.block_height, height);
  const maxGas = BigInt(limits.consensus_params.Block.MaxGas);
  assert.ok(maxGas === -1n || gasLimit <= maxGas, "Gas budget exceeds the block limit.");
  const coins = account.BaseAccount.coins.split(",").find(coin => /^\d+ugnot$/.test(coin));
  const balance = ugnot(coins ?? "0ugnot");
  const costs = budget(gas, storage);
  const packages = Object.fromEntries(entries);
  console.log(onyx.chain, "block", height, status.sync_info.latest_block_time, status.build_version);
  console.log("Deployer", deployer, "balance", gnot(balance), "test GNOT");
  for (const pkg of Object.values(packages)) console.log(pkg.path, pkg.status, pkg.review ?? "");
  console.log("Gas price", gas.price, "per", gas.gas, "gas; storage price", storage, "per byte");
  for (const [key, cost] of Object.entries(costs)) {
    console.log(candidateRealms[key], "planned fee", gnot(cost.fee), "estimated activation deposit", gnot(cost.deposit));
  }
  const next = nextStep(packages, balance, costs);
  const remaining = order.filter(key => packages[key].status === "absent");
  if (remaining.length) {
    const estimate = remaining.reduce((n,key) => n + costs[key].fee + costs[key].deposit, 0n);
    const ceiling = remaining.reduce((n,key) => n + costs[key].fee + depositLimit, 0n);
    console.log("Absent packages:", remaining.length, "estimated total", gnot(estimate), "remaining", gnot(balance - estimate));
    console.log("At the proposed deposit limits: maximum", gnot(ceiling), "remaining", gnot(balance - ceiling));
  }
  console.log(next.message);
  if (!next.ready) process.exitCode = 1;
}
