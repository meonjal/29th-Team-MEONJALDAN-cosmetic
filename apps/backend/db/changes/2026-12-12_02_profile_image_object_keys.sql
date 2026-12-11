-- 기존 외부 사진은 유지하고 새 비공개 사진 키는 입력 순서로 저장한다.
BEGIN;
ALTER TABLE users ADD COLUMN profile_image_object_keys text[] NOT NULL DEFAULT '{}',
  ADD CONSTRAINT users_profile_photo_count CHECK (
    cardinality(profile_image_object_keys) + cardinality(additional_profile_image_urls)
    + (profile_image_url IS NOT NULL)::integer <= 5
    AND array_position(profile_image_object_keys, NULL) IS NULL
  );
COMMIT;
