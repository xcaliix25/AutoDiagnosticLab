export const diagnosticSources = [
  {
    id: "bimcom",
    name: "BimCOM",
    vendor: "SECONS / OBDTester",
    status: "installed",
    integrationMode: "knowledge-base + export-import + serial bridge",
    legalMode: "requires user-owned licensed installation",
    dataRoot: "../bimcom-data",
    supportedData: [
      "ECU definitions",
      "measured values",
      "freeze frame labels",
      "identification labels",
      "DTC database metadata",
      "exported scan reports"
    ]
  }
]

export function listDiagnosticSources() {
  return diagnosticSources
}
