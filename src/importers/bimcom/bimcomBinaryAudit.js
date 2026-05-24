import fs from "fs"

const FILES = [
  "C:/Program Files (x86)/BimCom/BMWDTC.dat",
  "C:/Users/Dell/projects/auto-diagnostic-lab/bimcom-data/BMWDTC.dat"
]

function hex(buffer, start, len) {
  return Array.from(
    buffer.slice(start, start + len)
  )
  .map(v =>
    v.toString(16)
      .toUpperCase()
      .padStart(2, "0")
  )
  .join(" ")
}

function ascii(buffer, start, len) {
  return buffer
    .slice(start, start + len)
    .toString("latin1")
    .replace(/[^\x20-\x7E]/g, ".")
}

for (const file of FILES) {
  if (!fs.existsSync(file)) {
    console.log("[SKIP]", file)
    continue
  }

  console.log("")
  console.log("FILE:", file)

  const buf = fs.readFileSync(file)

  console.log("SIZE:", buf.length)

  console.log("")
  console.log("HEADER HEX:")
  console.log(hex(buf, 0, 128))

  console.log("")
  console.log("HEADER ASCII:")
  console.log(ascii(buf, 0, 128))

  console.log("")
  console.log("SEARCH TOKENS:")

  const tokens = [
    "BMW",
    "DTC",
    "ERROR",
    "FAULT",
    "P0",
    "U0",
    "ABS",
    "AIRBAG",
    "ENGINE",
    "CAN",
    "KWP",
    "UDS"
  ]

  for (const t of tokens) {
    const idx =
      buf.indexOf(Buffer.from(t))

    console.log(
      t,
      "=>",
      idx
    )
  }

  console.log("")
  console.log("ASCII WINDOW SCAN:")

  for (
    let i = 0;
    i < Math.min(buf.length, 4096);
    i += 128
  ) {
    console.log("")
    console.log(
      "OFFSET",
      i
    )

    console.log(
      ascii(buf, i, 96)
    )
  }
}
