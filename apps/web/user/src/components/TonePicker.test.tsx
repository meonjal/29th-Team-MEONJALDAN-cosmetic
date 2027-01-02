import { fireEvent, screen } from '@testing-library/react';
import { renderWithProviders } from '../test/render';
import { TonePicker } from './TonePicker';

describe('TonePicker', () => {
  it('고른 톤을 다시 누르면 비운다', () => {
    const onChange = vi.fn();
    renderWithProviders(<TonePicker value="봄 웜" onChange={onChange} />);

    fireEvent.click(screen.getByRole('button', { name: '여름 쿨' }));
    expect(onChange).toHaveBeenLastCalledWith('여름 쿨');

    fireEvent.click(screen.getByRole('button', { name: '봄 웜' }));
    expect(onChange).toHaveBeenLastCalledWith(null);
  });
});
