import Link from 'next/link';
import type { ComponentProps } from 'react';
import styles from './Button.module.css';

interface Look {
  /** main은 화면에서 가장 중요한 행동 하나에만 쓴다. surface는 보조 행동, popup은 어두운 팝업 안에서 쓴다. popup-sub는 팝업 안의 보조 행동이다. */
  variant?: 'main' | 'surface' | 'popup' | 'popup-sub';
  /** lg 56 · md 52 · sm 48 은 폭을 채우고, xs 36 은 글자 길이에 맞춘다 */
  size?: 'lg' | 'md' | 'sm' | 'xs';
}

type Props = Look &
  (
    | ({ href: string } & Omit<
        ComponentProps<typeof Link>,
        'href' | 'className'
      >)
    | ({ href?: undefined } & Omit<ComponentProps<'button'>, 'className'>)
  );

/** href를 주면 링크가 된다 */
export function Button({ variant = 'main', size = 'lg', ...props }: Props) {
  const look = {
    className: styles.button,
    'data-variant': variant,
    'data-size': size,
  };
  if (props.href !== undefined) return <Link {...props} {...look} />;
  return <button type="button" {...props} {...look} />;
}
