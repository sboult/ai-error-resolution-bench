export function runValidate(
  loadAndValidate: () => unknown,
  entryPoint: string,
): never {
  try {
    loadAndValidate();
    console.log(`OK — config is valid (${entryPoint}).`);
    process.exit(0);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    console.error(message);
    process.exit(1);
  }
}
