import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import ArticleDialog from "../components/ArticleDialog";
import { ArticleSummary, searchArticles } from "../kbApi";

export default function KnowledgeBase() {
  const navigate = useNavigate();
  const [search, setSearch] = useState("");
  const [q, setQ] = useState("");
  const [category, setCategory] = useState("");
  const [articles, setArticles] = useState<ArticleSummary[] | null>(null);
  const [categories, setCategories] = useState<string[]>([]);
  const [error, setError] = useState("");
  const [writing, setWriting] = useState(false);

  useEffect(() => {
    const id = setTimeout(() => setQ(search), 250);
    return () => clearTimeout(id);
  }, [search]);

  useEffect(() => {
    let current = true;
    searchArticles(q, category)
      .then((data) => {
        if (!current) return;
        setArticles(data.articles);
        // keep the full list of categories while a category is chosen
        if (!category) setCategories(data.categories);
        setError("");
      })
      .catch(() => current && setError("The articles could not be loaded."));
    return () => {
      current = false;
    };
  }, [q, category]);

  return (
    <div>
      <header className="page-header">
        <div>
          <h1>Knowledge base</h1>
          <p className="hint" aria-live="polite">
            {articles ? `${articles.length} ${articles.length === 1 ? "article" : "articles"}` : "Loading"}
          </p>
        </div>
        <button className="button primary" onClick={() => setWriting(true)}>
          New article
        </button>
      </header>

      <section className="panel filters" aria-label="Search and filters">
        <input
          type="search"
          className="search"
          placeholder="Search articles"
          aria-label="Search articles"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
        <select aria-label="Category" value={category} onChange={(e) => setCategory(e.target.value)}>
          <option value="">All categories</option>
          {categories.map((c) => <option key={c}>{c}</option>)}
        </select>
        {(search || category) && (
          <button className="button link" onClick={() => { setSearch(""); setCategory(""); }}>
            Clear search
          </button>
        )}
      </section>

      {error && <p className="error" role="alert">{error}</p>}
      <ul className="article-list">
        {articles?.map((a) => (
          <li key={a.id} className="panel article-card">
            <span className="pill category">{a.category}</span>
            <h2><Link to={`/knowledge-base/${a.id}`}>{a.title}</Link></h2>
            <p className="muted">{a.excerpt}</p>
            <p className="muted small">
              {a.ticket_count ? `Linked to ${a.ticket_count} ${a.ticket_count === 1 ? "ticket" : "tickets"}` : "Not linked to any tickets"}
            </p>
          </li>
        ))}
      </ul>
      {articles?.length === 0 && (
        <p className="empty">No articles match. Try different words or clear the search.</p>
      )}

      {writing && (
        <ArticleDialog
          categories={categories}
          onClose={() => setWriting(false)}
          onSaved={(a) => navigate(`/knowledge-base/${a.id}`)}
        />
      )}
    </div>
  );
}
