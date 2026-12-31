'use client';

import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Icon } from './Icon';
import styles from './Popup.module.css';

interface Props {
  title: string;
  description?: string;
  onClose: () => void;
  /**
   * dialog는 가운데에서 한 번 확인할 때, sheet는 아래에서 몇 개 중에 고를 때 쓴다.
   * menu는 할 일 목록만 아래쪽에 띄운다. 제목은 화면 읽기 프로그램만 읽는다.
   */
  kind?: 'dialog' | 'sheet' | 'menu';
  children: ReactNode;
}

/** 화면을 어둡게 하고 띄우는 진한 팝업. 열려 있는 동안에만 렌더링한다. */
export function Popup({
  title,
  description,
  onClose,
  kind = 'dialog',
  children,
}: Props) {
  const ref = useRef<HTMLDialogElement>(null);
  const [closing, setClosing] = useState(false);
  const close = () => setClosing(true);

  useEffect(() => {
    const dialog = ref.current;
    dialog?.showModal();
    // 그냥 두면 첫 버튼(닫기)이 골라진 채로 떠서 테두리가 보인다. 키보드로 옮겨 다닐 때는 그대로 보인다.
    dialog?.focus();
    return () => dialog?.close();
  }, []);

  // 사라지는 움직임이 끝난 다음에 닫는다
  useEffect(() => {
    if (!closing) return;
    const timer = setTimeout(onClose, 160);
    return () => clearTimeout(timer);
  }, [closing, onClose]);

  return (
    <dialog
      ref={ref}
      tabIndex={-1}
      className={styles.popup}
      data-kind={kind}
      data-closing={closing || undefined}
      aria-label={title}
      onCancel={(e) => {
        e.preventDefault();
        close();
      }}
      onClick={(e) => e.target === e.currentTarget && close()}
    >
      {kind !== 'menu' && (
        <header className={styles.head}>
          <h2>{title}</h2>
          <button type="button" onClick={close} aria-label="닫기">
            <Icon name="close-white" />
          </button>
          {description && <p>{description}</p>}
        </header>
      )}
      {children}
    </dialog>
  );
}
