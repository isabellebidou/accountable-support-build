import { FormEvent, useEffect, useState } from "react";
import { useParams } from "react-router-dom";
import { getSatisfaction, Satisfaction as Data, sendRating } from "../api";

const WORDS = ["Poor", "Fair", "Okay", "Good", "Excellent"];

/** The page a customer opens from a link to rate the answer on a solved ticket. */
export default function Satisfaction() {
  const { number = "" } = useParams();
  const [data, setData] = useState<Data | null>(null);
  const [missing, setMissing] = useState(false);
  const [rating, setRating] = useState(0);
  const [comment, setComment] = useState("");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    getSatisfaction(number).then(setData).catch(() => setMissing(true));
  }, [number]);

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!rating) {
      setError("Choose a rating from 1 to 5.");
      return;
    }
    setSaving(true);
    try {
      setData(await sendRating(number, rating, comment));
      setError("");
    } catch {
      setError("Your rating could not be saved. Please try again.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <main className="survey-page">
      <div className="survey-card panel">
        <div className="brand survey-brand">
          <span className="brand-mark" aria-hidden="true" />
          <div>
            <div className="brand-name">Accountable</div>
            <div className="brand-product">Support</div>
          </div>
        </div>
        {missing ? (
          <>
            <h1>We could not find that ticket</h1>
            <p className="hint">Check the link you were sent, or reply to the team's email.</p>
          </>
        ) : !data ? (
          <p className="hint">Loading</p>
        ) : !data.solved ? (
          <>
            <h1>Ticket #{data.number} is not solved yet</h1>
            <p className="hint">You can rate the answer once the team has marked it as solved.</p>
          </>
        ) : data.rating ? (
          <>
            <h1>Thank you, {data.customer.split(" ")[0]}</h1>
            <p className="hint">
              You rated ticket #{data.number}, {data.subject}.
            </p>
            <p className="survey-score" role="status">
              {data.rating} out of 5, {WORDS[data.rating - 1]}
            </p>
            {data.comment && <blockquote className="survey-quote">{data.comment}</blockquote>}
          </>
        ) : (
          <form className="form" onSubmit={submit}>
            <h1>How did we do?</h1>
            <p className="hint">
              Ticket #{data.number}: {data.subject}
            </p>
            <fieldset className="scale">
              <legend>Rate the answer you received, from 1 (poor) to 5 (excellent)</legend>
              <div className="scale-options">
                {[1, 2, 3, 4, 5].map((n) => (
                  <label key={n} className={rating === n ? "scale-option selected" : "scale-option"}>
                    <input
                      type="radio"
                      name="rating"
                      value={n}
                      checked={rating === n}
                      onChange={() => setRating(n)}
                    />
                    <span className="mono">{n}</span>
                    <span className="scale-word">{WORDS[n - 1]}</span>
                  </label>
                ))}
              </div>
            </fieldset>
            <label>
              Comment (optional)
              <textarea rows={4} value={comment} maxLength={2000} onChange={(e) => setComment(e.target.value)} />
            </label>
            {error && <p className="error" role="alert">{error}</p>}
            <button className="button primary" type="submit" disabled={saving}>
              Send rating
            </button>
          </form>
        )}
      </div>
    </main>
  );
}
