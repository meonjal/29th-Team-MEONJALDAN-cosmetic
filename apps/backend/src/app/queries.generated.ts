// Written by `reylo generate typescript` from ../**/infra-persistence/query/sql/*.sql: edit the queries and run it again, never this file.
import * as reylo from "reylo/module";
import type { Query } from "reylo";

/**
 * ```sql
 * SELECT id, name FROM samples WHERE id = :id::uuid;
 * ```
 */
export const getSample = reylo.definePostgresQuery({
  sql: "SELECT id, name FROM samples WHERE id = :id::uuid;\n",
  params: ["id"],
  cardinality: "maybeOne",
  readOnly: true,
  text: "SELECT id, name FROM samples WHERE id = $1::uuid;",
  order: ["id"],
  marks: [[40,42]],
  inputs: {"id":{"type":{"kind":"uuid","label":"uuid"},"kind":"text","nullable":false}},
  columns: [["id","text"],["name","text"]],
  row: (v) => ({ "id": v[0], "name": v[1] }),
  source: "src/sample/infra-persistence/query/sql/get-sample.sql",
  sqlcommenter: true,
  drivers: [reylo.pgDriver],
}) as Query<{ id: string }, { id: string; name: string }, "maybeOne", "postgres", import("reylo").PostgresQueryError<{}>> & {
  readonly source: string;
  readonly "~standard": getSample.StandardQuery;
};
export declare namespace getSample {
  type Params = { id: string };
  type Row = { id: string; name: string };
  type QueryError = import("reylo").PostgresQueryError<{}>;
  interface StandardQuery { readonly query: { readonly columns: readonly [{ readonly name: "id"; decode(value: string): string }, { readonly name: "name"; decode(value: string): string }] } }
}

/**
 * ```sql
 * SELECT u.nickname, u.profile_image_url AS "profileImageUrl",
 *        u.additional_profile_image_urls AS "additionalProfileImageUrls",
 *        u.profile_image_object_keys AS "profileImageObjectKeys",
 *        entry.kind, entry.id, entry.name, entry.sort_order AS "sortOrder"
 * FROM users u
 * LEFT JOIN LATERAL (
 *   SELECT 'interest'::text AS kind, i.id, i.name, i.sort_order
 *   FROM user_interests ui JOIN interests i ON i.id = ui.interest_id WHERE ui.user_id = u.id
 *   UNION ALL
 *   SELECT 'brand'::text AS kind, b.id, b.name, b.sort_order
 *   FROM user_preferred_brands ub JOIN brands b ON b.id = ub.brand_id WHERE ub.user_id = u.id
 * ) entry ON true
 * WHERE u.id = :userId::uuid
 * ORDER BY entry.kind, entry.sort_order, entry.id;
 * ```
 */
