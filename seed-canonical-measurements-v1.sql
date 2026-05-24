INSERT INTO canonical_measurements (canonical_key, category, unit_hint, description)
VALUES
  ('turbo.boost.pressure.actual', 'turbo', 'pressure', 'Actual measured boost pressure'),
  ('turbo.boost.pressure.target', 'turbo', 'pressure', 'Requested or desired boost pressure'),
  ('turbo.boost.temperature', 'turbo', 'temperature', 'Boost / charge air temperature'),

  ('injection.start.actual', 'injection', 'angle/time', 'Actual start of injection'),
  ('injection.start.target', 'injection', 'angle/time', 'Desired injection start'),
  ('injection.timing.cylinder', 'injection', 'angle/time', 'Fuel injection timing per cylinder'),

  ('lambda.sensor.front', 'lambda', 'signal', 'Front lambda sensor'),
  ('lambda.sensor.downstream', 'lambda', 'signal', 'Downstream lambda sensor'),
  ('lambda.control.adaptation', 'lambda', 'factor', 'Lambda control adaptation factor'),

  ('intake.manifold.pressure.absolute', 'intake', 'pressure', 'Absolute intake manifold pressure'),
  ('maf.air.mass', 'intake', 'mass_flow', 'Mass air flow / air mass measurement'),

  ('fuel.pump.ecu', 'fuel', null, 'Electronic fuel pump ECU / EKPS related measurement')
ON CONFLICT (canonical_key)
DO UPDATE SET
  category = EXCLUDED.category,
  unit_hint = EXCLUDED.unit_hint,
  description = EXCLUDED.description;

INSERT INTO measurement_aliases (source_system, source_key, canonical_key, confidence)
VALUES
  ('BIMCOM', 'boostPressureActual', 'turbo.boost.pressure.actual', 0.95),
  ('BIMCOM', 'boostPressureActualValue', 'turbo.boost.pressure.actual', 0.95),
  ('BIMCOM', 'boostPressureActualValue1', 'turbo.boost.pressure.actual', 0.90),
  ('BIMCOM', 'boostPressureActualValue2', 'turbo.boost.pressure.actual', 0.90),
  ('BIMCOM', 'boostPressureAverageValue', 'turbo.boost.pressure.actual', 0.75),
  ('BIMCOM', 'boostPressureSensorValueBeforeCorrection', 'turbo.boost.pressure.actual', 0.80),

  ('BIMCOM', 'boostPressureDesired', 'turbo.boost.pressure.target', 0.95),
  ('BIMCOM', 'desiredBoostPressure', 'turbo.boost.pressure.target', 0.95),
  ('BIMCOM', 'boostPressureRequestedValue', 'turbo.boost.pressure.target', 0.95),
  ('BIMCOM', 'boostPressureRequiredValue', 'turbo.boost.pressure.target', 0.90),
  ('BIMCOM', 'boostPressureSetpoint', 'turbo.boost.pressure.target', 0.95),
  ('BIMCOM', 'boostPressureSetpointValue', 'turbo.boost.pressure.target', 0.95),
  ('BIMCOM', 'boostPressureSpecifiedValue', 'turbo.boost.pressure.target', 0.90),

  ('BIMCOM', 'boostAirTemperature', 'turbo.boost.temperature', 0.95),
  ('BIMCOM', 'boostTemperatureSensorBank1', 'turbo.boost.temperature', 0.85),
  ('BIMCOM', 'boostTemperatureSensorBank2', 'turbo.boost.temperature', 0.85),

  ('BIMCOM', 'actualStartOfInjection', 'injection.start.actual', 0.95),
  ('BIMCOM', 'desiredInjectionStart', 'injection.start.target', 0.95),

  ('BIMCOM', 'fuelInjectionTimingCylinder1', 'injection.timing.cylinder', 0.90),
  ('BIMCOM', 'fuelInjectionTimingCylinder2', 'injection.timing.cylinder', 0.90),
  ('BIMCOM', 'fuelInjectionTimingCylinder3', 'injection.timing.cylinder', 0.90),
  ('BIMCOM', 'fuelInjectionTimingCylinder4', 'injection.timing.cylinder', 0.90),
  ('BIMCOM', 'fuelInjectionTimingCylinder5', 'injection.timing.cylinder', 0.90),
  ('BIMCOM', 'fuelInjectionTimingCylinder6', 'injection.timing.cylinder', 0.90),
  ('BIMCOM', 'fuelInjectionTimingCylinder7', 'injection.timing.cylinder', 0.90),
  ('BIMCOM', 'fuelInjectionTimingCylinder8', 'injection.timing.cylinder', 0.90),

  ('BIMCOM', 'frontLambdaSensor', 'lambda.sensor.front', 0.95),
  ('BIMCOM', 'downstreamLambdaSensorInputSignal', 'lambda.sensor.downstream', 0.95),
  ('BIMCOM', 'factorFromLambdaControlAdaptationForBank1', 'lambda.control.adaptation', 0.90),

  ('BIMCOM', 'absoluteIntakeManifoldPressureMeasured', 'intake.manifold.pressure.absolute', 0.95)
ON CONFLICT (source_system, source_key)
DO UPDATE SET
  canonical_key = EXCLUDED.canonical_key,
  confidence = EXCLUDED.confidence;
