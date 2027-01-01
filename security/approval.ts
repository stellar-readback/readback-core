// Finds if a maintainer approved one exact commit. A later commit needs a new approval.
interface Review { state: string; commit_id: string | null; user: { login: string } | null }

export interface PullRequest { repo: string; number: number; head: string; token: string }

export async function isApproved({ repo, number, head, token }: PullRequest, fetcher: typeof fetch = fetch): Promise<boolean> {
  const api = async (path: string): Promise<unknown> => {
    const response = await fetcher(`https://api.github.com/repos/${repo}/${path}`, {
      headers: { authorization: `Bearer ${token}`, accept: "application/vnd.github+json" },
      signal: AbortSignal.timeout(20_000),
    });
    if (!response.ok) throw new Error(`GitHub gave status ${response.status} for ${path}.`);
    return response.json();
  };
  const approvers = new Set<string>();
  for (let page = 1; ; page++) {
    const reviews = await api(`pulls/${number}/reviews?per_page=100&page=${page}`) as Review[];
    for (const { state, commit_id, user } of reviews) {
      if (user && state === "APPROVED" && commit_id === head) approvers.add(user.login);
    }
    if (reviews.length < 100) break;
  }
  for (const login of approvers) {
    const { permission } = await api(`collaborators/${encodeURIComponent(login)}/permission`) as { permission?: string };
    if (permission === "admin" || permission === "write") return true;
  }
  return false;
}
