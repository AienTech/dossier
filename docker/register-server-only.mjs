import Module from "node:module";
import { fileURLToPath } from "node:url";

const EMPTY_MODULE = fileURLToPath(new URL("../src/test/empty-module.ts", import.meta.url));
const originalResolveFilename = Module._resolveFilename;

Module._resolveFilename = function (request, parent, isMain, options) {
  if (request === "server-only") return EMPTY_MODULE;
  return originalResolveFilename.call(this, request, parent, isMain, options);
};
