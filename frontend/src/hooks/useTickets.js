import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { ticketsApi } from '../api/tickets';
import { queryKeys } from '../utils/queryKeys';
import toast from 'react-hot-toast';

export function useTickets(params) {
  return useQuery({
    queryKey: queryKeys.tickets.list(params),
    queryFn: () => ticketsApi.list(params),
  });
}

export function useTicket(id) {
  return useQuery({
    queryKey: queryKeys.tickets.detail(id),
    queryFn: () => ticketsApi.get(id),
    enabled: !!id,
  });
}

export function useTicketMessages(id) {
  return useQuery({
    queryKey: queryKeys.tickets.messages(id),
    queryFn: () => ticketsApi.getMessages(id),
    enabled: !!id,
    staleTime: 10000,
  });
}

export function useTicketAudit(id) {
  return useQuery({
    queryKey: queryKeys.tickets.audit(id),
    queryFn: () => ticketsApi.getAudit(id),
    enabled: !!id,
  });
}

export function useCreateTicket() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ticketsApi.create,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: queryKeys.tickets.all });
      toast.success('Ticket created');
    },
    onError: (err) => toast.error(err.message),
  });
}

export function useUpdateTicket(id) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (data) => ticketsApi.update(id, data),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: queryKeys.tickets.detail(id) });
      qc.invalidateQueries({ queryKey: queryKeys.tickets.all });
      toast.success('Ticket updated');
    },
    onError: (err) => toast.error(err.message),
  });
}

export function useDeleteTicket() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id) => ticketsApi.delete(id),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: queryKeys.tickets.all });
      toast.success('Ticket deleted');
    },
    onError: (err) => toast.error(err.message),
  });
}

export function useCreateMessage(ticketId) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (data) => ticketsApi.createMessage(ticketId, data),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: queryKeys.tickets.messages(ticketId) });
      qc.invalidateQueries({ queryKey: queryKeys.tickets.detail(ticketId) });
    },
    onError: (err) => toast.error(err.message),
  });
}
