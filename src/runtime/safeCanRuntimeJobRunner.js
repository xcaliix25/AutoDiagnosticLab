import { buildSafeCanRuntimeJob } from "./transport/canSocketTransport.js"
import { closeIsotpRuntimePool } from "./can/isotpRuntime.js"

const jobs = [
  {
    name: "READ_BOOST_DID_SAFE",
    payload: {
      ecu_code: "DME",
      canonical_key: "boost",
      service_code: "0x22",
      did: "0x010B"
    }
  },
  {
    name: "BLOCK_AIRBAG_WRITE",
    payload: {
      ecu_code: "SRS",
      canonical_key: "airbag_driver_stage_1",
      service_code: "0x2E",
      did: "0xF190"
    }
  }
]

async function main() {
  for (const job of jobs) {
    const result = await buildSafeCanRuntimeJob(job.payload, {
      dryRun: true,
      interfaceName: "can0"
    })

    console.log("")
    console.log(`== ${job.name} ==`)
    console.dir(result, { depth: null })
  }

  await closeIsotpRuntimePool()
}

main().catch(async (err) => {
  console.error("[FAIL]", err)

  try {
    await closeIsotpRuntimePool()
  } catch {}

  process.exitCode = 1
})
