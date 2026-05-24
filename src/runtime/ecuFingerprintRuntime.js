import { buildSafeCanRuntimeJob } from "./transport/canSocketTransport.js"

const IDENTIFIERS = [
  {
    key: "VIN",
    did: "0xF190"
  },
  {
    key: "HW_NUMBER",
    did: "0xF191"
  },
  {
    key: "SW_NUMBER",
    did: "0xF188"
  },
  {
    key: "SUPPLIER",
    did: "0xF197"
  },
  {
    key: "ECU_NAME",
    did: "0xF18C"
  }
]

export async function buildEcuFingerprintRuntime({
  ecu_code = "DME"
} = {}) {

  const jobs = []

  for (const id of IDENTIFIERS) {

    const result =
      await buildSafeCanRuntimeJob({
        ecu_code,
        canonical_key: id.key,
        service_code: "0x22",
        did: id.did
      }, {
        dryRun: true
      })

    jobs.push({
      identifier: id,
      runtime: result
    })
  }

  return {
    ok: true,
    ecu_code,
    jobs
  }
}

async function main() {

  const result =
    await buildEcuFingerprintRuntime({
      ecu_code: "DME"
    })

  console.dir(result, {
    depth: null
  })
}

main().catch((err) => {
  console.error("[FAIL]", err)
  process.exitCode = 1
})
