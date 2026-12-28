// Ersatz für node:test, damit die Tests auch mit dem alten Deno aus RStudio laufen.
export default function test(name, fn) {
  Deno.test({ name, fn, sanitizeOps: false, sanitizeResources: false });
}
