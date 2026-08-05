import { IModelHost, SnapshotDb } from "@itwin/core-backend";

async function main() {
  await IModelHost.startup({ profileName: `frag-verify-${process.pid}` });
  const db = SnapshotDb.openFile(process.argv[2] ?? "output/school_arq.bim");
  try {
    // Element counts per dynamic class.
    const byClass = db.createQueryReader(
      "SELECT ec_classname(ECClassId) AS className, COUNT(*) AS n FROM bis.PhysicalElement GROUP BY ECClassId ORDER BY n DESC"
    );
    console.log("Elements per dynamic class:");
    for await (const row of byClass) {
      console.log(`  ${row.className}: ${row.n}`);
    }

    // Aspect sanity check + one sample row.
    const aspects = db.createQueryReader(
      "SELECT COUNT(*) AS n FROM FragDynamic.FragSourceAspect"
    );
    for await (const row of aspects) {
      console.log(`FragSourceAspect rows: ${row.n}`);
    }

    const sample = db.createQueryReader(
      "SELECT Category, SampleId, SourceId, MaterialName FROM FragDynamic.FragSourceAspect LIMIT 3"
    );
    console.log("Sample aspects:");
    for await (const row of sample) {
      console.log(`  ${JSON.stringify(row.toRow())}`);
    }
  } finally {
    db.close();
    await IModelHost.shutdown();
  }
}

main().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
