SET LOCAL lock_timeout = '5s';
--> statement-breakpoint
SET LOCAL statement_timeout = '30s';
--> statement-breakpoint

COMMENT ON TABLE public.users IS '소셜 로그인으로 가입한 일반 회원의 기본 정보와 공개 프로필을 관리한다.';
--> statement-breakpoint
COMMENT ON COLUMN public.users.id IS '회원 식별자. 소셜 계정과 세션, 게시글이 이 값을 참조한다.';
--> statement-breakpoint
COMMENT ON COLUMN public.users.name IS '가입 시 전달받은 이름. 제공되지 않으면 NULL이며 서비스 별명과 구분한다.';
--> statement-breakpoint
COMMENT ON COLUMN public.users.nickname IS '서비스에서 사용하는 별명. 미설정 시 NULL이며 한글, 영문, 숫자 2~12자로 작성한다. 영문 대소문자를 구분하지 않고 중복을 검사한다.';
--> statement-breakpoint
COMMENT ON COLUMN public.users.phone_number IS '회원의 전화번호. 수집하지 않았으면 NULL이다.';
--> statement-breakpoint
COMMENT ON COLUMN public.users.email IS '회원의 이메일 주소. 미제공 시 NULL이며 소셜 계정을 식별하는 키로 사용하지 않는다.';
--> statement-breakpoint
COMMENT ON COLUMN public.users.profile_image_url IS 'URL 방식으로 저장한 대표 프로필 사진 주소. NULL이면 대표 URL이 없으며 저장소 키로 등록한 사진은 별도로 관리한다.';
--> statement-breakpoint
COMMENT ON COLUMN public.users.additional_profile_image_urls IS '대표 URL 다음에 표시할 추가 프로필 사진 주소 목록. 배열 순서를 유지하며 추가 사진이 없으면 빈 배열이다.';
--> statement-breakpoint
COMMENT ON COLUMN public.users.profile_image_object_keys IS '조회 시 서명 URL을 발급할 프로필 사진의 저장소 키 목록. 표시 순서대로 저장하며 URL 방식의 사진과 합쳐 최대 5장이다.';
--> statement-breakpoint

COMMENT ON TABLE public.social_accounts IS '소셜 제공자가 인증한 계정과 내부 회원의 일대일 연결을 관리한다.';
--> statement-breakpoint
COMMENT ON COLUMN public.social_accounts.provider IS '로그인 제공자 코드. kakao 또는 apple이며 subject와 함께 계정을 식별한다.';
--> statement-breakpoint
COMMENT ON COLUMN public.social_accounts.subject IS '제공자가 발급한 ID 토큰의 sub 값. 같은 제공자 안에서 사용자를 식별한다.';
--> statement-breakpoint
COMMENT ON COLUMN public.social_accounts.user_id IS '해당 소셜 계정에 연결된 회원 식별자. 한 회원은 한 소셜 계정에 연결된다.';
--> statement-breakpoint

COMMENT ON TABLE public.social_login_nonces IS '소셜 로그인에 이미 사용된 nonce를 기록하여 동일한 인증 정보의 재사용을 차단한다.';
--> statement-breakpoint
COMMENT ON COLUMN public.social_login_nonces.hash IS '로그인 시 검증한 원본 nonce의 SHA-256 해시를 16진수로 표현한 값. 중복 사용을 방지하는 키다.';
--> statement-breakpoint
COMMENT ON COLUMN public.social_login_nonces.expires_at IS '해당 ID 토큰의 만료 시각. 이후에는 이 nonce 기록을 정리할 수 있다.';
--> statement-breakpoint

