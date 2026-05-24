INSERT INTO diagnostic_semantic_repairs(language, broken_phrase, repaired_phrase)
VALUES
('CZ','ačkrtící','škrtící'),
('CZ','paměeč','paměť'),
('CZ','Paměeč','Paměť'),
('CZ','válcoč','válců'),
('CZ','Příačtí','Příští'),
('CZ','příačtí','příští'),
('CZ','ploačných spojoč','plošných spojů'),
('CZ','zjiačtěno','zjištěno'),
('CZ','Zjiačtěno','Zjištěno'),
('CZ','výačky','výšky'),
('CZ','výačky','výšky'),
('CZ','výačková','výšková'),
('CZ','výačkového','výškového'),
('CZ','vnějačí','vnější'),
('CZ','vnějačího','vnějšího'),
('CZ','odvzduačnění','odvzdušnění'),
('CZ','odvzduačňovací','odvzdušňovací'),
('CZ','stěračoč','stěračů'),
('CZ','reproduktoroč','reproduktorů'),
('CZ','spotřebičoč','spotřebičů'),
('CZ','ostřikovačoč','ostřikovačů'),
('CZ','vstřikovačoč','vstřikovačů'),
('CZ','přístrojoč','přístrojů'),
('CZ','systémoč','systémů'),
('CZ','stupňoč','stupňů'),
('CZ','kilometroč','kilometrů'),
('CZ','pásoč','pásů'),
('CZ','ventiloč','ventilů'),
('CZ','bodoč','bodů'),
('CZ','spojoč','spojů'),
('CZ','vstupoč','vstupů'),
('CZ','oxidoč','oxidů'),
('CZ','pláačeč','plášť'),
('CZ','niazačí','nižší'),
('CZ','nižačí','nižší'),
('CZ','zvýačení','zvýšení'),
('CZ','zvýačit','zvýšit'),
('CZ','zvýačená','zvýšená'),
('CZ','ačířky','šířky'),
('CZ','chodcoč','chodců'),
('CZ','nejnovějačí','nejnovější'),
('CZ','ohláačení','ohlášení'),
('CZ','hláačení','hlášení'),
('CZ','přizpočsobení','přizpůsobení'),
('CZ','přizpočsoben','přizpůsoben'),
('CZ','přeruačitelné','přerušitelné'),
('CZ','přeruačované','přerušované'),
('CZ','spouačtění','spouštění'),
('CZ','siaečových','síťových'),
('CZ','úspěačné','úspěšné'),
('CZ','vyačačí','vyší'),
('CZ','zajiačtění','zajištění'),
('CZ','liačta','lišta'),
('CZ','liačtu','lištu')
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

UPDATE diagnostic_measured_values
SET normalized_label =
  regexp_replace(normalized_label, '\s+', ' ', 'g')
WHERE language='CZ';
