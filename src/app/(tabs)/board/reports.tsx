import { useLocalSearchParams } from 'expo-router';

import { ReportsScreen } from '@/components/agile/reports-screen';

export default function BoardReportsRoute() {
  const { boardId } = useLocalSearchParams<{ boardId?: string }>();
  return <ReportsScreen boardId={typeof boardId === 'string' ? boardId : undefined} />;
}
