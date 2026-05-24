function hex(v) {
  return `0x${v.toString(16).toUpperCase().padStart(2, "0")}`
}

export function parseIsoTpFrame(frame) {
  if (!Array.isArray(frame) || frame.length < 2) {
    return {
      ok: false,
      error: "INVALID_FRAME"
    }
  }

  const pci = frame[0]

  const frameType = (pci & 0xF0) >> 4

  if (frameType === 0x0) {
    const length = pci & 0x0F

    return {
      ok: true,
      type: "SINGLE_FRAME",
      length,
      payload: frame.slice(1, 1 + length)
    }
  }

  if (frameType === 0x1) {
    const length =
      ((pci & 0x0F) << 8) | frame[1]

    return {
      ok: true,
      type: "FIRST_FRAME",
      total_length: length,
      payload: frame.slice(2)
    }
  }

  if (frameType === 0x2) {
    return {
      ok: true,
      type: "CONSECUTIVE_FRAME",
      sequence_number: pci & 0x0F,
      payload: frame.slice(1)
    }
  }

  if (frameType === 0x3) {
    return {
      ok: true,
      type: "FLOW_CONTROL",
      flow_status: pci & 0x0F,
      block_size: frame[1],
      separation_time_ms: frame[2]
    }
  }

  return {
    ok: false,
    error: "UNKNOWN_FRAME_TYPE",
    raw_type: frameType
  }
}

export function buildFlowControlFrame({
  flowStatus = 0x00,
  blockSize = 0,
  separationTimeMs = 0
} = {}) {
  return [
    0x30 | (flowStatus & 0x0F),
    blockSize & 0xFF,
    separationTimeMs & 0xFF,
    0,0,0,0,0
  ]
}

export function reassembleIsoTpFrames(frames) {
  if (!Array.isArray(frames) || !frames.length) {
    return {
      ok: false,
      error: "NO_FRAMES"
    }
  }

  const parsed =
    frames.map(parseIsoTpFrame)

  const first =
    parsed.find(v => v.type === "FIRST_FRAME")

  if (!first) {
    return {
      ok: false,
      error: "FIRST_FRAME_NOT_FOUND"
    }
  }

  const consecutive =
    parsed.filter(v =>
      v.type === "CONSECUTIVE_FRAME"
    )

  consecutive.sort(
    (a, b) =>
      a.sequence_number - b.sequence_number
  )

  const payload = [
    ...first.payload
  ]

  for (const cf of consecutive) {
    payload.push(...cf.payload)
  }

  return {
    ok: true,
    total_length: first.total_length,
    payload: payload.slice(0, first.total_length)
  }
}

export class IsoTpSession {
  constructor() {
    this.frames = []
    this.startedAt = Date.now()
  }

  push(frame) {
    this.frames.push(frame)
  }

  ageMs() {
    return Date.now() - this.startedAt
  }

  build() {
    return reassembleIsoTpFrames(
      this.frames
    )
  }
}
