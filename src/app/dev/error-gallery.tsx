import { ErrorStateGalleryScreen } from '@/components/error';

export default function ErrorGalleryRoute() {
  if (!__DEV__) {
    return null;
  }
  return <ErrorStateGalleryScreen />;
}
