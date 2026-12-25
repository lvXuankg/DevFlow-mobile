import { Redirect, useRouter } from 'expo-router';

import { DevKitPreview } from '@/components/dev-kit-preview';

export default function DevKitRoute() {
  const router = useRouter();

  if (!__DEV__) {
    return <Redirect href="/" />;
  }

  return (
    <DevKitPreview
      onBack={() => {
        if (router.canGoBack()) {
          router.back();
        } else {
          router.replace('/');
        }
      }}
    />
  );
}
