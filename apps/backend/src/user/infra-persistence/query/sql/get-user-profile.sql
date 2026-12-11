SELECT u.nickname, u.profile_image_url AS "profileImageUrl",
       u.additional_profile_image_urls AS "additionalProfileImageUrls",
       u.profile_image_object_keys AS "profileImageObjectKeys",
       entry.kind, entry.id, entry.name, entry.sort_order AS "sortOrder"
FROM users u
LEFT JOIN LATERAL (
  SELECT 'interest'::text AS kind, i.id, i.name, i.sort_order
  FROM user_interests ui JOIN interests i ON i.id = ui.interest_id WHERE ui.user_id = u.id
  UNION ALL
  SELECT 'brand'::text AS kind, b.id, b.name, b.sort_order
  FROM user_preferred_brands ub JOIN brands b ON b.id = ub.brand_id WHERE ub.user_id = u.id
) entry ON true
WHERE u.id = :userId::uuid
ORDER BY entry.kind, entry.sort_order, entry.id;
