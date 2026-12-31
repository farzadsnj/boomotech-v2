import { readFile } from "node:fs/promises";
import path from "node:path";
import { generate } from "otplib";

const detailsPath = path.resolve(process.cwd(), ".test-db", "admin-mfa.json");
const details = JSON.parse(await readFile(detailsPath, "utf8")) as { secret?: unknown };
if (typeof details.secret !== "string" || !details.secret) throw new Error("Prepare the isolated E2E database before requesting a test MFA code.");
console.log(await generate({ secret: details.secret }));
