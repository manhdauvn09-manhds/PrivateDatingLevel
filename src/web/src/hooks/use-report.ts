import { useMutation } from '@tanstack/react-query';
import ky from 'ky';

export function useReportUser() {
  return useMutation({
    mutationFn: async (payload: any) => {
      const res = await ky.post('/api/report', { json: payload }).json();
      return res;
    },
  });
}
