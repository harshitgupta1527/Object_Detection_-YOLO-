import { useState } from 'react';
import { Download, FileText, FileJson, FileSpreadsheet, Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import api from '@/lib/api';

const Reports = () => {
  const [loading, setLoading] = useState<'pdf' | 'csv' | 'json' | null>(null);

  const downloadReport = async (type: 'pdf' | 'csv' | 'json') => {
    setLoading(type);
    try {
      const response = await api.get(`/reports/${type}`, {
        responseType: type === 'json' ? 'json' : 'blob'
      });
      
      if (type === 'json') {
        const dataStr = "data:text/json;charset=utf-8," + encodeURIComponent(JSON.stringify(response.data, null, 2));
        const downloadAnchorNode = document.createElement('a');
        downloadAnchorNode.setAttribute("href", dataStr);
        downloadAnchorNode.setAttribute("download", `report_${new Date().getTime()}.json`);
        document.body.appendChild(downloadAnchorNode);
        downloadAnchorNode.click();
        downloadAnchorNode.remove();
      } else {
        const url = window.URL.createObjectURL(new Blob([response.data]));
        const link = document.createElement('a');
        link.href = url;
        link.setAttribute('download', `report_${new Date().getTime()}.${type}`);
        document.body.appendChild(link);
        link.click();
        link.remove();
      }
    } catch (error) {
      console.error(`Failed to download ${type} report`, error);
    } finally {
      setLoading(null);
    }
  };

  return (
    <div className="space-y-6 animate-in fade-in slide-in-from-bottom-4 duration-500 max-w-4xl mx-auto">
      <div>
        <h2 className="text-3xl font-bold tracking-tight bg-gradient-to-r from-primary to-primary/60 bg-clip-text text-transparent">Detection Reports</h2>
        <p className="text-muted-foreground mt-2">Generate and download comprehensive analytics reports of your object detection history.</p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mt-8">
        {/* PDF Report Card */}
        <div className="bg-card border border-border/50 rounded-2xl p-8 flex flex-col items-center text-center shadow-lg hover:shadow-primary/5 transition-all hover:-translate-y-1">
          <div className="w-16 h-16 rounded-full bg-red-500/10 flex items-center justify-center mb-6">
            <FileText className="w-8 h-8 text-red-500" />
          </div>
          <h3 className="text-xl font-semibold mb-2">PDF Report</h3>
          <p className="text-sm text-muted-foreground mb-8 flex-grow">A formatted, easy-to-read document summarizing your detection statistics and recent activity.</p>
          <Button 
            className="w-full bg-red-500 hover:bg-red-600 text-white" 
            onClick={() => downloadReport('pdf')}
            disabled={loading !== null}
          >
            {loading === 'pdf' ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : <Download className="w-4 h-4 mr-2" />}
            Download PDF
          </Button>
        </div>

        {/* CSV Report Card */}
        <div className="bg-card border border-border/50 rounded-2xl p-8 flex flex-col items-center text-center shadow-lg hover:shadow-primary/5 transition-all hover:-translate-y-1">
          <div className="w-16 h-16 rounded-full bg-green-500/10 flex items-center justify-center mb-6">
            <FileSpreadsheet className="w-8 h-8 text-green-500" />
          </div>
          <h3 className="text-xl font-semibold mb-2">CSV Export</h3>
          <p className="text-sm text-muted-foreground mb-8 flex-grow">Raw data export for use in Excel, Google Sheets, or custom data analysis pipelines.</p>
          <Button 
            className="w-full bg-green-500 hover:bg-green-600 text-white" 
            onClick={() => downloadReport('csv')}
            disabled={loading !== null}
          >
            {loading === 'csv' ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : <Download className="w-4 h-4 mr-2" />}
            Download CSV
          </Button>
        </div>

        {/* JSON Report Card */}
        <div className="bg-card border border-border/50 rounded-2xl p-8 flex flex-col items-center text-center shadow-lg hover:shadow-primary/5 transition-all hover:-translate-y-1">
          <div className="w-16 h-16 rounded-full bg-blue-500/10 flex items-center justify-center mb-6">
            <FileJson className="w-8 h-8 text-blue-500" />
          </div>
          <h3 className="text-xl font-semibold mb-2">JSON Data</h3>
          <p className="text-sm text-muted-foreground mb-8 flex-grow">Structured data export ideal for developer integration and automated processing.</p>
          <Button 
            className="w-full bg-blue-500 hover:bg-blue-600 text-white" 
            onClick={() => downloadReport('json')}
            disabled={loading !== null}
          >
            {loading === 'json' ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : <Download className="w-4 h-4 mr-2" />}
            Download JSON
          </Button>
        </div>
      </div>
    </div>
  );
};

export default Reports;
