import { useLocalSearchParams } from 'expo-router';

import { AutomationScreen } from '@/components/automation/automation-screen';

export default function BoardAutomationRoute() {
  const { boardId } = useLocalSearchParams<{ boardId?: string }>();
  return <AutomationScreen boardId={typeof boardId === 'string' ? boardId : undefined} />;
}
