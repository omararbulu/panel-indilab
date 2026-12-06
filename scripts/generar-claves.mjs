// Genera valores aleatorios para ENCRYPTION_KEY y SESSION_SECRET.
import { randomBytes } from "node:crypto";

console.log("ENCRYPTION_KEY=" + randomBytes(32).toString("hex"));
console.log("SESSION_SECRET=" + randomBytes(32).toString("hex"));
console.log("\nCopia estas dos líneas en tu .env.local (y luego en Vercel).");