COMMENT ON TABLE public.user_consents IS '최초 가입 시 회원이 동의한 약관 버전과 필수 및 선택 동의 내역을 보존한다.';
--> statement-breakpoint
COMMENT ON COLUMN public.user_consents.user_id IS '가입 동의를 제출한 회원 식별자. 재로그인 시 최초 동의 기록을 유지한다.';
--> statement-breakpoint
COMMENT ON COLUMN public.user_consents.policy_version IS '가입 당시 제시한 약관 묶음의 버전.';
--> statement-breakpoint
COMMENT ON COLUMN public.user_consents.terms_accepted IS '서비스 이용약관 동의 여부. 가입 필수 항목이므로 true만 저장한다.';
--> statement-breakpoint
COMMENT ON COLUMN public.user_consents.privacy_accepted IS '개인정보 처리 관련 필수 동의 여부. 가입 시 true만 허용한다.';
--> statement-breakpoint
COMMENT ON COLUMN public.user_consents.marketing_opt_in IS '선택 사항인 마케팅 정보 수신 동의 여부. 동의하지 않거나 생략하면 false다.';
--> statement-breakpoint
COMMENT ON COLUMN public.user_consents.accepted_at IS '가입 동의를 처음 기록한 시각. 데이터베이스의 명령 실행 시각을 사용한다.';
--> statement-breakpoint

COMMENT ON TABLE public.user_sessions IS '일반 회원의 로그인 세션을 관리한다. 로그아웃 시 해당 세션을 삭제한다.';
--> statement-breakpoint
COMMENT ON COLUMN public.user_sessions.token_hash IS '회원 세션 쿠키 값의 SHA-256 해시. 쿠키 원문을 저장하지 않고 세션을 조회한다.';
--> statement-breakpoint
COMMENT ON COLUMN public.user_sessions.user_id IS '세션을 발급받은 회원 식별자. 인증된 요청의 처리 주체를 결정한다.';
--> statement-breakpoint
COMMENT ON COLUMN public.user_sessions.expires_at IS '회원 세션의 유효 기한. 이 시각부터 인증에 사용할 수 없다.';
--> statement-breakpoint

COMMENT ON TABLE public.storage_object_deletions IS '프로필에서 제거한 사진의 저장소 삭제와 재시도를 관리한다. 정리가 끝난 키도 재사용을 막기 위해 보존한다.';
--> statement-breakpoint
COMMENT ON COLUMN public.storage_object_deletions.object_key IS '삭제 대상으로 등록한 프로필 사진의 저장소 키. 같은 키는 다시 프로필에 연결할 수 없다.';
--> statement-breakpoint
COMMENT ON COLUMN public.storage_object_deletions.user_id IS '사진을 제거한 시점의 소유 회원 식별자.';
--> statement-breakpoint
COMMENT ON COLUMN public.storage_object_deletions.retired_at IS '사진을 프로필에서 분리하고 삭제 대상으로 등록한 시각. 최종 삭제 일정을 계산하는 기준이다.';
--> statement-breakpoint
COMMENT ON COLUMN public.storage_object_deletions.next_attempt_at IS '삭제 작업을 다시 시도할 수 있는 시각. 최종 삭제가 완료되면 NULL이다.';
--> statement-breakpoint

COMMENT ON TABLE public.interests IS '회원이 프로필에서 선택할 수 있는 관심사 목록을 관리한다.';
--> statement-breakpoint
COMMENT ON COLUMN public.interests.id IS '관심사 식별자. 회원의 관심사 선택 내역에서 참조한다.';
--> statement-breakpoint
COMMENT ON COLUMN public.interests.name IS '관심사 선택 화면에 표시하는 중복 없는 이름.';
--> statement-breakpoint
COMMENT ON COLUMN public.interests.sort_order IS '관심사 표시 순서. 작은 값부터 표시하고 같은 값은 식별자 순으로 정렬한다.';
--> statement-breakpoint

COMMENT ON TABLE public.user_interests IS '회원이 선택한 관심사를 연결한다. 같은 회원과 관심사의 조합은 한 번만 저장한다.';
--> statement-breakpoint
COMMENT ON COLUMN public.user_interests.user_id IS '관심사를 선택한 회원 식별자.';
--> statement-breakpoint
COMMENT ON COLUMN public.user_interests.interest_id IS '회원이 선택한 관심사 식별자. 선택 내역이 남아 있으면 해당 관심사를 삭제할 수 없다.';
--> statement-breakpoint

COMMENT ON TABLE public.brands IS '상품 등록과 회원의 선호 브랜드 선택에 사용하는 브랜드 마스터다.';
--> statement-breakpoint
COMMENT ON COLUMN public.brands.id IS '브랜드 식별자. 상품과 회원의 선호 브랜드 내역에서 참조한다.';
--> statement-breakpoint
COMMENT ON COLUMN public.brands.name IS '브랜드를 표시하는 고유 이름. 앞뒤 공백을 제외하고 1~40자로 등록한다.';
--> statement-breakpoint
COMMENT ON COLUMN public.brands.sort_order IS '브랜드 표시 순서. 작은 값부터 표시하고 같은 값은 식별자 순으로 정렬한다.';
--> statement-breakpoint

