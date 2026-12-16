import { screen, fireEvent, waitFor } from '@testing-library/react';
import { setApiBaseUrl } from '@cosmetic/api-client';
import { http, HttpResponse } from 'msw';
import { renderWithProviders } from '../../../test/render';
import { server } from '../../../test/setup';
import { AdminConsole } from './AdminConsole';
it('로그인 후 임시 비밀번호를 바꾸기 전에는 관리 기능을 숨긴다', async () => {
  setApiBaseUrl('http://localhost:3000');
  let signed = false;
  const admin = {
    data: { name: '테스트', loginId: 'operator', mustChangePassword: true },
  };
  server.use(
    http.get('*/api/admin/auth/me', () =>
      signed
        ? HttpResponse.json(admin)
        : HttpResponse.json({}, { status: 401 }),
    ),
    http.post('*/api/admin/auth/login', ({ request }) => {
      signed = request.headers.get('X-CSRF-Protection') === '1';
      return HttpResponse.json(admin);
    }),
  );
  renderWithProviders(<AdminConsole />);
  fireEvent.change(await screen.findByLabelText('아이디'), {
    target: { value: 'operator' },
  });
  fireEvent.change(screen.getByLabelText('비밀번호'), {
    target: { value: 'test-password' },
  });
  fireEvent.click(screen.getByRole('button', { name: '로그인' }));
  expect(await screen.findByLabelText('새 비밀번호')).toBeInTheDocument();
  expect(screen.queryByText('관리자 추가')).not.toBeInTheDocument();
});

it('잠긴 다른 계정을 해제하면 목록을 새로 읽고 로그아웃 시 관리 화면을 지운다', async () => {
  setApiBaseUrl('http://localhost:3000');
  let signed = true,
    locked = true;
  const me = {
    id: 'operator',
    name: '운영자',
    loginId: 'operator',
    mustChangePassword: false,
    status: 'ACTIVE',
  };
  server.use(
    http.get('*/api/admin/auth/me', () =>
      signed
        ? HttpResponse.json({ data: me })
        : HttpResponse.json({}, { status: 401 }),
    ),
    http.get('*/api/admin/admins', () =>
      HttpResponse.json({
        data: [
          me,
          {
            id: 'other',
            loginId: 'other',
            name: '다른 관리자',
            status: locked ? 'LOCKED' : 'ACTIVE',
          },
        ],
      }),
    ),
    http.post('*/api/admin/admins/other/unlock', () => {
      locked = false;
      return HttpResponse.json({ data: {} });
    }),
    http.post('*/api/admin/auth/logout', () => {
      signed = false;
      return new HttpResponse(null, { status: 204 });
    }),
  );
  renderWithProviders(<AdminConsole />);
  fireEvent.click(await screen.findByRole('button', { name: '잠금 해제' }));
  await waitFor(() => expect(screen.getAllByText('활성')).toHaveLength(2));
  fireEvent.click(screen.getByRole('button', { name: '로그아웃' }));
  expect(await screen.findByLabelText('아이디')).toBeInTheDocument();
  expect(screen.queryByText('다른 관리자')).not.toBeInTheDocument();
});
