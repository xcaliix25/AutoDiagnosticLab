function normalizeCapabilityKey(key) {

  const engineRegex = /([MNS][0-9]{2}[A-Z][0-9]{2})/gi
  const platformRegex = /(E|F|G)([0-9]{2})/gi
  const transmissionRegex = /(automatic|manual)/gi
  const yearRegex = /modelYear([0-9]{4})/gi

  const bodyRules = [
    'sedan',
    'touring',
    'convertible',
    'coupe',
    'roadster',
    'hatchback'
  ]

  const fuelRules = [
    'diesel',
    'petrol',
    'hybrid',
    'electric'
  ]

  const seriesRules = [
    '1Series',
    '3Series',
    '5Series',
    '7Series',
    'X1',
    'X5',
    'Z4'
  ]

  return {
    engines: [...key.matchAll(engineRegex)].map(x => x[1].toUpperCase()),

    platforms: [...key.matchAll(platformRegex)]
      .map(x => (x[1] + x[2]).toUpperCase()),

    transmissions: [...key.matchAll(transmissionRegex)]
      .map(x => x[1].toLowerCase()),

    years: [...key.matchAll(yearRegex)]
      .map(x => Number(x[1])),

    bodyTypes: bodyRules.filter(v =>
      key.toLowerCase().includes(v.toLowerCase())
    ),

    fuelTypes: fuelRules.filter(v =>
      key.toLowerCase().includes(v.toLowerCase())
    ),

    series: seriesRules.filter(v =>
      key.includes(v)
    )
  }
}

const samples = [
  'm57d3030LiterL6DieselAutomaticE395SeriesSedanFromModelYear1999',
  'm54b3030LiterL6AutomaticE53X5',
  'n62b4848LiterV8AutomaticE53X5WithSa988',
  'e903Series6CylinderSport'
]

for (const s of samples) {
  console.log('\n================================')
  console.log(s)
  console.dir(normalizeCapabilityKey(s), { depth: null })
}
