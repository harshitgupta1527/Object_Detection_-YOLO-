
import { useQuery } from '@tanstack/react-query';
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, LineChart, Line } from 'recharts';
import api from '@/lib/api';
import { Camera, Image as ImageIcon, Video, Activity } from 'lucide-react';

const Dashboard = () => {
  const { data, isLoading, isError } = useQuery({
    queryKey: ['dashboard'],
    queryFn: async () => {
      const res = await api.get('/analytics/dashboard');
      return res.data;
    },
    retry: 1
  });

  if (isLoading) return <div className="flex justify-center items-center h-64"><div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary"></div></div>;
  if (isError) {
    return (
      <div className="flex flex-col items-center justify-center h-64 space-y-4">
        <div className="text-destructive font-semibold text-lg flex items-center gap-2">
          <Activity className="h-5 w-5" /> Backend Offline
        </div>
        <div className="text-muted-foreground text-sm mb-2">We couldn't reach the server.</div>
        <button 
          onClick={() => window.location.reload()} 
          className="px-4 py-2 bg-primary text-primary-foreground rounded-md hover:bg-primary/90 text-sm font-medium transition-colors"
        >
          Retry
        </button>
      </div>
    );
  }
  if (!data) return null;

  const classData = Object.entries(data.detections_by_class).map(([name, value]) => ({ name, value }));

  return (
    <div className="space-y-8 animate-in fade-in slide-in-from-bottom-4 duration-500">
      <div className="grid grid-cols-1 md:grid-cols-4 gap-6">
        {[
          { label: 'Images Processed', value: data.total_images, icon: ImageIcon, color: 'text-blue-500' },
          { label: 'Videos Processed', value: data.total_videos, icon: Video, color: 'text-purple-500' },
          { label: 'Objects Detected', value: data.total_objects_detected, icon: Camera, color: 'text-green-500' },
          { label: 'Avg Confidence', value: `${(data.average_confidence * 100).toFixed(1)}%`, icon: Activity, color: 'text-orange-500' },
        ].map((stat, i) => (
          <div key={i} className="p-6 bg-card rounded-xl border border-border shadow-sm flex items-center space-x-4">
            <div className={`p-3 rounded-full bg-background ${stat.color} bg-opacity-10`}>
              <stat.icon className="w-6 h-6" />
            </div>
            <div>
              <p className="text-sm font-medium text-muted-foreground">{stat.label}</p>
              <h3 className="text-2xl font-bold">{stat.value}</h3>
            </div>
          </div>
        ))}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="p-6 bg-card rounded-xl border border-border shadow-sm">
          <h3 className="text-lg font-semibold mb-4">Daily Activity (Last 7 Days)</h3>
          <div className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={data.daily_activity}>
                <XAxis dataKey="date" stroke="#888888" fontSize={12} tickLine={false} axisLine={false} />
                <YAxis stroke="#888888" fontSize={12} tickLine={false} axisLine={false} />
                <Tooltip />
                <Line type="monotone" dataKey="count" stroke="hsl(var(--primary))" strokeWidth={2} dot={{ r: 4 }} />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="p-6 bg-card rounded-xl border border-border shadow-sm">
          <h3 className="text-lg font-semibold mb-4">Top Detected Classes</h3>
          <div className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={classData}>
                <XAxis dataKey="name" stroke="#888888" fontSize={12} tickLine={false} axisLine={false} />
                <YAxis stroke="#888888" fontSize={12} tickLine={false} axisLine={false} />
                <Tooltip cursor={{ fill: 'transparent' }} />
                <Bar dataKey="value" fill="hsl(var(--primary))" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>
    </div>
  );
};

export default Dashboard;
