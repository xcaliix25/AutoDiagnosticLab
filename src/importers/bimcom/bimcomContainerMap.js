import fs from "fs"

const FILE =
  "C:/Program Files (x86)/BimCom/BMWDTC.dat"

const buf =
  fs.readFileSync(FILE)

function u32le(off) {
  return buf.readUInt32LE(off)
}

function hexSlice(off, len) {
  return Array.from(
    buf.slice(off, off + len)
  )
  .map(v =>
    v.toString(16)
      .toUpperCase()
      .padStart(2, "0")
  )
  .join(" ")
}

console.log("")
console.log("SIZE:", buf.length)

console.log("")
console.log("== HEADER DWORD MAP ==")

for (
  let i = 0;
  i < 256;
  i += 4
) {
  try {
    console.log(
      i.toString().padStart(4, " "),
      "=>",
      u32le(i),
      "|",
      hexSlice(i, 16)
    )
  }
  catch {}
}

console.log("")
console.log("== POSSIBLE OFFSET TABLES ==")

for (
  let i = 0;
  i < 16384;
  i += 4
) {
  try {
    const v =
      u32le(i)

    if (
      v > 0 &&
      v < buf.length
    ) {
      const b0 = buf[v]
      const b1 = buf[v + 1]

      const zlib =
        b0 === 0x78 &&
        (
          b1 === 0x9C ||
          b1 === 0xDA
        )

      const gzip =
        b0 === 0x1F &&
        b1 === 0x8B

      const zip =
        b0 === 0x50 &&
        b1 === 0x4B

      if (
        zlib ||
        gzip ||
        zip
      ) {
        console.log(
          "PTR@",
          i,
          "=>",
          v,
          "|",
          zlib
            ? "ZLIB"
            : gzip
              ? "GZIP"
              : "ZIP"
        )
      }
    }
  }
  catch {}
}

console.log("")
console.log("== REPEATING STRUCTURES ==")

const seen =
  new Map()

for (
  let i = 0;
  i < 500000;
  i += 4
) {
  const sig =
    hexSlice(i, 8)

  const count =
    (seen.get(sig) || 0) + 1

  seen.set(sig, count)
}

const top =
  Array.from(seen.entries())
    .filter(v => v[1] >= 8)
    .sort((a,b) =>
      b[1] - a[1]
    )
    .slice(0, 40)

console.table(
  top.map(v => ({
    signature: v[0],
    count: v[1]
  }))
)
