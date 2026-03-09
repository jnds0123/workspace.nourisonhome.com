import { useQuery } from '@tanstack/react-query';
import { statsApi } from '../api/stats';
import { queryKeys } from '../utils/queryKeys';

export function useDashboardStats() {
  return useQuery({
    queryKey: queryKeys.stats.dashboard(),
    queryFn: statsApi.dashboard,
    staleTime: 30000,
    refetchInterval: 60000,
  });
}
