import { useLocalSearchParams } from 'expo-router';

import { PlanningScreen } from '@/components/agile/planning-screen';

export default function BoardPlanningRoute() {
  const { boardId } = useLocalSearchParams<{ boardId?: string }>();
  return <PlanningScreen boardId={typeof boardId === 'string' ? boardId : undefined} />;
}
