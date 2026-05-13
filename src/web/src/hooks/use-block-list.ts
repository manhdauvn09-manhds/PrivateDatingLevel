import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import ky from 'ky';

export function useBlockList() {
  return useQuery({
    queryKey: ['block-list'],
    queryFn: async () => {
      const res = await ky.get('/api/profile/block-list').json();
      return res;
    },
  });
}

export function useBlockUser() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (userId: string) => {
      const res = await ky.post('/api/profile/block-list', { json: { userId } }).json();
      return res;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['block-list'] });
    },
  });
}

export function useUnblockUser() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (userId: string) => {
      const res = await ky.delete('/api/profile/block-list', { json: { userId } }).json();
      return res;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['block-list'] });
    },
  });
}

export function useClearAllBlocks() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async () => {
      const res = await ky.delete('/api/profile/block-list', { json: { all: true } }).json();
      return res;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['block-list'] });
    },
  });
}