COMMENT ON TABLE public.user_preferred_brands IS '회원이 선호하는 브랜드를 연결한다. 동일 브랜드를 한 회원에게 중복 등록할 수 없다.';
--> statement-breakpoint
COMMENT ON COLUMN public.user_preferred_brands.user_id IS '선호 브랜드를 선택한 회원 식별자.';
--> statement-breakpoint
COMMENT ON COLUMN public.user_preferred_brands.brand_id IS '선택한 브랜드 식별자. 선호 내역이 남아 있으면 해당 브랜드를 삭제할 수 없다.';
--> statement-breakpoint

COMMENT ON TABLE public.admins IS '일반 회원과 별도로 관리자 로그인 자격과 계정 상태를 관리한다.';
--> statement-breakpoint
COMMENT ON COLUMN public.admins.id IS '관리자 계정 식별자. 관리자 세션과 계정 작업 이력에서 참조한다.';
--> statement-breakpoint
COMMENT ON COLUMN public.admins.login_id IS '관리자 로그인에 사용하는 고유 아이디. 영문 소문자, 숫자, 점, 밑줄, 하이픈으로 구성한다.';
--> statement-breakpoint
COMMENT ON COLUMN public.admins.name IS '관리자 계정을 구분하는 표시 이름. 앞뒤 공백을 제외하고 1~50자다.';
--> statement-breakpoint
COMMENT ON COLUMN public.admins.password_hash IS '관리자 비밀번호를 Argon2id로 해시한 검증용 값. 비밀번호 원문은 보관하지 않는다.';
--> statement-breakpoint
COMMENT ON COLUMN public.admins.status IS 'ACTIVE는 로그인 가능, LOCKED는 연속 실패로 잠김, DISABLED는 사용 중지 상태다. 잠금은 시간 경과만으로 풀리지 않는다.';
--> statement-breakpoint
COMMENT ON COLUMN public.admins.failed_login_count IS '연속 로그인 실패 횟수. 5회에 도달하면 계정이 잠기고 로그인 성공 또는 잠금 해제 시 0으로 돌아간다.';
--> statement-breakpoint
COMMENT ON COLUMN public.admins.must_change_password IS 'true이면 임시 비밀번호를 변경해야 관리자 업무 기능을 사용할 수 있다.';
--> statement-breakpoint
COMMENT ON COLUMN public.admins.last_login_at IS '가장 최근에 로그인에 성공한 시각. 성공 이력이 없으면 NULL이다.';
--> statement-breakpoint
COMMENT ON COLUMN public.admins.password_changed_at IS '현재 비밀번호가 설정된 시각. 최초 발급, 본인 변경 및 관리자 초기화를 포함한다.';
--> statement-breakpoint
COMMENT ON COLUMN public.admins.created_at IS '관리자 계정이 생성된 시각.';
--> statement-breakpoint
COMMENT ON COLUMN public.admins.updated_at IS '관리자 계정 정보나 인증 상태가 마지막으로 갱신된 시각.';
--> statement-breakpoint

COMMENT ON TABLE public.admin_sessions IS '관리자별 로그인 세션의 유휴 시간, 절대 만료 및 명시적 폐기를 관리한다.';
--> statement-breakpoint
COMMENT ON COLUMN public.admin_sessions.id IS '개별 관리자 세션의 내부 식별자.';
--> statement-breakpoint
COMMENT ON COLUMN public.admin_sessions.admin_id IS '이 세션을 발급받은 관리자 계정 식별자.';
--> statement-breakpoint
COMMENT ON COLUMN public.admin_sessions.token_hash IS '관리자 세션 쿠키 값의 SHA-256 해시. 인증 요청에 해당하는 세션을 찾는 고유 키다.';
--> statement-breakpoint
COMMENT ON COLUMN public.admin_sessions.created_at IS '관리자 세션 발급 시각.';
--> statement-breakpoint
COMMENT ON COLUMN public.admin_sessions.last_accessed_at IS '마지막으로 세션 인증에 성공한 시각. 발급 시 초기화하며 30분 이상 사용하지 않으면 인증을 거부한다.';
--> statement-breakpoint
COMMENT ON COLUMN public.admin_sessions.expires_at IS '발급 후 8시간으로 정한 절대 만료 시각. 세션을 사용해도 연장되지 않는다.';
--> statement-breakpoint
COMMENT ON COLUMN public.admin_sessions.revoked_at IS '로그아웃 등으로 세션을 폐기한 시각. NULL이어도 유효 기한과 유휴 시간 및 계정 상태를 확인해야 한다.';
--> statement-breakpoint

