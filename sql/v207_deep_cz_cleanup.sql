INSERT INTO diagnostic_semantic_repairs(language, broken_phrase, repaired_phrase)
VALUES
('CZ','senzoroč','senzorů'),
('CZ','spínačoč','spínačů'),
('CZ','střeační','střešní'),
('CZ','pročměrná','průměrná'),
('CZ','počtoku','průtoku'),
('CZ','spuačtění','spuštění'),
('CZ','dnoč','dnů'),
('CZ','kvočli','kvůli'),
('CZ','příliač','příliš'),
('CZ','ziačtěno','zjištěno'),
('CZ','čiačtění','čištění'),
('CZ','vačechny','všechny'),
('CZ','ovzduačí','vzduchový'),
('CZ','smíačeného','smíšeného'),
('CZ','smíačený','smíšený'),
('CZ','Směačovací','Směšovací'),
('CZ','směačovací','směšovací'),
('CZ','deačtě','deště'),
('CZ','světlometoč','světlometů'),
('CZ','dočvodu','důvodu'),
('CZ','rozvodění','rozvod'),
('CZ','pročtok','průtok'),
('CZ','směačování','směšování'),
('CZ','výačka','výška'),
('CZ','ačířka','šířka'),
('CZ','transpordéru','transpondéru'),
('CZ','příliač','příliš'),
('CZ','předepsaná hodnota','požadovaná hodnota'),
('CZ','specifická hodnota','specifikovaná hodnota'),
('CZ','současná hodnota','aktuální hodnota'),
('CZ','akční člen','aktuátor'),
('CZ','přibližná hodnota','odhadovaná hodnota'),
('CZ','stav sběrnice','stav datové sběrnice'),
('CZ','tělo počítače','Body Computer')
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

