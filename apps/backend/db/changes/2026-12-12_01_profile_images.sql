-- 기존 대표 사진을 첫 번째 사진으로 유지한다. 추가 사진은 빈 배열로 시작한다.
BEGIN;
ALTER TABLE users
  ADD COLUMN additional_profile_image_urls text[] NOT NULL DEFAULT '{}',
  ADD CONSTRAINT users_profile_images_check CHECK (
    cardinality(additional_profile_image_urls) = 0 OR (
      profile_image_url IS NOT NULL AND array_ndims(additional_profile_image_urls) = 1
      AND array_lower(additional_profile_image_urls, 1) = 1
      AND cardinality(additional_profile_image_urls) <= 4
      AND array_position(additional_profile_image_urls, NULL) IS NULL
    )
  );
COMMIT;
