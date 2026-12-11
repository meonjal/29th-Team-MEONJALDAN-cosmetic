SELECT id, name, sort_order AS "sortOrder"
FROM brands
WHERE strpos(lower(name), lower(:query::text)) > 0
  AND (sort_order, id) > (:after_order::integer, :after_id::uuid)
ORDER BY sort_order, id
LIMIT :fetch_limit::integer;
