import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import measurement from "../releases/onyx-v2/demo-measurement.json" with {type:"json"};
import {candidateRealms} from "./candidate-network.mjs";
import {execFileSync} from "node:child_process";
import {mkdtemp, readFile, realpath, rm, writeFile} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join, resolve} from "node:path";

export async function verifyDemo(directory) {
  const root = resolve(import.meta.dirname, "..");
  const upstream = await realpath(join(root, ".tools/onyx/gno"));
  const temp = await mkdtemp(join(tmpdir(), "tavern-demo-vm-"));
  try {
    const sha = bytes => createHash("sha256").update(bytes).digest("hex");
    const bytes = await readFile(join(directory, "manifest.json"));
    assert.equal(sha(bytes), measurement.manifestSha256, "Recheck the demo measurement reference for this manifest.");
    assert.equal(execFileSync("git", ["rev-parse", "HEAD"], {cwd:upstream,encoding:"utf8"}).trim(), measurement.vmRevision);
    const manifest = JSON.parse(bytes);
    for (const [file, digest] of Object.entries(manifest.files)) {
      assert.equal(sha(await readFile(join(directory,file))), digest, file);
    }
    const overlay = join(temp, "overlay.json");
    await writeFile(overlay, JSON.stringify({Replace:{
      [join(upstream, "gno.land/pkg/sdk/vm/tavern_demo_test.go")]: join(root, "scripts/onyx-vm/verify_demo_test.go")
    }}));
    execFileSync("go", ["test", "-overlay", overlay, "-vet=off", "-count=1", "-run", "^TestTavernDemoCandidate$", "-v", "./gno.land/pkg/sdk/vm"], {
      cwd:upstream, stdio:"inherit", env:{...process.env, TAVERN_BUILD:resolve(directory), TAVERN_ARCHIVE:join(root, "releases/onyx-v1")}
    });
    const result = JSON.parse(await readFile(join(directory, "activation-bytes.json")));
    const expected = Object.fromEntries(Object.entries(measurement.activationBytes)
      .map(([key, bytes]) => [candidateRealms[key].split("/").at(-1), bytes]));
    assert.deepEqual(result, expected, "VM activation deposits differ from the reviewed candidate.");
  } finally {
    await rm(temp, {recursive:true, force:true});
  }
}
