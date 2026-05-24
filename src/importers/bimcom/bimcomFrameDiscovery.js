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

function ascii(buf) {
  return buf
    .toString("latin1")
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

  const isCompressed =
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

  if (isCompressed) {
    headers.push(i)
  }
}

console.log("")
console.log(
  "TOTAL HEADERS:",
  headers.length
)

console.log("")
console.log(
  "== DISTANCE ANALYSIS =="
)

for (
  let i = 1;
  i < Math.min(headers.length, 120);
  i++
) {
  const prev =
    headers[i - 1]

  const cur =
    headers[i]

  console.log({
    prev,
    cur,
    distance: cur - prev
  })
}

console.log("")
console.log(
  "== PRE-HEADER STRUCTURES =="
)

for (
  let i = 0;
  i < Math.min(headers.length, 40);
  i++
) {
  const off =
    headers[i]

  console.log("")
  console.log(
    "HEADER OFFSET:",
    off
  )

  console.log(
    "PRE32:",
    hexSlice(off - 32, 32)
  )

  console.log(
    "HEADER16:",
    hexSlice(off, 16)
  )

  try {
    console.log(
      "LEN-4:",
      u32le(off - 4)
    )
  }
  catch {}

  try {
    console.log(
      "LEN-8:",
      u32le(off - 8)
    )
  }
  catch {}

  console.log(
    "ASCII:",
    ascii(
      buf.slice(
        Math.max(0, off - 24),
        off + 48
      )
    )
  )
}
