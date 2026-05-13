import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import ky from 'ky';

export function usePartnership(roomId: string) {
  return useQuery({
    queryKey: ['partnership', roomId],
    queryFn: async () => {
      const res = await ky.get(`/api/rooms/friend-rooms/${roomId}/partnership`).json();
      return res;
    },
  });
}

export function useDissolvePartnership(roomId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async () => {
      const res = await ky.post(`/api/rooms/friend-rooms/${roomId}/dissolve`).json();
      return res;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['partnership', roomId] });
    },
  });
}
