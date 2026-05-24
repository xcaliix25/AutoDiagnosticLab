import fs from "fs"

const INPUT = "./data/cache/includes__ecutypesEN.json"

const out = []

const vendorHints = [
  "bosch",
  "siemens",
  "delphi",
  "trw",
  "teves",
  "continental",
  "denso",
  "hitachi",
  "marelli"
]

function normalize(v) {
  return String(v || "").trim()
}

function detectVendor(text) {
  const lower = text.toLowerCase()

  for (const vendor of vendorHints) {
    if (lower.includes(vendor)) {
      return vendor
    }
  }

  return "unknown"
}

function detectProtocol(text) {
  const lower = text.toLowerCase()

  if (lower.includes("uds")) return "UDS"
  if (lower.includes("kwp")) return "KWP2000"
  if (lower.includes("can")) return "CAN"

  return "unknown"
}

const raw = JSON.parse(fs.readFileSync(INPUT, "utf8"))

for (const row of raw) {
  const key = normalize(row.key)
  const value = normalize(row.value)

  const split = value.split("|")

  const shortLabel = normalize(split[0])
  const description = normalize(split[1])

  const protocol = detectProtocol(value)
  const vendor = detectVendor(value)

  out.push({
    ecu_code: key,
    variant_key: key,
    display_name: shortLabel,
    description,
    vendor,
    protocol,
    source: "bimcom:ecutypesEN"
  })
}

fs.writeFileSync(
  "./data/generated-ecu-variants.json",
  JSON.stringify(out, null, 2)
)

console.log("")
console.log("Generated:", out.length)
console.log("Output: data/generated-ecu-variants.json")

console.log("")
console.log("Sample:")
console.dir(out.slice(0, 20), { depth: null })
