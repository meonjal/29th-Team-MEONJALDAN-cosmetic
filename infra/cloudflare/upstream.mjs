// The VPC service binding fixes the destination. Keep query strings and
// redirects intact, including the browser-based Kakao login flow.
export function forward(request, url, service) {
  url.protocol = 'http:';
  const upstream = new Request(url, request);
  upstream.headers.delete('X-Admin-Api-Key');
  return service.fetch(upstream, { redirect: 'manual' });
}

export function denied() {
  return new Response('Not Found', {
    status: 404,
    headers: { 'Cache-Control': 'no-store' },
  });
}
