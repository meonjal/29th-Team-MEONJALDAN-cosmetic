SELECT i.id, i.name, i.sort_order AS "sortOrder"
FROM user_interests ui
JOIN interests i ON i.id = ui.interest_id
WHERE ui.user_id = :userId::uuid
ORDER BY i.sort_order, i.id;
