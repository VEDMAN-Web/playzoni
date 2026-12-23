// The blog page frame (src/pages/blog-shell.astro) is only for functions/blog/*, never for visitors.
export const onRequest = (): Response => new Response('Not found', { status: 404 });
