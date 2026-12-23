-- Видео в библиотеке упражнений — ссылки на YouTube вместо загруженных файлов.
-- Меняет только упражнения из списка, у которых видео нет или оно не с YouTube; ссылки YouTube, заданные вручную, остаются.
UPDATE "exercises" e
SET "media_video_url" = v."url"
FROM (VALUES
  ('жим штанги лежа', 'https://www.youtube.com/watch?v=nWo_m0REGMA'),
  ('становая тяга', 'https://www.youtube.com/watch?v=KddlE57Yjt0'),
  ('отжимания от пола', 'https://www.youtube.com/watch?v=TP4pbh2SsVQ'),
  ('отжимания', 'https://www.youtube.com/watch?v=TP4pbh2SsVQ'),
  ('жим гантелей лежа', 'https://www.youtube.com/watch?v=TXGSqx-MgGM'),
  ('подтягивания', 'https://www.youtube.com/watch?v=K5UVjeNCKmY'),
  ('тяга штанги в наклоне', 'https://www.youtube.com/watch?v=Fv4-fiwGGVA'),
  ('тяга в наклоне', 'https://www.youtube.com/watch?v=Fv4-fiwGGVA'),
  ('приседания с весом тела', 'https://www.youtube.com/watch?v=b9TveljovJY'),
  ('приседания', 'https://www.youtube.com/watch?v=b9TveljovJY'),
  ('выпады', 'https://www.youtube.com/watch?v=KaovFFQZvwQ'),
  ('жим штанги стоя', 'https://www.youtube.com/watch?v=rLTulc8Gbe8'),
  ('жим стоя', 'https://www.youtube.com/watch?v=rLTulc8Gbe8'),
  ('разведение гантелей в стороны', 'https://www.youtube.com/watch?v=bb5nRYBQUpA'),
  ('сгибания на бицепс', 'https://www.youtube.com/watch?v=XblwrlKQReg'),
  ('планка', 'https://www.youtube.com/watch?v=rnDWEAmG_10'),
  ('приседания со штангой', 'https://www.youtube.com/watch?v=8f4QpFoLO34'),
  ('румынская тяга', 'https://www.youtube.com/watch?v=bnuDUDfaUOM'),
  ('жим ногами', 'https://www.youtube.com/watch?v=OuYntuCH-8E'),
  ('ягодичный мост', 'https://www.youtube.com/watch?v=96SMWKjpYLg'),
  ('тяга верхнего блока', 'https://www.youtube.com/watch?v=GTs3xqB_ZgQ'),
  ('тяга горизонтального блока', 'https://www.youtube.com/watch?v=9job4APnoac'),
  ('разгибания на трицепс на блоке', 'https://www.youtube.com/watch?v=c2Z5Fboii94'),
  ('скручивания', 'https://www.youtube.com/watch?v=j6KuyPR0zrQ'),
  ('подъем ног в висе', 'https://www.youtube.com/watch?v=oWbow6-4XPo'),
  ('бег на дорожке', 'https://www.youtube.com/watch?v=fpU5mc-Dqtk'),
  ('спина', 'https://www.youtube.com/watch?v=Fv4-fiwGGVA')
) AS v("name", "url")
-- translate вместо lower: результат не зависит от локали базы, «ё» и «е» считаются одной буквой.
WHERE translate(regexp_replace(btrim(e."name"), '\s*\(тест\)$', ''),
    'АБВГДЕЖЗИЙКЛМНОПРСТУФХЦЧШЩЪЫЬЭЮЯЁё', 'абвгдежзийклмнопрстуфхцчшщъыьэюяее') = v."name"
  AND (e."media_video_url" IS NULL OR e."media_video_url" !~* '^https?://([a-z0-9-]+\.)?(youtube\.com|youtu\.be)/');
