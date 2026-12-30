import { BackLink, PageTitle, Screen, TopBar } from '@/DS';
import { NicknameForm } from '@/features/signup';

export default function NicknamePage() {
  return (
    <Screen>
      <TopBar gap={20}>
        <BackLink href="/login" />
      </TopBar>
      <PageTitle small description="나중에 프로필에서 바꿀 수 있어요.">
        어떤 이름으로{'\n'}불러드릴까요?
      </PageTitle>
      <NicknameForm />
    </Screen>
  );
}
