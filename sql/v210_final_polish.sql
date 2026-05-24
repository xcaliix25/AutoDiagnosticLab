INSERT INTO diagnostic_semantic_repairs(language, broken_phrase, repaired_phrase)
VALUES
('CZ','Zvýačení','Zvýšení'),
('CZ','Zvýačit','Zvýšit'),
('CZ','Zvýačená','Zvýšená'),
('CZ','Vnějačí','Vnější'),
('CZ','vnějačí','vnější'),
('CZ','Výačková','Výšková'),
('CZ','výačková','výšková'),
('CZ','Odvzduačňovací','Odvzdušňovací'),
('CZ','odvzduačňovací','odvzdušňovací'),
('CZ','zjiačtění','zjištění')
ON CONFLICT(language, broken_phrase)
DO NOTHING;

DO $$
DECLARE
  r record;
BEGIN
  FOR r IN
    SELECT broken_phrase, repaired_phrase
    FROM diagnostic_semantic_repairs
    WHERE language='CZ'
  LOOP

    UPDATE diagnostic_measured_values
    SET normalized_label =
      replace(
        normalized_label,
        r.broken_phrase,
        r.repaired_phrase
      )
    WHERE language='CZ';

  END LOOP;
END
$$;
