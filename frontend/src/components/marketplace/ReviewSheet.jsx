import { useEffect, useState } from "react";
import { api } from "../../api/client";
import { Button, Field, Sheet, useUi } from "../ui";
import { StarsInput } from "./Stars";

const TEXT_MAX = 2000;

/**
 * Отзыв о тренере. Открывается только для своего сотрудничества — сервер ещё раз
 * проверяет, что клиент действительно работал с этим тренером.
 */
export default function ReviewSheet({ engagement, onClose, onSaved }) {
  const { toast } = useUi();
  const [rating, setRating] = useState(0);
  const [text, setText] = useState("");
  const [errors, setErrors] = useState({});
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setRating(engagement?.review?.rating || 0);
    setText(engagement?.review?.text || "");
    setErrors({});
  }, [engagement]);

  function validate() {
    const next = {};
    if (!rating) next.rating = "Поставьте оценку от 1 до 5";
    if (rating && rating <= 3 && text.trim().length < 20) next.text = "Расскажите, что не понравилось, хотя бы 20 символов";
    setErrors(next);
    return Object.keys(next).length === 0;
  }

  async function submit(event) {
    event.preventDefault();
    if (!validate()) return;
    try {
      setSaving(true);
      const saved = await api.saveEngagementReview(engagement.id, { rating, text });
      if (saved?.isHidden) toast("Отзыв отправлен на проверку");
      else toast(engagement.review ? "Отзыв изменён" : "Отзыв опубликован");
      onSaved?.();
      onClose();
    } catch (err) {
      setErrors({ form: err.message });
    } finally {
      setSaving(false);
    }
  }

  const coachName = engagement?.coach?.name || "тренера";
  return (
    <Sheet
      open={Boolean(engagement)}
      onClose={onClose}
      title={engagement?.review ? "Изменить отзыв" : `Отзыв о тренере`}
      footer={
        <Button type="submit" form="mk-review-form" variant="primary" block loading={saving} loadingText="Публикация…">
          {engagement?.review ? "Сохранить отзыв" : "Опубликовать отзыв"}
        </Button>
      }
    >
      <form id="mk-review-form" className="mk-form" onSubmit={submit} noValidate>
        <p className="mk-muted">
          {coachName}, {engagement?.offer?.title}. Отзыв увидят другие клиенты с пометкой «Проверенный клиент».
          Ваша фамилия будет сокращена до буквы.
        </p>
        <div className="form-field">
          <span>Оценка</span>
          <StarsInput value={rating} onChange={(n) => { setRating(n); setErrors((e) => ({ ...e, rating: undefined })); }} invalid={Boolean(errors.rating)} />
          {errors.rating ? <p className="form-field__error" role="alert">{errors.rating}</p> : null}
        </div>
        <Field
          label="Что понравилось и что нет"
          value={text}
          maxLength={TEXT_MAX}
          error={errors.text}
          hint="Например: как тренер составлял план, как быстро отвечал, какой результат"
        >
          <textarea
            rows={5}
            value={text}
            onChange={(e) => setText(e.target.value)}
            onBlur={() => rating && rating <= 3 && validate()}
          />
        </Field>
        {errors.form ? <p className="form-field__error" role="alert">{errors.form}</p> : null}
      </form>
    </Sheet>
  );
}
