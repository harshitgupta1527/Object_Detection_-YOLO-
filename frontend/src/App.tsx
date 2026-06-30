
import { BrowserRouter as Router, Routes, Route } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

// We will create these pages later
import Dashboard from './pages/Dashboard';
import ImageDetection from './pages/ImageDetection';
import VideoDetection from './pages/VideoDetection';
import WebcamDetection from './pages/WebcamDetection';
import History from './pages/History';
import Reports from './pages/Reports';
import Login from './pages/Login';
import Register from './pages/Register';
import Layout from './components/Layout';
import LandingPage from './pages/LandingPage';

const queryClient = new QueryClient();

function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <Router>
        <Routes>
          <Route path="/" element={<LandingPage />} />
          <Route path="/login" element={<Login />} />
          <Route path="/register" element={<Register />} />
          
          <Route element={<Layout />}>
            <Route path="/dashboard" element={<Dashboard />} />
            <Route path="/detect/image" element={<ImageDetection />} />
            <Route path="/detect/video" element={<VideoDetection />} />
            <Route path="/detect/webcam" element={<WebcamDetection />} />
            <Route path="/history" element={<History />} />
            <Route path="/reports" element={<Reports />} />
          </Route>
        </Routes>
      </Router>
    </QueryClientProvider>
  );
}

export default App;