COMMENT ON TABLE public.admin_login_histories IS '관리자 로그인 시도, 로그아웃, 계정 생성과 상태 변경 및 비밀번호 관련 작업을 기록한다.';
--> statement-breakpoint
COMMENT ON COLUMN public.admin_login_histories.id IS '관리자 인증 또는 계정 관리 이벤트의 식별자.';
--> statement-breakpoint
COMMENT ON COLUMN public.admin_login_histories.admin_id IS '이벤트 대상 관리자 식별자. 로그인 아이디에 해당하는 계정이 없으면 NULL이다.';
--> statement-breakpoint
COMMENT ON COLUMN public.admin_login_histories.actor_id IS '계정에 작업을 수행한 관리자 식별자. 로그인 시도나 CLI 작업처럼 별도 인증 주체를 기록하지 않으면 NULL이다.';
--> statement-breakpoint
COMMENT ON COLUMN public.admin_login_histories.result IS '로그인 결과 또는 수행한 계정 작업 코드. SUCCESS는 로그인 성공, LOCK_TRIGGERED는 잠금 발생, PASSWORD_RESET은 비밀번호 초기화다.';
--> statement-breakpoint
COMMENT ON COLUMN public.admin_login_histories.ip_address IS '서버가 관측한 연결 상대의 주소. 프록시 주소일 수 있으며 클라이언트 정보를 기록하지 않은 작업은 NULL이다.';
--> statement-breakpoint
COMMENT ON COLUMN public.admin_login_histories.user_agent IS '로그인 요청의 User-Agent 정보. 클라이언트 정보를 기록하지 않은 작업은 NULL이다.';
--> statement-breakpoint
COMMENT ON COLUMN public.admin_login_histories.created_at IS '관리자 인증 또는 계정 관리 이벤트를 기록한 시각.';
--> statement-breakpoint

COMMENT ON TABLE public.product_categories IS '화장품과 뷰티 기기를 계층으로 분류한다. 상품은 활성 상태인 최하위 분류에 등록한다.';
--> statement-breakpoint
COMMENT ON COLUMN public.product_categories.id IS '상품 분류 식별자. 하위 분류와 상품에서 참조한다.';
--> statement-breakpoint
COMMENT ON COLUMN public.product_categories.parent_id IS '바로 위 분류의 식별자. 최상위 분류는 NULL이다.';
--> statement-breakpoint
COMMENT ON COLUMN public.product_categories.product_type IS 'COSMETIC은 화장품, DEVICE는 뷰티 기기를 뜻한다. 하위 분류는 부모와 같은 종류를 사용한다.';
--> statement-breakpoint
COMMENT ON COLUMN public.product_categories.name IS '상품 등록 시 선택하는 분류명. 앞뒤 공백을 제외하고 1~100자다.';
--> statement-breakpoint
COMMENT ON COLUMN public.product_categories.sort_order IS '같은 단계에서 분류를 표시할 순서. 작은 값이 우선한다.';
--> statement-breakpoint
COMMENT ON COLUMN public.product_categories.is_active IS '분류 사용 여부. false인 분류에는 새 상품을 등록할 수 없다.';
--> statement-breakpoint
COMMENT ON COLUMN public.product_categories.created_at IS '분류를 등록한 시각.';
--> statement-breakpoint
COMMENT ON COLUMN public.product_categories.updated_at IS '분류 정보가 마지막으로 변경된 시각.';
--> statement-breakpoint

