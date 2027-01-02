import { fireEvent, screen } from '@testing-library/react';
import { renderWithProviders } from '../test/render';
import { FollowButton } from './FollowButton';

describe('FollowButton', () => {
  it('누르면 팔로우하고 다시 누르면 끊는다', () => {
    renderWithProviders(<FollowButton nickname="립덕후" />);
    const button = screen.getByRole('button', { name: '립덕후 팔로우' });
    expect(button).toHaveAttribute('aria-pressed', 'false');

    fireEvent.click(button);
    expect(button).toHaveAttribute('aria-pressed', 'true');
    expect(button).toHaveTextContent('팔로잉');

    fireEvent.click(button);
    expect(button).toHaveAttribute('aria-pressed', 'false');
  });
});
