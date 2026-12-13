import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {createHash} from "node:crypto";
import {cp, mkdir, mkdtemp, readFile, readdir, rm, writeFile} from "node:fs/promises";
import {tmpdir} from "node:os";
import {dirname, join, resolve} from "node:path";
import {candidateRealms as onyxRealms, demoWallets} from "./candidate-network.mjs";
import {onyx} from "../releases/onyx-v1/network.mjs";

import mainnetManifest from "../releases/mainnet-v2/manifest.json" with {type:"json"};

const unsignedFlag = process.argv.slice(2).find(arg => arg.startsWith("--unsigned-"));
const unsignedKind = unsignedFlag?.slice("--unsigned-".length);
if (unsignedFlag && (process.argv.length !== 3 || !["stamps", "offers", "demo", "mainnet"].includes(unsignedKind))) {
  throw Error("Choose --unsigned-mainnet, --unsigned-demo, --unsigned-stamps or --unsigned-offers.");
}
const root = resolve(import.meta.dirname, "..");
const archive = join(root, "releases/onyx-v1");
const previous = JSON.parse(await readFile(join(archive, "manifest.json"), "utf8"));
// The two hash-pinned historical drafts remain reproducible via their explicit commands.
const historicalDraft = unsignedKind === "stamps" || unsignedKind === "offers";
const partners = !historicalDraft;
const mainnet = unsignedKind === "mainnet";
const chain = mainnet ? mainnetManifest.targetChain : onyx.chain;
const realms = mainnet ? {...onyxRealms, guardians: mainnetManifest.dependencies.guardians} : onyxRealms;
const packages = [["realms/stamps", realms.stamps],
  ...(partners ? [["integrations/onyx-demo/foo721", realms.foo721], ["integrations/onyx-demo/eventix", realms.eventix]] : []),
  ["realms/offerbook", realms.book]];

const sha = bytes => createHash("sha256").update(bytes).digest("hex");
const work = await mkdtemp(join(tmpdir(), "tavern-candidate-"));
const files = {};
try {
  const tools = join(root, ".tools/onyx");
  const gnoRoot = join(tools,"gno");
  await mkdir(join(work, "gno.land"), {recursive:true});
  await cp(join(gnoRoot, "examples/gno.land/p"), join(work, "gno.land/p"), {recursive:true});
  await writeFile(join(work, "gnowork.toml"), "");

  const guardianDir = mainnet ? join(root, "releases/guardians-mainnet") : join(archive, realms.guardians);
  const guardianTarget = join(work, realms.guardians);
  if (mainnet) {
    await cp(guardianDir, guardianTarget, {recursive:true});
    assert.ok((await readFile(join(guardianTarget, "gnomod.toml"), "utf8")).split("\n").includes('module = "' + realms.guardians + '"'));
  } else {
    const dependencyFiles = Object.keys(previous.files).filter(path=>path.startsWith(realms.guardians+"/")).sort();
    assert.deepEqual((await readdir(guardianDir)).map(name=>realms.guardians+"/"+name).sort(), dependencyFiles);
    await mkdir(guardianTarget, {recursive:true});
    for (const path of dependencyFiles) {
      const bytes = await readFile(join(archive,path));
      assert.equal(sha(bytes), previous.files[path], "Archived dependency differs at "+path);
      await writeFile(join(work,path), bytes);
    }
  }

  const imports = new Map([
    ["gno.land/r/guardians", realms.guardians],
    ["gno.land/r/demo/foo721", realms.foo721],
    ["gno.land/r/jjoptimist/eventix", realms.eventix],
    ["gno.land/r/tavern_stamps", realms.stamps],
    ["gno.land/r/tavern_offers", realms.book]
  ]);
  for (const [directory, realm] of packages) {
    const source = join(root,directory);
    await mkdir(join(work,realm), {recursive:true});
    const sources = new Map((await readdir(source)).sort().map(name => [name, join(source, name)]));
    if (partners && realm === realms.book) {
      for (const name of ["applications.gno", "collections.gno"]) sources.set(name, join(root, "integrations/partners", name));
    }
    if (realm === realms.eventix) sources.set("resale.gno", join(root, "integrations/partners/eventix/resale.gno"));
    for (const [name, file] of sources) {
      if (name!=="gnomod.toml" && !name.endsWith(".gno")) continue;
      const path = realm+"/"+name;
      let code = await readFile(file,"utf8");
      for (const [before, after] of imports) code = code.replaceAll('"'+before+'"','"'+after+'"');
      code = code.replaceAll("DEMO_SAMPLE_OWNER", demoWallets.sampleOwner).replaceAll("LOCAL_REVIEWER", demoWallets.reviewer);
      if (name==="gnomod.toml") assert.ok(code.split("\n").includes('module = "'+realm+'"'), "Unexpected module in "+path);
      await writeFile(join(work,path), code);
      if (!name.endsWith("_test.gno")) files[path] = sha(code);
    }
  }
  const paths = packages.map(([,realm])=>"./"+realm);
  const options = {cwd:work, stdio:"inherit", env:{...process.env, GNOROOT:gnoRoot, GNOHOME:join(work,".gno")}};
  for (const action of ["lint","test"]) execFileSync(join(tools,"bin/gno"),[action,...paths],options);

  const build = join(root, "build");
  await mkdir(build, {recursive:true});
  const out = await mkdtemp(join(build,mainnet ? "mainnet-v2-" : "onyx-v2-"));
  try {
    for (const path of Object.keys(files)) {
      await mkdir(dirname(join(out,path)), {recursive:true});
      await cp(join(work,path),join(out,path));
    }
    const manifest = {status:"local-candidate",targetChain:chain,dependencies:{guardians:realms.guardians},
      packages:packages.map(([,realm]) => realm), ...(partners ? {wallets:demoWallets} : {}), files};
    if (mainnet) assert.deepEqual(manifest, mainnetManifest, "Mainnet build differs from the reviewed sources");
    await writeFile(join(out,"manifest.json"), JSON.stringify(manifest,null,2)+"\n");
  } catch(error) {
    await rm(out,{recursive:true,force:true});
    throw error;
  }
  console.log(historicalDraft ? "Historical two-realm draft (archival only):" : "Verified local candidate:", out);
  if (process.argv.includes("--verify-demo")) {
    const {verifyDemo} = await import("./verify-demo.mjs");
    await verifyDemo(out);
  }
  if (unsignedKind === "demo" || mainnet) {
    const {generateDemoDrafts} = await import("./unsigned-package.mjs");
    await generateDemoDrafts(out, mainnet ? "mainnet" : "demo");
  }
  if (historicalDraft) {
    const {generateUnsignedPackage} = await import("./unsigned-package.mjs");
    await generateUnsignedPackage(out, unsignedKind);
  }
  if (process.argv.includes("--preflight")) {
    const {reviewCandidate} = await import("./onyx-preflight.mjs");
    await reviewCandidate(out);
  }
  if(process.argv.includes("--market")){
    if(process.env.TAVERN_PUBLIC_ORIGIN || process.env.TAVERN_ONYX_REALMS || process.env.TAVERN_GUARDIANS_LOCAL)
      throw Error("The candidate market requires a disposable local configuration.");
    process.env.TAVERN_CANDIDATE_DIR=out;
    process.env.PORT ||= "5318";
  }
} finally {
  await rm(work,{recursive:true,force:true});
}

if(process.argv.includes("--market"))await import("../server.mjs");
