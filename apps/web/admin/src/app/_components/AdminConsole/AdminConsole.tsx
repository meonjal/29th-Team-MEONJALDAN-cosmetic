'use client';
import { useState, type FormEvent } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import {
  ApiError,
  useGetCurrentAdmin,
  useLoginAdmin,
  useChangeAdminPassword,
  useLogoutAdmin,
  useListAdmins,
  useUnlockAdmin,
  useCreateAdmin,
  useDisableAdmin,
  useEnableAdmin,
  useResetAdminPassword,
} from '@cosmetic/api-client';
import styles from './console.module.css';

function message(error: unknown) {
  if (error instanceof ApiError) {
    if (error.status === 429) return '잠시 후 다시 시도해 주세요.';
    if (error.status === 401)
      return '로그인 정보를 확인해 주세요. 5회 연속 실패하면 다른 관리자에게 잠금 해제를 요청하세요.';
    return error.body?.error?.message ?? '요청을 처리하지 못했습니다.';
  }
  return '서버에 연결할 수 없습니다. 잠시 후 다시 시도해 주세요.';
}
function Accounts({
  currentId,
  expired,
}: {
  currentId: string;
  expired: () => void;
}) {
  const list = useListAdmins({ query: { retry: false } });
  const unlock = useUnlockAdmin(),
    disable = useDisableAdmin(),
    enable = useEnableAdmin();
  const create = useCreateAdmin({ mutation: { gcTime: 0 } }),
    reset = useResetAdminPassword({ mutation: { gcTime: 0 } });
  const [notice, setNotice] = useState('');
  const [secret, setSecret] = useState('');
  const pending = [unlock, disable, enable, create, reset].some(
    (m) => m.isPending,
  );
  async function perform(task: () => Promise<string | void>) {
    setNotice('');
    try {
      const temporary = await task();
      if (temporary) setSecret(temporary);
      await list.refetch();
    } catch (error) {
      if (error instanceof ApiError && error.status === 401) expired();
      else setNotice(message(error));
    } finally {
      create.reset();
      reset.reset();
    }
  }
  function add(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const values = new FormData(form);
    void perform(async () => {
      const response = await create.mutateAsync({
        data: {
          name: String(values.get('name')),
          loginId: String(values.get('loginId')),
        },
      });
      form.reset();
      return response.data.temporaryPassword;
    });
  }
  return (
    <section className={styles.accounts}>
      <h2>관리자 계정</h2>
      {secret ? (
        <div role="status" className={styles.secret}>
          임시 비밀번호는 한 번만 표시됩니다.<code>{secret}</code>
          <button onClick={() => setSecret('')}>확인 후 닫기</button>
        </div>
      ) : (
        <form onSubmit={add} className={styles.add}>
          <input
            aria-label="새 관리자 이름"
            name="name"
            placeholder="이름"
            required
            maxLength={50}
          />
          <input
            aria-label="새 관리자 아이디"
            name="loginId"
            placeholder="로그인 아이디"
            required
            maxLength={50}
          />
          <button disabled={pending}>관리자 추가</button>
        </form>
      )}
      {notice && <p role="alert">{notice}</p>}
      {list.isError && (
        <p role="alert">
          계정 목록을 불러올 수 없습니다. 다시 로그인해 주세요.
        </p>
      )}
      {list.data?.data.map((account) => {
        const { id, name, status, loginId } = account;
        return (
          <div className={styles.row} key={id}>
            <div>
              <strong>{name}</strong>
              <small>{loginId}</small>
            </div>
            <span>
              {{ ACTIVE: '활성', DISABLED: '정지', LOCKED: '잠김' }[status]}
            </span>
            {id === currentId ? (
              <span>내 계정</span>
            ) : (
              <fieldset disabled={pending || !!secret}>
                {status === 'LOCKED' && (
                  <button
                    onClick={() =>
                      void perform(async () => {
                        await unlock.mutateAsync({ id });
                      })
                    }
                  >
                    잠금 해제
                  </button>
                )}
                {status === 'DISABLED' ? (
                  <button
                    onClick={() =>
                      void perform(async () => {
                        await enable.mutateAsync({ id });
                      })
                    }
                  >
                    활성화
                  </button>
                ) : (
                  <button
                    onClick={() => {
                      if (
                        window.confirm(
                          loginId + ' 계정을 정지하고 모든 세션을 종료할까요?',
                        )
                      )
                        void perform(async () => {
                          await disable.mutateAsync({ id });
                        });
                    }}
                  >
                    정지
                  </button>
                )}
                <button
                  onClick={() => {
                    if (
                      window.confirm(
                        loginId +
                          '의 비밀번호를 초기화하고 모든 세션을 종료할까요?',
                      )
                    )
                      void perform(
                        async () =>
                          (await reset.mutateAsync({ id })).data
                            .temporaryPassword,
                      );
                  }}
                >
                  비밀번호 초기화
                </button>
              </fieldset>
            )}
          </div>
        );
      })}
    </section>
  );
}

