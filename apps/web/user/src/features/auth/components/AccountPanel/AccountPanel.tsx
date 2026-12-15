'use client';

import { ApiError, useGetMyProfile, useLogout } from '@cosmetic/api-client';

export function AccountPanel({ login }: { login?: string }) {
  const profile = useGetMyProfile({ query: { retry: false } });
  const logout = useLogout({
    mutation: { onSuccess: () => window.location.replace('/') },
  });
  if (profile.isPending)
    return <p role="status">프로필을 불러오는 중입니다.</p>;
  if (profile.data)
    return (
      <section>
        <h2>내 프로필</h2>
        <p>{profile.data.data.nickname ?? '별명 미설정'}</p>
        <button disabled={logout.isPending} onClick={() => logout.mutate()}>
          로그아웃
        </button>
        {logout.isError && (
          <p role="alert">로그아웃하지 못했습니다. 다시 시도해 주세요.</p>
        )}
      </section>
    );
  if (!(profile.error instanceof ApiError && profile.error.status === 401))
    return (
      <section>
        <p role="alert">프로필을 불러오지 못했습니다.</p>
        <button onClick={() => profile.refetch()}>다시 시도</button>
      </section>
    );
  return (
    <form method="post" action="/auth/kakao">
      {login === 'failed' && (
        <p role="alert">
          카카오 로그인을 완료하지 못했습니다. 다시 시도해 주세요.
        </p>
      )}
      {login === 'signup' && (
        <fieldset>
          <legend>최초 가입 동의</legend>
          <input type="hidden" name="signup" value="v1" />
          <label>
            <input type="checkbox" required name="terms" /> 이용약관 동의 (필수)
          </label>
          <label>
            <input type="checkbox" required name="privacy" /> 개인정보 수집·이용
            동의 (필수)
          </label>
          <label>
            <input type="checkbox" name="marketing" /> 마케팅 정보 수신 동의
            (선택)
          </label>
        </fieldset>
      )}
      <button className="kakao" type="submit">
        {login === 'signup' ? '동의하고 카카오로 가입' : '카카오 로그인'}
      </button>
    </form>
  );
}
