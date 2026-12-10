import {pathToFileURL} from "node:url";
import {generateUnsignedPackage, verifyUnsignedFile} from "./unsigned-package.mjs";

export const generateUnsignedStamps = directory => generateUnsignedPackage(directory, "stamps");

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  if (process.argv.length !== 3) throw Error("Usage: npm run stamps:verify -- <unsigned-file>");
  await verifyUnsignedFile("stamps", process.argv[2]);
}