export function AdminConsole() {
  const cache = useQueryClient();
  const me = useGetCurrentAdmin({
    query: { retry: false },
  });
  const login = useLoginAdmin({ mutation: { gcTime: 0 } }),
    change = useChangeAdminPassword({ mutation: { gcTime: 0 } }),
    logout = useLogoutAdmin();
  const [editing, setEditing] = useState(false);
  const [notice, setNotice] = useState('');
  const admin = me.isError ? undefined : me.data?.data;
  const changing = !!admin && (admin.mustChangePassword || editing);
  const busy = login.isPending || change.isPending || logout.isPending;
  function clear(text: string) {
    cache.clear();
    setEditing(false);
    setNotice(text);
    void me.refetch();
  }
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    const password = String(data.get('password'));
    setNotice('');
    try {
      if (changing) {
        const newPassword = String(data.get('newPassword'));
        if (newPassword !== data.get('confirm')) {
          setNotice('새 비밀번호가 일치하지 않습니다.');
          return;
        }
        await change.mutateAsync({
          data: { currentPassword: password, newPassword },
        });
        form.reset();
        clear('비밀번호가 변경되었습니다. 다시 로그인해 주세요.');
      } else {
        await login.mutateAsync({
          data: { loginId: String(data.get('loginId')), password },
        });
        form.reset();
        const refreshed = await me.refetch();
        if (refreshed.isError)
          setNotice(
            '로그인 세션을 확인할 수 없습니다. 쿠키 설정을 확인하세요.',
          );
      }
    } catch (error) {
      setNotice(message(error));
    } finally {
      login.reset();
      change.reset();
    }
  }
  return (
    <main className={styles.surface}>
      <section className={admin && !changing ? styles.wide : styles.card}>
        <header>
          <div className={styles.mark} aria-hidden="true">
            C
          </div>
          <h1>Cosmetic Admin</h1>
        </header>
        {me.isPending ? (
          <p role="status">세션을 확인하고 있습니다.</p>
        ) : admin && !changing ? (
          <>
            <div className={styles.toolbar}>
              <strong>{admin.name} 님</strong>
              <button
                onClick={() => {
                  setNotice('');
                  setEditing(true);
                }}
              >
                비밀번호 변경
              </button>
            </div>
            <Accounts
              currentId={admin.id}
              expired={() => clear('세션이 만료되었습니다.')}
            />
          </>
        ) : (
          <form
            key={changing ? 'change' : 'login'}
            onSubmit={submit}
            className={styles.fields}
          >
            <h2>{changing ? '비밀번호 변경' : '관리자 로그인'}</h2>
            {admin?.mustChangePassword && (
              <p>임시 비밀번호를 변경한 후 관리자 기능을 사용할 수 있습니다.</p>
            )}
            {!changing && (
              <label>
                아이디
                <input
                  required
                  name="loginId"
                  autoComplete="username"
                  maxLength={50}
                />
              </label>
            )}
            <label>
              {changing ? '현재 비밀번호' : '비밀번호'}
              <input
                required
                name="password"
                type="password"
                autoComplete="current-password"
                maxLength={128}
              />
            </label>
            {changing && (
              <>
                <label>
                  새 비밀번호
                  <input
                    required
                    name="newPassword"
                    type="password"
                    autoComplete="new-password"
                    minLength={10}
                    maxLength={128}
                    placeholder="10~128자"
                  />
                </label>
                <label>
                  새 비밀번호 확인
                  <input
                    required
                    name="confirm"
                    type="password"
                    autoComplete="new-password"
                    minLength={10}
                    maxLength={128}
                  />
                </label>
              </>
            )}
            <button disabled={busy} className={styles.primary}>
              {changing ? '변경 후 다시 로그인' : '로그인'}
            </button>
            {editing && !admin?.mustChangePassword && (
              <button
                type="button"
                onClick={() => {
                  setNotice('');
                  setEditing(false);
                }}
              >
                취소
              </button>
            )}
          </form>
        )}
        {notice && <p role="alert">{notice}</p>}
        {admin && (
          <button
            className={styles.logout}
            disabled={busy}
            onClick={() =>
              logout.mutate(undefined, {
                onSuccess: () => clear('로그아웃했습니다.'),
                onError: (e) =>
                  e.status === 401
                    ? clear('세션이 만료되었습니다.')
                    : setNotice(message(e)),
              })
            }
          >
            로그아웃
          </button>
        )}
      </section>
    </main>
  );
}