COMMENT ON TABLE public.products IS '게시글에 태그할 수 있는 브랜드별 상품 마스터다. 가격과 색상, 용량 등은 옵션에서 관리한다.';
--> statement-breakpoint
COMMENT ON COLUMN public.products.id IS '상품 식별자. 같은 상품에 속한 옵션과 이미지를 연결한다.';
--> statement-breakpoint
COMMENT ON COLUMN public.products.brand_id IS '상품을 출시한 브랜드 식별자. 상품 등록 시 기존 브랜드를 선택한다.';
--> statement-breakpoint
COMMENT ON COLUMN public.products.category_id IS '상품을 등록한 최하위 분류의 식별자.';
--> statement-breakpoint
COMMENT ON COLUMN public.products.name IS '브랜드 안에서 중복될 수 없는 상품명. 게시글에 태그하면 작성 당시 이름을 별도로 보존한다.';
--> statement-breakpoint
COMMENT ON COLUMN public.products.description IS '상품에 대한 추가 설명. 등록하지 않으면 NULL이다.';
--> statement-breakpoint
COMMENT ON COLUMN public.products.status IS 'ACTIVE는 활성, INACTIVE는 비활성, DISCONTINUED는 단종, DRAFT는 초안이다. 활성 상품만 새 게시글에 등록 상품으로 태그할 수 있다.';
--> statement-breakpoint
COMMENT ON COLUMN public.products.created_at IS '상품을 등록한 시각.';
--> statement-breakpoint
COMMENT ON COLUMN public.products.updated_at IS '상품 기본 정보가 마지막으로 변경된 시각.';
--> statement-breakpoint

COMMENT ON TABLE public.product_variants IS '색상, 호수, 용량 등 게시글에서 선택할 상품 옵션을 관리한다. 옵션 구분이 없는 상품도 기본 옵션 하나를 갖는다.';
--> statement-breakpoint
COMMENT ON COLUMN public.product_variants.id IS '상품 옵션 식별자. 등록 상품을 게시글에 태그할 때 이 값을 참조한다.';
--> statement-breakpoint
COMMENT ON COLUMN public.product_variants.product_id IS '옵션이 속한 상품 식별자. 이 상품을 통해 브랜드와 분류를 찾는다.';
--> statement-breakpoint
COMMENT ON COLUMN public.product_variants.name IS '같은 상품 안에서 고유한 옵션명. 별도 옵션이 없는 상품은 기본이라는 이름으로 저장한다.';
--> statement-breakpoint
COMMENT ON COLUMN public.product_variants.price IS '옵션별 가격을 원 단위 정수로 저장한다. NULL은 가격 미입력이며 0원과 구분한다.';
--> statement-breakpoint
COMMENT ON COLUMN public.product_variants.is_default IS 'true는 별도 옵션이 없는 상품에 자동 생성한 기본 옵션이다. 이 경우 게시글에는 옵션명을 표시하지 않도록 NULL로 기록한다.';
--> statement-breakpoint
COMMENT ON COLUMN public.product_variants.is_active IS '옵션 사용 여부. false이면 새 게시글의 등록 상품 태그로 선택할 수 없다.';
--> statement-breakpoint
COMMENT ON COLUMN public.product_variants.sort_order IS '상품 내 옵션 표시 순서. 등록 요청의 배열 순서에 따라 0부터 부여한다.';
--> statement-breakpoint
COMMENT ON COLUMN public.product_variants.created_at IS '상품 옵션을 등록한 시각.';
--> statement-breakpoint
COMMENT ON COLUMN public.product_variants.updated_at IS '옵션 정보가 마지막으로 변경된 시각.';
--> statement-breakpoint

COMMENT ON TABLE public.product_images IS '상품 마스터에 등록한 이미지의 저장소 위치와 표시 순서를 관리한다.';
--> statement-breakpoint
COMMENT ON COLUMN public.product_images.id IS '상품 이미지 등록 건의 식별자.';
--> statement-breakpoint
COMMENT ON COLUMN public.product_images.product_id IS '이 이미지를 사용하는 상품 식별자.';
--> statement-breakpoint
COMMENT ON COLUMN public.product_images.object_key IS '상품 이미지 파일을 찾는 저장소 객체 키. 유효 기간이 있는 서명 URL은 저장하지 않는다.';
--> statement-breakpoint
COMMENT ON COLUMN public.product_images.sort_order IS '상품 내 이미지 표시 순서. 등록 요청 배열의 첫 이미지가 0이다.';
--> statement-breakpoint

