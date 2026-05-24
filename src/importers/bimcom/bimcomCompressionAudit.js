import fs from "fs"
import zlib from "zlib"

const FILE =
  "C:/Program Files (x86)/BimCom/BMWDTC.dat"

const buf =
  fs.readFileSync(FILE)

function hex(v) {
  return v
    .toString(16)
    .toUpperCase()
    .padStart(2, "0")
}

console.log("")
console.log("SIZE:", buf.length)

console.log("")
console.log("== SEARCH COMMON COMPRESSION HEADERS ==")

const patterns = [
  {
    name: "ZLIB_78_9C",
    bytes: [0x78,0x9C]
  },
  {
    name: "ZLIB_78_DA",
    bytes: [0x78,0xDA]
  },
  {
    name: "GZIP",
    bytes: [0x1F,0x8B]
  },
  {
    name: "ZIP_PK",
    bytes: [0x50,0x4B]
  }
]

for (const p of patterns) {
  let found = 0

  for (
    let i = 0;
    i < buf.length - p.bytes.length;
    i++
  ) {
    let ok = true

    for (
      let j = 0;
      j < p.bytes.length;
      j++
    ) {
      if (
        buf[i + j] !== p.bytes[j]
      ) {
        ok = false
        break
      }
    }

    if (ok) {
      console.log(
        p.name,
        "OFFSET",
        i
      )

      found++

      if (found >= 20) {
        break
      }
    }
  }

  if (!found) {
    console.log(
      p.name,
      "NOT FOUND"
    )
  }
}

console.log("")
console.log("== TRY ZLIB WINDOW EXTRACTION ==")

for (
  let i = 0;
  i < buf.length - 2;
  i++
) {
  if (
    buf[i] === 0x78 &&
    (
      buf[i + 1] === 0x9C ||
      buf[i + 1] === 0xDA
    )
  ) {
    console.log("")
    console.log(
      "TRY OFFSET:",
      i
    )

    try {
      const slice =
        buf.slice(i)

      const out =
        zlib.inflateSync(slice)

      console.log(
        "SUCCESS:",
        out.length
      )

      const ascii =
        out.toString("latin1")
          .replace(
            /[^\x20-\x7E]/g,
            "."
          )

      console.log("")
      console.log(
        ascii.slice(0, 2000)
      )

      break
    }
    catch (err) {
      console.log(
        "FAIL:",
        err.message
      )
    }
  }
}