export const getUserProfile = reylo.definePostgresQuery({
  sql: "SELECT u.nickname, u.profile_image_url AS \"profileImageUrl\",\n       u.additional_profile_image_urls AS \"additionalProfileImageUrls\",\n       u.profile_image_object_keys AS \"profileImageObjectKeys\",\n       entry.kind, entry.id, entry.name, entry.sort_order AS \"sortOrder\"\nFROM users u\nLEFT JOIN LATERAL (\n  SELECT 'interest'::text AS kind, i.id, i.name, i.sort_order\n  FROM user_interests ui JOIN interests i ON i.id = ui.interest_id WHERE ui.user_id = u.id\n  UNION ALL\n  SELECT 'brand'::text AS kind, b.id, b.name, b.sort_order\n  FROM user_preferred_brands ub JOIN brands b ON b.id = ub.brand_id WHERE ub.user_id = u.id\n) entry ON true\nWHERE u.id = :userId::uuid\nORDER BY entry.kind, entry.sort_order, entry.id;\n",
  params: ["userId"],
  cardinality: "many",
  readOnly: true,
  text: "SELECT u.nickname, u.profile_image_url AS \"profileImageUrl\",\n       u.additional_profile_image_urls AS \"additionalProfileImageUrls\",\n       u.profile_image_object_keys AS \"profileImageObjectKeys\",\n       entry.kind, entry.id, entry.name, entry.sort_order AS \"sortOrder\"\nFROM users u\nLEFT JOIN LATERAL (\n  SELECT 'interest'::text AS kind, i.id, i.name, i.sort_order\n  FROM user_interests ui JOIN interests i ON i.id = ui.interest_id WHERE ui.user_id = u.id\n  UNION ALL\n  SELECT 'brand'::text AS kind, b.id, b.name, b.sort_order\n  FROM user_preferred_brands ub JOIN brands b ON b.id = ub.brand_id WHERE ub.user_id = u.id\n) entry ON true\nWHERE u.id = $1::uuid\nORDER BY entry.kind, entry.sort_order, entry.id;",
  order: ["userId"],
  marks: [[648,650]],
  inputs: {"userId":{"type":{"kind":"uuid","label":"uuid"},"kind":"text","nullable":false}},
  columns: [["nickname","text"],["profileImageUrl","text"],["additionalProfileImageUrls","text[]"],["profileImageObjectKeys","text[]"],["kind","text"],["id","text"],["name","text"],["sortOrder","int"]],
  readers: { int: reylo.readNumber },
  row: (v) => ({ "nickname": v[0], "profileImageUrl": v[1], "additionalProfileImageUrls": v[2], "profileImageObjectKeys": v[3], "kind": v[4], "id": v[5], "name": v[6], "sortOrder": v[7] }),
  dimensions: reylo.arrayDimensions,
  source: "src/user/infra-persistence/query/sql/get-user-profile.sql",
  sqlcommenter: true,
  drivers: [reylo.pgDriver],
}) as Query<{ userId: string }, { nickname: string | null; profileImageUrl: string | null; additionalProfileImageUrls: (string | null)[]; profileImageObjectKeys: (string | null)[]; kind: string | null; id: string | null; name: string | null; sortOrder: number | null }, "many", "postgres", import("reylo").PostgresQueryError<{}>> & {
  readonly source: string;
  readonly "~standard": getUserProfile.StandardQuery;
};
export declare namespace getUserProfile {
  type Params = { userId: string };
  type Row = { nickname: string | null; profileImageUrl: string | null; additionalProfileImageUrls: (string | null)[]; profileImageObjectKeys: (string | null)[]; kind: string | null; id: string | null; name: string | null; sortOrder: number | null };
  type QueryError = import("reylo").PostgresQueryError<{}>;
  interface StandardQuery { readonly query: { readonly columns: readonly [{ readonly name: "nickname"; decode(value: string): string }, { readonly name: "profileImageUrl"; decode(value: string): string }, { readonly name: "additionalProfileImageUrls"; decode(value: string): (string | null)[] }, { readonly name: "profileImageObjectKeys"; decode(value: string): (string | null)[] }, { readonly name: "kind"; decode(value: string): string }, { readonly name: "id"; decode(value: string): string }, { readonly name: "name"; decode(value: string): string }, { readonly name: "sortOrder"; decode(value: string): number }] } }
}

/**
 * ```sql
 * SELECT page.id, page.name, page.sort_order AS "sortOrder", totals.total
 * FROM (SELECT count(*)::text AS total FROM interests) totals
 * LEFT JOIN (
 *   SELECT id, name, sort_order FROM interests
 *   ORDER BY sort_order, id LIMIT :page_size::integer OFFSET :start_offset::bigint
 * ) page ON true
 * ORDER BY page.sort_order, page.id;
 * ```
 */
