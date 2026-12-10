import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {createHash} from "node:crypto";
import {mkdtemp, readFile, readdir, rename, rm, writeFile} from "node:fs/promises";
import {tmpdir} from "node:os";
import {basename, dirname, join} from "node:path";
import {pathToFileURL} from "node:url";
import {deployer, onyx} from "../releases/onyx-v1/network.mjs";
import {candidateRealms} from "./candidate-network.mjs";

import demoReference from "../releases/onyx-v2/demo-drafts.json" with {type:"json"};
import measurement from "../releases/onyx-v2/demo-measurement.json" with {type:"json"};

const packages = {
  stamps: {realm: candidateRealms.stamps, name: "tavern_stamps", files: ["gnomod.toml", "stamps.gno"]},
  offers: {realm: candidateRealms.book, name: "tavern_offers", files: ["book.gno", "collections.gno", "gnomod.toml"]}
};

async function draftSpec(kind) {
  if (!Object.hasOwn(packages, kind)) throw Error("Expected stamps or offers");
  const reference = JSON.parse(await readFile(new URL(`../releases/onyx-v2/${kind}-draft-reference.json`, import.meta.url)));
  return {...packages[kind], reference};
}
const tools = join(import.meta.dirname, "../.tools/onyx");
const sha = bytes => createHash("sha256").update(bytes).digest("hex");

function verifyDraft(bytes, {realm, name, files, reference}) {
  const tx = JSON.parse(bytes);
  assert.equal(tx.signatures, null, "Expected an unsigned transaction");
  assert.equal(tx.memo, "");
  assert.deepEqual(tx.fee, {gas_wanted: reference.gasWanted, gas_fee: reference.fee});
  assert.equal(tx.msg.length, 1);
  const msg = tx.msg[0];
  assert.equal(msg["@type"], "/vm.m_addpkg");
  assert.equal(msg.creator, deployer);
  assert.equal(msg.package.path, realm);
  assert.equal(msg.package.name, name);
  assert.deepEqual(msg.package.files.map(file => file.name), files);
  assert.equal(msg.max_deposit, reference.maxDeposit);
  assert.equal(msg.send, "");
  assert.equal(sha(bytes), reference.unsignedFileSha256, "Unsigned file differs from the reviewed draft");
  assert.equal(reference.chainId, onyx.chain);

  const sdkArgs = reference.historicalSignBytesSha256
    ? [reference.chainId, reference.accountNumber, reference.sequence] : ["--validate-only"];
  const digest = execFileSync("go", [
    "run", join(import.meta.dirname, "check-stamps-amino.go"),
    ...sdkArgs
  ], {cwd: join(tools, "gno"), input: bytes, encoding: "utf8", env: {...process.env, GOPROXY: "off", GOTOOLCHAIN: "local"}});
  if (reference.historicalSignBytesSha256) assert.equal(digest.trim(), reference.historicalSignBytesSha256, "Historical sign bytes differ");
  return msg.package.files;
}

async function readManifest(directory, reference) {
  const bytes = await readFile(join(directory, "manifest.json"));
  assert.equal(sha(bytes), reference.manifestSha256, "Candidate manifest differs from the reviewed release");
  const manifest = JSON.parse(bytes);
  assert.equal(manifest.targetChain, reference.chainId);
  return manifest;
}

async function verifyPayload(bytes, spec, manifest, directory) {
  for (const file of verifyDraft(bytes, spec)) {
    const path = spec.realm + "/" + file.name;
    assert.equal(sha(file.body), manifest.files[path], path);
    assert.deepEqual(Buffer.from(file.body), await readFile(join(directory, path)), path);
  }
}

async function generateDraft(directory, target, spec, manifest) {
  const {realm, reference} = spec;
  const home = await mkdtemp(join(tmpdir(), "tavern-public-key-"));
  const gnokey = join(tools, "bin/gnokey");
  try {
    execFileSync(gnokey, ["add", "bech32", "-home", home, "-pubkey", reference.publicKey, "deployer"]);
    const bytes = execFileSync(gnokey, [
      "maketx", "addpkg", "-broadcast=false", "-home", home, "-pkgdir", join(directory, realm),
      "-pkgpath", realm, "-gas-wanted", reference.gasWanted, "-gas-fee", reference.fee,
      "-max-deposit", reference.maxDeposit, deployer
    ]);
    await verifyPayload(bytes, spec, manifest, directory);
    await writeFile(target, bytes, {flag:"wx"});
  } finally {
    await rm(home, {recursive:true, force:true});
  }
}

export async function generateUnsignedPackage(directory, kind) {
  const spec = await draftSpec(kind);
  const manifest = await readManifest(directory, spec.reference);
  const output = join(directory, kind + ".unsigned.json");
  await generateDraft(directory, output, spec, manifest);
  console.log(spec.reference.unsignedFileSha256, output);
}

async function demoSpecs(directory) {
  assert.equal(demoReference.manifestSha256, measurement.manifestSha256);
  const manifest = await readManifest(directory, demoReference);
  const specs = ["stamps", "foo721", "eventix", "offers"].map(kind => {
    const realm = candidateRealms[kind === "offers" ? "book" : kind];
    const files = Object.keys(manifest.files).filter(path => dirname(path) === realm).map(path => basename(path)).sort();
    const reference = {...demoReference, unsignedFileSha256:demoReference.unsignedSha256[kind]};
    return {filename:kind + ".unsigned.json", realm, name:basename(realm), files, reference};
  });
  assert.deepEqual(specs.map(spec => spec.realm), manifest.packages);
  return {manifest, specs};
}

export async function generateDemoDrafts(directory) {
  const {manifest, specs} = await demoSpecs(directory);
  const staging = await mkdtemp(join(directory, ".unsigned-"));
  const target = join(directory, "unsigned");
  try {
    for (const spec of specs) {
      await generateDraft(directory, join(staging, spec.filename), spec, manifest);
    }
    await rename(staging, target);
  } finally {
    await rm(staging, {recursive:true, force:true});
  }
  for (const spec of specs) console.log(spec.reference.unsignedFileSha256, join(target, spec.filename));
}

async function verifyDemoDrafts(directory) {
  const {manifest, specs} = await demoSpecs(directory);
  const target = join(directory, "unsigned");
  assert.deepEqual((await readdir(target)).sort(), specs.map(spec => spec.filename).sort());
  for (const spec of specs) {
    const path = join(target, spec.filename);
    await verifyPayload(await readFile(path), spec, manifest, directory);
    console.log(spec.reference.unsignedFileSha256, path);
  }
}

export async function verifyUnsignedFile(kind, path) {
  const spec = await draftSpec(kind);
  verifyDraft(await readFile(path), spec);
  console.log(spec.reference.unsignedFileSha256, path);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  if (process.argv.length !== 4) throw Error("Expected package name and unsigned file path");
  if (process.argv[2] === "demo") await verifyDemoDrafts(process.argv[3]);
  else await verifyUnsignedFile(process.argv[2], process.argv[3]);
}
