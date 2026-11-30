export interface PixabayHit {
  id: number;
  preview: string;
  large: string;
  user: string;
  pageURL: string;
}

export async function searchPixabay(q: string): Promise<PixabayHit[]> {
  const key = process.env.PIXABAY_API_KEY;
  if (!key) throw new Error("PIXABAY_API_KEY is missing on the server.");
  const url = `https://pixabay.com/api/?key=${key}&q=${encodeURIComponent(q.slice(0, 100))}&image_type=photo&orientation=horizontal&safesearch=true&per_page=6&min_width=1280`;
  const res = await fetch(url, { next: { revalidate: 86400 } });
  if (!res.ok) throw new Error(`Pixabay error ${res.status}`);
  const j: any = await res.json();
  return (j.hits ?? []).map((h: any) => ({
    id: h.id,
    preview: h.webformatURL,
    large: h.largeImageURL,
    user: h.user,
    pageURL: h.pageURL,
  }));
}

export async function downloadImage(url: string): Promise<{ buf: Buffer; type: string }> {
  if (!url.startsWith("https://pixabay.com/") && !url.startsWith("https://cdn.pixabay.com/")) {
    throw new Error("Only Pixabay image URLs are allowed.");
  }
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Image download failed (${res.status})`);
  return { buf: Buffer.from(await res.arrayBuffer()), type: res.headers.get("content-type") ?? "image/jpeg" };
}