COMMENT ON TABLE public.media_uploads IS '게시글에 첨부할 사진과 영상의 업로드, 검증, 연결 및 만료 후 파일 정리 상태를 관리한다.';
--> statement-breakpoint
COMMENT ON COLUMN public.media_uploads.id IS '업로드 발급 시 생성한 식별자. 업로드 완료 요청과 게시글 작성 시 uploadId로 사용한다.';
--> statement-breakpoint
COMMENT ON COLUMN public.media_uploads.user_id IS '업로드를 요청한 회원 식별자. 본인만 완료 검증과 게시글 첨부를 요청할 수 있다.';
--> statement-breakpoint
COMMENT ON COLUMN public.media_uploads.media_type IS 'IMAGE는 사진, VIDEO는 영상이다. 파일 크기와 검증 규칙을 결정한다.';
--> statement-breakpoint
COMMENT ON COLUMN public.media_uploads.content_type IS '업로드 요청의 MIME 유형. 사진은 image/jpeg, image/png, image/webp, 영상은 video/mp4, video/quicktime을 허용한다.';
--> statement-breakpoint
COMMENT ON COLUMN public.media_uploads.file_size IS '업로드 요청의 파일 크기(바이트). 실제 파일과 일치해야 하며 사진은 최대 10 MiB, 영상은 최대 50 MiB다.';
--> statement-breakpoint
COMMENT ON COLUMN public.media_uploads.temp_key IS '클라이언트가 서명된 PUT 요청으로 파일을 올리는 임시 객체 키. 검증된 원본과 별도로 정리한다.';
--> statement-breakpoint
COMMENT ON COLUMN public.media_uploads.staged_keys IS '최종 저장 전에 기록한 정리 대상 후보 키 목록. 검증에 성공해 채택한 키는 제외하고 남은 파일은 정리 시 삭제한다.';
--> statement-breakpoint
COMMENT ON COLUMN public.media_uploads.object_key IS '검증된 원본의 최종 저장소 키. 검증 완료 전에는 NULL이며 미첨부 상태로 만료되면 파일은 삭제될 수 있다.';
--> statement-breakpoint
COMMENT ON COLUMN public.media_uploads.thumbnail_object_key IS '검증된 영상에서 생성한 JPEG 썸네일 키. 사진이거나 영상 검증이 완료되지 않은 경우 NULL이다.';
--> statement-breakpoint
COMMENT ON COLUMN public.media_uploads.width IS '검증한 미디어의 가로 크기(픽셀). 검증 결과가 없으면 NULL이다.';
--> statement-breakpoint
COMMENT ON COLUMN public.media_uploads.height IS '검증한 미디어의 세로 크기(픽셀). 검증 결과가 없으면 NULL이다.';
--> statement-breakpoint
COMMENT ON COLUMN public.media_uploads.duration_ms IS '영상 재생 시간(밀리초). 최대 10,000이며 사진 또는 검증 결과가 없는 영상은 NULL이다.';
--> statement-breakpoint
COMMENT ON COLUMN public.media_uploads.status IS 'PENDING은 업로드 또는 검증 대기, READY는 첨부 가능, ATTACHED는 게시글 연결 완료, FAILED는 검증 실패, EXPIRED는 미첨부 만료다.';
--> statement-breakpoint
COMMENT ON COLUMN public.media_uploads.expires_at IS '발급 후 24시간인 게시글 첨부 기한. 이미 연결된 원본과 썸네일은 기한 이후에도 유지한다.';
--> statement-breakpoint
COMMENT ON COLUMN public.media_uploads.cleaned_at IS '임시 파일과 미사용 파일의 정리를 마친 시각. NULL이면 정리 대기 중이거나 재시도가 필요하다.';
--> statement-breakpoint
COMMENT ON COLUMN public.media_uploads.created_at IS '미디어 업로드 권한을 발급한 시각.';
--> statement-breakpoint
COMMENT ON COLUMN public.media_uploads.updated_at IS '업로드 상태 또는 파일 정리 정보가 마지막으로 갱신된 시각.';
--> statement-breakpoint

