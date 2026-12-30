import { BackLink, PageTitle, Screen, TopBar } from '@/DS';
import { SkinForm } from '@/features/signup';

export default function SkinPage() {
  return (
    <Screen>
      <TopBar gap={16}>
        <BackLink href="/signup/nickname" />
      </TopBar>
      <PageTitle description="내 피부와 비슷한 사람들의 리뷰부터 보여드려요.">
        피부타입을 골라주세요!
      </PageTitle>
      <SkinForm />
    </Screen>
  );
}
