-- Фото и видео в чате: одно вложение на сообщение, текст становится подписью. Файлы — uploads/chat.
ALTER TABLE coach_messages
  ADD COLUMN media_kind   VARCHAR(5) CHECK (media_kind IN ('photo', 'video')),
  ADD COLUMN media_file   VARCHAR(80),
  ADD COLUMN media_width  INTEGER,
  ADD COLUMN media_height INTEGER;
