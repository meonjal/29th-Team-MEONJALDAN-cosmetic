// The two services share catalog paths, but never a method on those paths.
export function adminRoute(path, request) {
  const method =
    request.method === 'OPTIONS'
      ? request.headers.get('Access-Control-Request-Method')?.toUpperCase()
      : request.method;
  if (/^\/api\/(?:admins|products|product-categories)(?:\/|$)/.test(path))
    return true;
  if (/^\/api\/auth\/(?:login|me|password|logout|logout-all)\/?$/.test(path))
    return true;
  if (/^\/api\/(?:brands|interests)\/?$/.test(path)) return method === 'POST';
  return (
    /^\/api\/(?:brands|interests)\/[^/]+\/?$/.test(path) &&
    ['PATCH', 'DELETE'].includes(method)
  );
}
