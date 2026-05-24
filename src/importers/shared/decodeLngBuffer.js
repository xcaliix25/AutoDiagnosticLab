import fs from "fs"

export function decodeLngBuffer(filePath) {
  const buf = fs.readFileSync(filePath)

  let text = ""

  const hasUtf16Nulls =
    buf.length > 4 &&
    (
      (buf[1] === 0x00 && buf[3] === 0x00) ||
      (buf[0] === 0xff && buf[1] === 0xfe)
    )

  if (hasUtf16Nulls) {
    text = buf.toString("utf16le")
  } else {
    const utf8Text = buf.toString("utf8")
    const latin1Text = buf.toString("latin1")
    const hasUtf8Replacement = utf8Text.includes("\uFFFD")
    const hasMojibake = /Ã|Â|Å[\u0080-\u00bf]/.test(utf8Text)

    text = hasUtf8Replacement || hasMojibake
      ? latin1Text
      : utf8Text
  }

  text = text
    .replace(/^\uFEFF/, "")
    .replace(/\u0000/g, "")
    .replace(/\r\n/g, "\n")
    .replace(/\r/g, "\n")

  return text
}

export function parseLngKeyValues(filePath) {
  const text = decodeLngBuffer(filePath)
  const rows = []

  for (const line of text.split("\n")) {
    const clean = line.trim()

    if (!clean || clean.startsWith(";") || clean.startsWith("#")) {
      continue
    }

    const idx = clean.indexOf("=")

    if (idx === -1) {
      continue
    }

    const key = clean.slice(0, idx).trim()
    const value = clean.slice(idx + 1).trim()

    if (!key) {
      continue
    }

    rows.push({ key, value })
  }

  return rows
}

