import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import { getPixabayApiKey } from "../src/providers/providerKeyFiles.js";
import { isPixabayConfigured, pixabaySearchAndDownload } from "../src/providers/adapters/pixabayAdapter.js";

const key = getPixabayApiKey();
console.log("configured", isPixabayConfigured(), "keyLen", key?.length || 0);
const dest = path.join(os.tmpdir(), "pixabay-smoke.jpg");
const r = await pixabaySearchAndDownload("developer laptop workspace", dest);
console.log("ok", r.photoId, fs.statSync(r.localPath).size, r.attribution.author);
