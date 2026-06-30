
import { Link } from 'react-router-dom';
import { Camera, Zap, Shield, BarChart3, ChevronRight } from 'lucide-react';
import { Button } from '@/components/ui/button';

const LandingPage = () => {
  return (
    <div className="min-h-screen bg-background">
      {/* Navbar */}
      <nav className="border-b border-border bg-card/50 backdrop-blur-md sticky top-0 z-50">
        <div className="max-w-7xl mx-auto px-6 h-16 flex items-center justify-between">
          <div className="flex items-center space-x-2">
            <Camera className="w-6 h-6 text-primary" />
            <span className="text-xl font-bold">AI Vision</span>
          </div>
          <div className="space-x-4">
            <Link to="/login"><Button variant="ghost">Log in</Button></Link>
            <Link to="/register"><Button>Get Started</Button></Link>
          </div>
        </div>
      </nav>

      {/* Hero Section */}
      <section className="py-24 px-6 relative overflow-hidden">
        <div className="absolute top-0 left-1/2 -translate-x-1/2 w-[1000px] h-[500px] bg-primary/20 rounded-full blur-[120px] -z-10"></div>
        <div className="max-w-4xl mx-auto text-center space-y-8 animate-in fade-in slide-in-from-bottom-8 duration-700">
          <h1 className="text-5xl md:text-7xl font-extrabold tracking-tight">
            Enterprise-Grade <br />
            <span className="text-transparent bg-clip-text bg-gradient-to-r from-primary to-blue-600">Object Detection</span>
          </h1>
          <p className="text-xl text-muted-foreground max-w-2xl mx-auto leading-relaxed">
            Harness the power of YOLOv11 for real-time image and video analysis. Uncover insights, track objects, and monitor streams with unprecedented accuracy.
          </p>
          <div className="flex items-center justify-center space-x-4 pt-4">
            <Link to="/register">
              <Button size="lg" className="h-14 px-8 text-lg font-semibold rounded-full shadow-lg hover:shadow-primary/25 transition-all">
                Start Detecting for Free <ChevronRight className="ml-2 w-5 h-5" />
              </Button>
            </Link>
          </div>
        </div>
      </section>

      {/* Features */}
      <section className="py-24 bg-accent/30 border-y border-border">
        <div className="max-w-7xl mx-auto px-6">
          <div className="text-center mb-16">
            <h2 className="text-3xl font-bold">Powerful Capabilities</h2>
            <p className="text-muted-foreground mt-4">Everything you need for production AI computer vision.</p>
          </div>
          
          <div className="grid md:grid-cols-3 gap-8">
            {[
              { icon: Zap, title: "Real-Time Processing", desc: "Process images, videos, and live webcam feeds with sub-millisecond inference times using optimized YOLO pipelines." },
              { icon: BarChart3, title: "Advanced Analytics", desc: "Gain actionable insights with detailed dashboards, object counting, and confidence distribution charts." },
              { icon: Shield, title: "Secure & Scalable", desc: "Built on an enterprise stack with JWT authentication, PostgreSQL, and Docker deployment ready architecture." }
            ].map((f, i) => (
              <div key={i} className="bg-card p-8 rounded-2xl border border-border shadow-sm hover:shadow-md transition-shadow">
                <div className="w-12 h-12 bg-primary/10 rounded-xl flex items-center justify-center mb-6">
                  <f.icon className="w-6 h-6 text-primary" />
                </div>
                <h3 className="text-xl font-semibold mb-3">{f.title}</h3>
                <p className="text-muted-foreground leading-relaxed">{f.desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Footer */}
      <footer className="py-12 border-t border-border bg-card text-center text-muted-foreground">
        <p>© 2026 AI Vision Platform. Built for Production.</p>
      </footer>
    </div>
  );
};

export default LandingPage;
