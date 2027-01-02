import { Suspense } from 'react';
import { Screen } from '@/DS';
import { Upload } from '@/features/upload';

export default function UploadPage() {
  return (
    <Screen>
      <Suspense>
        <Upload />
      </Suspense>
    </Screen>
  );
}
