import { FormEvent, useEffect, useRef, useState } from "react";
import { Article, ArticleInput, createArticle, saveArticle } from "../kbApi";

type Props = {
  article?: Article; // editing when given, writing a new one otherwise
  categories: string[];
  onClose: () => void;
  onSaved: (article: Article) => void;
};

export default function ArticleDialog({ article, categories, onClose, onSaved }: Props) {
  const [title, setTitle] = useState(article?.title ?? "");
  const [category, setCategory] = useState(article?.category ?? "");
  const [body, setBody] = useState(article?.body ?? "");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const dialogRef = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (dialog && !dialog.open) {
      if (typeof dialog.showModal === "function") dialog.showModal();
      else dialog.setAttribute("open", "");
    }
  }, []);

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!title.trim() || !category.trim() || !body.trim()) {
      setError("Fill in the title, the category and the article text.");
      return;
    }
    const input: ArticleInput = { title: title.trim(), category: category.trim(), body: body.trim() };
    setSaving(true);
    setError("");
    try {
      onSaved(article ? await saveArticle(article.id, input) : await createArticle(input));
    } catch {
      setError("The article could not be saved. Please try again.");
      setSaving(false);
    }
  }

  return (
    <dialog ref={dialogRef} className="dialog wide" aria-labelledby="article-dialog-title" onClose={onClose}>
      <form onSubmit={submit} className="form">
        <h2 id="article-dialog-title">{article ? "Edit article" : "New article"}</h2>
        <div className="row">
          <label>
            Title
            <input value={title} onChange={(e) => setTitle(e.target.value)} maxLength={200} />
          </label>
          <label>
            Category
            <input value={category} onChange={(e) => setCategory(e.target.value)} list="article-categories" maxLength={80} />
            <datalist id="article-categories">
              {categories.map((c) => <option key={c} value={c} />)}
            </datalist>
          </label>
        </div>
        <label>
          Article text
          <textarea rows={12} value={body} onChange={(e) => setBody(e.target.value)} />
        </label>
        <p className="hint">Leave a blank line between paragraphs.</p>
        {error && <p className="error" role="alert">{error}</p>}
        <div className="actions">
          <button type="button" className="button secondary" onClick={() => dialogRef.current?.close()}>
            Cancel
          </button>
          <button type="submit" className="button primary" disabled={saving}>
            {article ? "Save article" : "Add article"}
          </button>
        </div>
      </form>
    </dialog>
  );
}
