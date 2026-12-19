// The one test for "is this blog post published", shared by the feed, the
// post page, the blog index, the home page and every Related list, so a post
// can never show up on one surface and be hidden on another.
//
// Two independent checks, because a feed is the one surface a reader keeps a
// copy of: an unfinished post that leaks into it cannot be taken back by
// editing the page. The status check catches a post marked not ready, and the
// word count catches one whose status was never set but which is still a
// placeholder body.

// A post shorter than this is a placeholder, not an essay. The real floor in
// the collection is ~780 words, so anything under 150 is unambiguously a stub.
export const STUB_WORD_FLOOR = 150;

interface PostLike {
  body?: string;
  data: { status?: string };
}

export function isPublished(entry: PostLike): boolean {
  const status = String(entry.data.status ?? "").trim().toLowerCase();
  if (status === "coming soon" || status === "draft") return false;

  const words = String(entry.body ?? "")
    .split(/\s+/)
    .filter(Boolean).length;
  return words >= STUB_WORD_FLOOR;
}
