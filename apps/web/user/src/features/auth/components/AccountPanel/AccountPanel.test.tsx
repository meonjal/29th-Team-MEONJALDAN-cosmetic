import { screen } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { renderWithProviders } from '@/test/render';
import { server } from '@/test/setup';
import { AccountPanel } from './AccountPanel';

it('인증 전에는 로그인 폼을 표시하며 가입 시 필수 항목만 강제한다', async () => {
  server.use(
    http.get('*/api/users/me/profile', () =>
      HttpResponse.json(
        {
          error: {
            code: 'USER_UNAUTHORIZED',
            message: '사용자 인증이 필요합니다.',
          },
        },
        { status: 401 },
      ),
    ),
  );
  renderWithProviders(<AccountPanel login="signup" />);
  const button = await screen.findByRole('button', {
    name: '동의하고 카카오로 가입',
  });
  expect(button.closest('form')).toHaveAttribute('action', '/auth/kakao');
  expect(screen.getByLabelText(/이용약관/)).toBeRequired();
  expect(screen.getByLabelText(/개인정보/)).toBeRequired();
  expect(screen.getByLabelText(/마케팅/)).not.toBeRequired();
});

it('로그인한 계정의 별명과 로그아웃 버튼을 표시한다', async () => {
  server.use(
    http.get('*/api/users/me/profile', () =>
      HttpResponse.json({ data: { nickname: '테스트 회원' } }),
    ),
  );
  renderWithProviders(<AccountPanel />);
  expect(await screen.findByText('테스트 회원')).toBeInTheDocument();
  expect(screen.getByRole('button', { name: '로그아웃' })).toBeInTheDocument();
});
