import { Redirect } from 'expo-router';

import { ErrorStateGalleryScreen } from '@/components/error';

export default function ErrorGalleryRoute() {
  if (!__DEV__) {
    return <Redirect href="/" />;
  }
  return <ErrorStateGalleryScreen />;
}
