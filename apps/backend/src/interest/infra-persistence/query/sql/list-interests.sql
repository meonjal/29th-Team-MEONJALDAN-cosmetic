SELECT page.id, page.name, page.sort_order AS "sortOrder", totals.total
FROM (SELECT count(*)::text AS total FROM interests) totals
LEFT JOIN (
  SELECT id, name, sort_order FROM interests
  ORDER BY sort_order, id LIMIT :page_size::integer OFFSET :start_offset::bigint
) page ON true
ORDER BY page.sort_order, page.id;