export const listInterests = reylo.definePostgresQuery({
  sql: "SELECT page.id, page.name, page.sort_order AS \"sortOrder\", totals.total\nFROM (SELECT count(*)::text AS total FROM interests) totals\nLEFT JOIN (\n  SELECT id, name, sort_order FROM interests\n  ORDER BY sort_order, id LIMIT :page_size::integer OFFSET :start_offset::bigint\n) page ON true\nORDER BY page.sort_order, page.id;\n",
  params: ["page_size","start_offset"],
  cardinality: "many",
  readOnly: true,
  text: "SELECT page.id, page.name, page.sort_order AS \"sortOrder\", totals.total\nFROM (SELECT count(*)::text AS total FROM interests) totals\nLEFT JOIN (\n  SELECT id, name, sort_order FROM interests\n  ORDER BY sort_order, id LIMIT $1::integer OFFSET $2::bigint\n) page ON true\nORDER BY page.sort_order, page.id;",
  order: ["page_size","start_offset"],
  marks: [[221,223],[240,242]],
  inputs: {"page_size":{"type":{"kind":"integer","bits":32,"label":"int4"},"kind":"int","nullable":false},"start_offset":{"type":{"kind":"integer","bits":64,"label":"int8"},"kind":"int8","nullable":false}},
  columns: [["id","text"],["name","text"],["sortOrder","int"],["total","text"]],
  readers: { int: reylo.readNumber },
  row: (v) => ({ "id": v[0], "name": v[1], "sortOrder": v[2], "total": v[3] }),
  source: "src/interest/infra-persistence/query/sql/list-interests.sql",
  sqlcommenter: true,
  drivers: [reylo.pgDriver],
}) as Query<{ page_size: number; start_offset: number | bigint | string }, { id: string | null; name: string | null; sortOrder: number | null; total: string }, "many", "postgres", import("reylo").PostgresQueryError<{}>> & {
  readonly source: string;
  readonly "~standard": listInterests.StandardQuery;
};
export declare namespace listInterests {
  type Params = { page_size: number; start_offset: number | bigint | string };
  type Row = { id: string | null; name: string | null; sortOrder: number | null; total: string };
  type QueryError = import("reylo").PostgresQueryError<{}>;
  interface StandardQuery { readonly query: { readonly columns: readonly [{ readonly name: "id"; decode(value: string): string }, { readonly name: "name"; decode(value: string): string }, { readonly name: "sortOrder"; decode(value: string): number }, { readonly name: "total"; decode(value: string): string }] } }
}

/**
 * ```sql
 * SELECT i.id, i.name, i.sort_order AS "sortOrder"
 * FROM user_interests ui
 * JOIN interests i ON i.id = ui.interest_id
 * WHERE ui.user_id = :userId::uuid
 * ORDER BY i.sort_order, i.id;
 * ```
 */
export const listUserInterests = reylo.definePostgresQuery({
  sql: "SELECT i.id, i.name, i.sort_order AS \"sortOrder\"\nFROM user_interests ui\nJOIN interests i ON i.id = ui.interest_id\nWHERE ui.user_id = :userId::uuid\nORDER BY i.sort_order, i.id;\n",
  params: ["userId"],
  cardinality: "many",
  readOnly: true,
  text: "SELECT i.id, i.name, i.sort_order AS \"sortOrder\"\nFROM user_interests ui\nJOIN interests i ON i.id = ui.interest_id\nWHERE ui.user_id = $1::uuid\nORDER BY i.sort_order, i.id;",
  order: ["userId"],
  marks: [[133,135]],
  inputs: {"userId":{"type":{"kind":"uuid","label":"uuid"},"kind":"text","nullable":false}},
  columns: [["id","text"],["name","text"],["sortOrder","int"]],
  readers: { int: reylo.readNumber },
  row: (v) => ({ "id": v[0], "name": v[1], "sortOrder": v[2] }),
  key: ["id"],
  ordered: true,
  source: "src/user/infra-persistence/query/sql/list-user-interests.sql",
  sqlcommenter: true,
  drivers: [reylo.pgDriver],
}) as Query<{ userId: string }, { id: string; name: string; sortOrder: number }, "many", "postgres", import("reylo").PostgresQueryError<{}>> & {
  readonly source: string;
  readonly "~standard": listUserInterests.StandardQuery;
};
export declare namespace listUserInterests {
  type Params = { userId: string };
  type Row = { id: string; name: string; sortOrder: number };
  type QueryError = import("reylo").PostgresQueryError<{}>;
  interface StandardQuery { readonly query: { readonly columns: readonly [{ readonly name: "id"; decode(value: string): string }, { readonly name: "name"; decode(value: string): string }, { readonly name: "sortOrder"; decode(value: string): number }]; readonly ordered: true } }
}

