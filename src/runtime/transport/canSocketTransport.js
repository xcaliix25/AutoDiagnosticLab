import { buildIsotpRuntimeRequest, parseIsotpUdsResponse } from "../can/isotpRuntime.js"

const DEFAULT_TIMEOUT_MS = 1500

function assertSafeTransportRequest(request) {
  if (!request || request.ok !== true) {
    return {
      ok: false,
      blocked: true,
      reason: "INVALID_RUNTIME_REQUEST",
      detail: request
    }
  }

  if (request.blocked) {
    return {
      ok: false,
      blocked: true,
      reason: "RUNTIME_REQUEST_BLOCKED",
      detail: request
    }
  }

  if (!request.transport?.request_id || !request.transport?.response_id) {
    return {
      ok: false,
      blocked: true,
      reason: "MISSING_CAN_ROUTE",
      detail: request.transport
    }
  }

  if (!Array.isArray(request.uds?.isotp_single_frame)) {
    return {
      ok: false,
      blocked: true,
      reason: "MISSING_ISOTP_FRAME",
      detail: request.uds
    }
  }

  return {
    ok: true
  }
}

export class CanSocketTransport {
  constructor({
    dryRun = true,
    interfaceName = process.env.CAN_INTERFACE || "can0",
    timeoutMs = DEFAULT_TIMEOUT_MS
  } = {}) {
    this.dryRun = dryRun
    this.interfaceName = interfaceName
    this.timeoutMs = timeoutMs
  }

  async sendRuntimeRequest(payload) {
    const runtimeRequest = await buildIsotpRuntimeRequest(payload)

    const safe = assertSafeTransportRequest(runtimeRequest)

    if (!safe.ok) {
      return safe
    }

    if (this.dryRun) {
      return {
        ok: true,
        dry_run: true,
        interface: this.interfaceName,
        transport: runtimeRequest.transport,
        tx_frame: {
          can_id: runtimeRequest.transport.request_id,
          data: runtimeRequest.uds.isotp_single_frame
        },
        expected_rx: {
          can_id: runtimeRequest.transport.response_id,
          timeout_ms: runtimeRequest.transport.timeout_ms || this.timeoutMs
        },
        safety: runtimeRequest.safety
      }
    }

    return {
      ok: false,
      blocked: true,
      reason: "LIVE_CAN_TRANSPORT_NOT_ENABLED",
      message: "Live CAN send is intentionally blocked until adapter-specific backend is implemented."
    }
  }

  parseResponse(frameBytes) {
    return parseIsotpUdsResponse(frameBytes)
  }
}

export async function buildSafeCanRuntimeJob(payload, options = {}) {
  const transport = new CanSocketTransport({
    ...options,
    dryRun: options.dryRun !== false
  })

  return transport.sendRuntimeRequest(payload)
}
