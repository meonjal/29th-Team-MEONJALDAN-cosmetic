import { screen } from '@testing-library/react';
import { renderWithProviders } from '../test/render';
import LandingPage from './page';

describe('LandingPage', () => {
  it('서비스 이름과 시작하기를 보여 준다', async () => {
    renderWithProviders(
      await LandingPage({ searchParams: Promise.resolve({}) }),
    );

    expect(screen.getByRole('heading', { name: '바름' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: '시작하기' })).toHaveAttribute(
      'href',
      '/login',
    );
  });

  it('카카오 로그인에서 돌아오면 로그인 폼을 보여 준다', async () => {
    renderWithProviders(
      await LandingPage({ searchParams: Promise.resolve({ login: 'signup' }) }),
    );

    expect(
      screen.queryByRole('link', { name: '시작하기' }),
    ).not.toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent(
      '프로필을 불러오는 중입니다.',
    );
  });
});
