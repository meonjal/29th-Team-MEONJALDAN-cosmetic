import { screen } from '@testing-library/react';
import { renderWithProviders } from '../test/render';
import HomePage from './page';

describe('HomePage', () => {
  it('서비스 이름을 보여 준다', async () => {
    renderWithProviders(await HomePage({ searchParams: Promise.resolve({}) }));

    expect(
      screen.getByRole('heading', { name: 'Cosmetic' }),
    ).toBeInTheDocument();
  });
});
