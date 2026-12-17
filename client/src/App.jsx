import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AuthProvider } from './context/AuthContext';
import ProtectedRoute from './components/ProtectedRoute';
import AppLayout from './layouts/AppLayout';
import LandingPage from './pages/LandingPage';
import LoginPage from './pages/LoginPage';
import RegisterPage from './pages/RegisterPage';
import DashboardPage from './pages/DashboardPage';
import ExplorePage from './pages/ExplorePage';
import ResourceDetailPage from './pages/ResourceDetailPage';
import ResourceFormPage from './pages/ResourceFormPage';
import MyListingsPage from './pages/MyListingsPage';
import IncomingRequestsPage from './pages/IncomingRequestsPage';
import MyBorrowingsPage from './pages/MyBorrowingsPage';
import ProfilePage from './pages/ProfilePage';
import EarningsPage from './pages/EarningsPage';
import MessagesPage from './pages/MessagesPage';

export default function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <Routes>
          <Route path="/" element={<LandingPage />} />
          <Route path="/login" element={<LoginPage />} />
          <Route path="/register" element={<RegisterPage />} />

          <Route
            element={
              <ProtectedRoute>
                <AppLayout />
              </ProtectedRoute>
            }
          >
            <Route path="/dashboard" element={<DashboardPage />} />
            <Route path="/explore" element={<ExplorePage />} />
            <Route path="/resources/new" element={<ResourceFormPage />} />
            <Route path="/resources/:id" element={<ResourceDetailPage />} />
            <Route path="/resources/:id/edit" element={<ResourceFormPage />} />
            <Route path="/my-listings" element={<MyListingsPage />} />
            <Route path="/incoming-requests" element={<IncomingRequestsPage />} />
            <Route path="/earnings" element={<EarningsPage />} />
            <Route path="/messages" element={<MessagesPage />} />
            <Route path="/my-borrowings" element={<MyBorrowingsPage />} />
            <Route path="/profile" element={<ProfilePage />} />
          </Route>

          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </BrowserRouter>
    </AuthProvider>
  );
}
