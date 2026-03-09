import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { agentsApi } from '../api/agents';
import { queryKeys } from '../utils/queryKeys';
import toast from 'react-hot-toast';

export function useAgents() {
  return useQuery({
    queryKey: queryKeys.agents.list(),
    queryFn: agentsApi.list,
    staleTime: 60000,
  });
}

export function useOnlineAgents() {
  return useQuery({
    queryKey: queryKeys.agents.online(),
    queryFn: agentsApi.getOnline,
    staleTime: 30000,
    refetchInterval: 60000,
  });
}

export function useUpdatePresence() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, presence }) => agentsApi.updatePresence(id, presence),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: queryKeys.agents.all });
    },
    onError: (err) => toast.error(err.message),
  });
}

export function useCreateAgent() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: agentsApi.create,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: queryKeys.agents.all });
      toast.success('Agent created');
    },
    onError: (err) => toast.error(err.message),
  });
}

export function useUpdateAgent(id) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (data) => agentsApi.update(id, data),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: queryKeys.agents.all });
      toast.success('Agent updated');
    },
    onError: (err) => toast.error(err.message),
  });
}

export function useDeleteAgent() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id) => agentsApi.delete(id),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: queryKeys.agents.all });
      toast.success('Agent deleted');
    },
    onError: (err) => toast.error(err.message),
  });
}