/**
 * ```sql
 * SELECT id, name, sort_order AS "sortOrder"
 * FROM brands
 * WHERE strpos(lower(name), lower(:query::text)) > 0
 *   AND (sort_order, id) > (:after_order::integer, :after_id::uuid)
 * ORDER BY sort_order, id
 * LIMIT :fetch_limit::integer;
 * ```
 *
 * Postgres reads every row of brands: no index serves its filter (ROW(sort_order, id) > ROW(:after_order, :after_id)) AND (strpos(lower((name)::text), lower(:query)) > 0).
 */
export const searchBrands = reylo.definePostgresQuery({
  sql: "SELECT id, name, sort_order AS \"sortOrder\"\nFROM brands\nWHERE strpos(lower(name), lower(:query::text)) > 0\n  AND (sort_order, id) > (:after_order::integer, :after_id::uuid)\nORDER BY sort_order, id\nLIMIT :fetch_limit::integer;\n",
  params: ["query","after_order","after_id","fetch_limit"],
  cardinality: "many",
  readOnly: true,
  text: "SELECT id, name, sort_order AS \"sortOrder\"\nFROM brands\nWHERE strpos(lower(name), lower($1::text)) > 0\n  AND (sort_order, id) > ($2::integer, $3::uuid)\nORDER BY sort_order, id\nLIMIT $4::integer;",
  order: ["query","after_order","after_id","fetch_limit"],
  marks: [[87,89],[128,130],[141,143],[181,183]],
  inputs: {"query":{"type":{"kind":"text","code_points":[[1,1114111]],"label":"text"},"kind":"text","nullable":false},"after_order":{"type":{"kind":"integer","bits":32,"label":"int4"},"kind":"int","nullable":false},"after_id":{"type":{"kind":"uuid","label":"uuid"},"kind":"text","nullable":false},"fetch_limit":{"type":{"kind":"integer","bits":32,"label":"int4"},"kind":"int","nullable":false}},
  columns: [["id","text"],["name","text"],["sortOrder","int"]],
  readers: { int: reylo.readNumber },
  row: (v) => ({ "id": v[0], "name": v[1], "sortOrder": v[2] }),
  key: ["id"],
  ordered: true,
  source: "src/brand/infra-persistence/query/sql/search-brands.sql",
  sqlcommenter: true,
  drivers: [reylo.pgDriver],
}) as Query<{ query: string; after_order: number; after_id: string; fetch_limit: number }, { id: string; name: string; sortOrder: number }, "many", "postgres", import("reylo").PostgresQueryError<{}>> & {
  readonly source: string;
  readonly "~standard": searchBrands.StandardQuery;
};
export declare namespace searchBrands {
  type Params = { query: string; after_order: number; after_id: string; fetch_limit: number };
  type Row = { id: string; name: string; sortOrder: number };
  type QueryError = import("reylo").PostgresQueryError<{}>;
  interface StandardQuery { readonly query: { readonly columns: readonly [{ readonly name: "id"; decode(value: string): string }, { readonly name: "name"; decode(value: string): string }, { readonly name: "sortOrder"; decode(value: string): number }]; readonly ordered: true } }
}
