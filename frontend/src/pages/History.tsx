
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Trash2, ExternalLink } from 'lucide-react';
import { Button } from '@/components/ui/button';
import api from '@/lib/api';

const History = () => {
  const queryClient = useQueryClient();

  const { data: logs, isLoading, isError } = useQuery({
    queryKey: ['history'],
    queryFn: async () => {
      const res = await api.get('/history');
      return res.data;
    },
    retry: 1
  });

  const deleteMutation = useMutation({
    mutationFn: (id: number) => api.delete(`/history/${id}`),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['history'] });
    }
  });

  if (isLoading) return <div className="flex justify-center items-center h-64"><div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary"></div></div>;
  if (isError) {
    return (
      <div className="flex flex-col items-center justify-center h-64 space-y-4">
        <div className="text-destructive font-semibold text-lg">Backend Offline</div>
        <div className="text-muted-foreground text-sm mb-2">We couldn't load your history.</div>
        <Button onClick={() => window.location.reload()} variant="outline">Retry</Button>
      </div>
    );
  }

  return (
    <div className="space-y-6 animate-in fade-in slide-in-from-bottom-4 duration-500">
      <div className="flex justify-between items-center">
        <div>
          <h2 className="text-2xl font-bold tracking-tight">Detection History</h2>
          <p className="text-muted-foreground">Review your past object detection logs</p>
        </div>
      </div>

      <div className="bg-card border border-border rounded-xl overflow-hidden shadow-sm">
        <div className="overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="text-xs text-muted-foreground uppercase bg-muted/50 border-b border-border">
              <tr>
                <th className="px-6 py-4 font-semibold">Date</th>
                <th className="px-6 py-4 font-semibold">Type</th>
                <th className="px-6 py-4 font-semibold">Objects</th>
                <th className="px-6 py-4 font-semibold">Avg Conf</th>
                <th className="px-6 py-4 font-semibold text-right">Actions</th>
              </tr>
            </thead>
            <tbody>
              {logs?.length === 0 && (
                <tr>
                  <td colSpan={5} className="px-6 py-8 text-center text-muted-foreground">
                    No history logs found. Start detecting to see them here.
                  </td>
                </tr>
              )}
              {logs?.map((log: any) => (
                <tr key={log.id} className="border-b border-border hover:bg-accent/50 transition-colors">
                  <td className="px-6 py-4">
                    {new Date(log.created_at).toLocaleString()}
                  </td>
                  <td className="px-6 py-4 capitalize">
                    <span className={`px-2 py-1 rounded-full text-xs font-medium ${
                      log.media_type === 'image' ? 'bg-blue-500/10 text-blue-500' :
                      log.media_type === 'video' ? 'bg-purple-500/10 text-purple-500' :
                      'bg-green-500/10 text-green-500'
                    }`}>
                      {log.media_type}
                    </span>
                  </td>
                  <td className="px-6 py-4 font-medium">{log.total_objects}</td>
                  <td className="px-6 py-4">
                    {log.avg_confidence ? `${(log.avg_confidence * 100).toFixed(1)}%` : 'N/A'}
                  </td>
                  <td className="px-6 py-4 text-right space-x-2">
                    {log.processed_file_path && (
                      <Button variant="ghost" size="icon" title="View Result" onClick={() => window.open(`http://localhost:8000${log.processed_file_path}`, '_blank')}>
                        <ExternalLink className="h-4 w-4" />
                      </Button>
                    )}
                    <Button variant="ghost" size="icon" className="text-destructive hover:text-destructive hover:bg-destructive/10" onClick={() => deleteMutation.mutate(log.id)}>
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};

export default History;
