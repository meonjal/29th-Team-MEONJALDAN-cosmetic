// The two services share catalog paths, but never a method on those paths.
export function adminUserPath(path) {
  return /^\/api\/users(?:\/[\da-f]{8}-[\da-f]{4}-[\da-f]{4}-[\da-f]{4}-[\da-f]{12})?\/?$/i.test(
    path,
  );
}
export function adminRoute(path, request) {
  const method =
    request.method === 'OPTIONS'
      ? request.headers.get('Access-Control-Request-Method')?.toUpperCase()
      : request.method;
  if (adminUserPath(path)) return method === 'GET';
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
