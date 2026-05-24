import fs from "fs"
import zlib from "zlib"

const FILE =
  "C:/Program Files (x86)/BimCom/BMWDTC.dat"

const buf =
  fs.readFileSync(FILE)

function ascii(txt) {
  return txt
    .replace(/[^\x20-\x7E]/g, ".")
}

const headers = []

for (
  let i = 0;
  i < buf.length - 2;
  i++
) {
  const b0 = buf[i]
  const b1 = buf[i + 1]

  if (
    (
      b0 === 0x78 &&
      (
        b1 === 0x9C ||
        b1 === 0xDA
      )
    )
    ||
    (
      b0 === 0x1F &&
      b1 === 0x8B
    )
  ) {
    headers.push(i)
  }
}

console.log("")
console.log(
  "HEADERS:",
  headers.length
)

for (
  let i = 0;
  i < Math.min(headers.length, 60);
  i++
) {
  const off =
    headers[i]

  console.log("")
  console.log(
    "=== HEADER ===",
    off
  )

  const next =
    headers[i + 1] || buf.length

  const distances = [
    512,
    1024,
    2048,
    4096,
    8192,
    Math.min(
      next - off,
      65536
    )
  ]

  for (const len of distances) {
    try {
      const slice =
        buf.slice(
          off,
          off + len
        )

      let out

      if (
        buf[off] === 0x1F &&
        buf[off + 1] === 0x8B
      ) {
        out =
          zlib.gunzipSync(slice)
      }
      else {
        out =
          zlib.inflateSync(slice)
      }

      const txt =
        ascii(
          out.toString("latin1")
        )

      console.log("")
      console.log(
        "SUCCESS LEN:",
        len
      )

      console.log(
        txt.slice(0, 1200)
      )

      if (
        txt.match(
          /\b(P|U|C|B)[0-9A-F]{4}\b/
        )
      ) {
        console.log("")
        console.log(
          ">>> DTC PATTERN FOUND <<<"
        )
      }

      if (
        txt.match(
          /BMW|ENGINE|AIRBAG|ABS|CAN|UDS/i
        )
      ) {
        console.log("")
        console.log(
          ">>> OEM TOKEN FOUND <<<"
        )
      }

      break
    }
    catch (err) {}
  }
}
