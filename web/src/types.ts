export type PostBlock =
  | { t: 'h2'; text: string }
  | { t: 'p'; text: string }
  | { t: 'ul'; items: string[] }
  | { t: 'code'; lang: string; code: string }
  | { t: 'sources'; items: { label: string; url: string }[] }

export interface Post {
  slug: string
  title: string
  description: string
  h1: string
  excerpt: string
  datePublished: string
  dateModified: string
  tags: string[]
  projectId: string
  cta?: { variant: 'exposure' | 'backend' | 'auth'; hook: string }
  body: PostBlock[]
}
