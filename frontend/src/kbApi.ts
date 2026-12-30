export type ArticleSummary = {
  id: number;
  title: string;
  category: string;
  excerpt: string;
  updated_at: string;
  ticket_count?: number;
};

export type LinkedTicket = {
  number: number;
  subject: string;
  status: string;
  priority: string;
  customer: string;
  organization: string;
};

export type Article = {
  id: number;
  title: string;
  category: string;
  body: string;
  created_at: string;
  updated_at: string;
  tickets: LinkedTicket[];
};

export type ArticleInput = { title: string; category: string; body: string };

async function json<T>(res: Response): Promise<T> {
  if (!res.ok) throw new Error(`Request failed (${res.status})`);
  return res.json() as Promise<T>;
}

const send = (method: string, body?: unknown): RequestInit => ({
  method,
  headers: { "Content-Type": "application/json" },
  body: body === undefined ? undefined : JSON.stringify(body),
});

export async function searchArticles(q: string, category: string) {
  const params = new URLSearchParams();
  if (q) params.set("q", q);
  if (category) params.set("category", category);
  return json<{ articles: ArticleSummary[]; categories: string[]; total: number }>(
    await fetch(`/api/articles?${params}`),
  );
}

export async function getArticle(id: number): Promise<Article> {
  return json(await fetch(`/api/articles/${id}`));
}

export async function createArticle(input: ArticleInput): Promise<Article> {
  return json(await fetch("/api/articles", send("POST", input)));
}

export async function saveArticle(id: number, input: ArticleInput): Promise<Article> {
  return json(await fetch(`/api/articles/${id}`, send("PUT", input)));
}

// Links between a ticket and articles. The ticket page uses these.
export async function getTicketArticles(number: number): Promise<ArticleSummary[]> {
  return (await json<{ articles: ArticleSummary[] }>(await fetch(`/api/tickets/${number}/articles`))).articles;
}

export async function linkArticle(number: number, articleId: number): Promise<ArticleSummary[]> {
  const res = await json<{ articles: ArticleSummary[] }>(
    await fetch(`/api/tickets/${number}/articles`, send("POST", { article_id: articleId })),
  );
  return res.articles;
}

export async function unlinkArticle(number: number, articleId: number): Promise<ArticleSummary[]> {
  const res = await json<{ articles: ArticleSummary[] }>(
    await fetch(`/api/tickets/${number}/articles/${articleId}`, send("DELETE")),
  );
  return res.articles;
}
