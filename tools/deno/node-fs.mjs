// Ersatz für die zwei Funktionen aus node:fs, die die Tests brauchen.
export const readFileSync = (pfad) => Deno.readTextFileSync(pfad);
export const readdirSync = (pfad) => [...Deno.readDirSync(pfad)].map((e) => e.name);
