export async function main(): Promise<void> {
  // Phase 1 seed data is added in Step 1.2.
  // This script is safe to run more than once.
}

const isDirectRun = process.argv[1]?.includes('seed');

if (isDirectRun) {
  main().catch((error: unknown) => {
    console.error(error);
    process.exit(1);
  });
}