COMMENT ON TABLE public.posts IS '회원이 사진이나 영상을 첨부해 작성한 게시글이다. 첨부 순서와 상품 태그는 별도 테이블에 저장한다.';
--> statement-breakpoint
COMMENT ON COLUMN public.posts.id IS '게시글 식별자. 첨부 미디어와 상품 태그가 이 값을 참조한다.';
--> statement-breakpoint
COMMENT ON COLUMN public.posts.user_id IS '게시글 작성자의 회원 식별자. 요청을 인증한 세션에서 결정한다.';
--> statement-breakpoint
COMMENT ON COLUMN public.posts.content IS '앞뒤 공백을 제거한 게시글 본문. 최대 2,000자이며 생략하거나 공백만 입력하면 NULL이다.';
--> statement-breakpoint
COMMENT ON COLUMN public.posts.created_at IS '게시글을 작성한 시각. 최신순 정렬에 사용한다.';
--> statement-breakpoint
COMMENT ON COLUMN public.posts.updated_at IS '게시글을 마지막으로 갱신한 시각. 작성 시 생성 시각으로 초기화한다.';
--> statement-breakpoint

COMMENT ON TABLE public.post_media IS '게시글에 첨부한 사진과 영상을 표시 순서대로 연결한다. 한 게시글에 1~10개를 함께 첨부할 수 있다.';
--> statement-breakpoint
COMMENT ON COLUMN public.post_media.id IS '게시글과 미디어의 연결 식별자.';
--> statement-breakpoint
COMMENT ON COLUMN public.post_media.post_id IS '미디어가 첨부된 게시글 식별자.';
--> statement-breakpoint
COMMENT ON COLUMN public.post_media.sort_order IS '게시글 내 표시 순서. 0이 대표 미디어이며 같은 게시글에서 순서가 중복되지 않는다.';
--> statement-breakpoint
COMMENT ON COLUMN public.post_media.created_at IS '검증된 업로드를 게시글에 연결한 시각.';
--> statement-breakpoint
COMMENT ON COLUMN public.post_media.media_upload_id IS '작성자 소유의 검증된 업로드 식별자. 한 업로드는 한 번만 첨부할 수 있으며 연결 시 ATTACHED로 변경된다.';
--> statement-breakpoint

COMMENT ON TABLE public.post_product_tags IS '게시글 작성 당시 등록 상품과 직접 입력 상품의 명칭을 보존한다. 이후 마스터가 변경되어도 스냅샷은 유지한다.';
--> statement-breakpoint
COMMENT ON COLUMN public.post_product_tags.id IS '게시글에 추가된 개별 상품 태그의 식별자.';
--> statement-breakpoint
COMMENT ON COLUMN public.post_product_tags.post_id IS '상품 태그가 속한 게시글 식별자. 게시글당 최대 20개를 등록할 수 있다.';
--> statement-breakpoint
COMMENT ON COLUMN public.post_product_tags.sort_order IS '게시글 내 상품 태그 표시 순서. 요청 배열의 첫 항목부터 0으로 시작한다.';
--> statement-breakpoint
COMMENT ON COLUMN public.post_product_tags.created_at IS '상품 정보를 게시글에 기록한 시각.';
--> statement-breakpoint
COMMENT ON COLUMN public.post_product_tags.product_variant_id IS '등록 상품은 기본 옵션을 포함한 상품 옵션을 참조한다. NULL이면 사용자가 직접 입력한 상품이며 마스터를 생성하지 않는다.';
--> statement-breakpoint
COMMENT ON COLUMN public.post_product_tags.brand_name IS '게시글 작성 당시의 브랜드명. 등록 상품은 브랜드 마스터에서 가져오고 직접 입력 상품은 회원이 제공한다.';
--> statement-breakpoint
COMMENT ON COLUMN public.post_product_tags.product_name IS '게시글 작성 당시의 상품명. 등록 상품은 상품 마스터에서 가져오고 직접 입력 상품은 회원이 제공한다.';
--> statement-breakpoint
COMMENT ON COLUMN public.post_product_tags.variant_name IS '게시글 작성 당시의 색상, 호수 등 옵션명. 기본 옵션이거나 직접 입력 시 생략한 경우 NULL이다.';
