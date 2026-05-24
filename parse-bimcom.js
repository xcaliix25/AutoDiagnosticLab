import fs from "fs"

const ecuRaw = fs.readFileSync("./data/ecutypesEN.lng", "utf8")
const measRaw = fs.readFileSync("./data/MeasVals_EN.lng", "utf8")

const ecuLines = ecuRaw
  .split("\n")
  .filter(Boolean)

const measurementLines = measRaw
  .split("\n")
  .filter(Boolean)

const ecuMap = ecuLines.map(line => {
  const [left, description] = line.split("|")
  const [code, shortName] = left.split("=")

  return {
    code,
    shortName,
    description
  }
})

const measurements = measurementLines.map(line => {
  const [key, label] = line.split("=")

  return {
    key,
    label
  }
})

console.log("== ECU COUNT ==")
console.log(ecuMap.length)

console.log("")
console.log("== SAMPLE ECU ==")
console.log(ecuMap.slice(0, 10))

console.log("")
console.log("== MEASUREMENT COUNT ==")
console.log(measurements.length)

console.log("")
console.log("== SAMPLE MEASUREMENTS ==")
console.log(measurements.slice(0, 10))
