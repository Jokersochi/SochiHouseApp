import React, { Suspense, lazy } from 'react'
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom'
import { Toaster } from 'react-hot-toast'
import { AuthProvider, useAuth } from './context/AuthContext'
import { Layout } from './components/layout/Layout'
import { Landing } from './pages/Landing'

const QuickPdf = lazy(() => import('./pages/QuickPdf').then((module) => ({ default: module.QuickPdf })))
const Studio = lazy(() => import('./pages/Studio').then((module) => ({ default: module.Studio })))
const Projects = lazy(() => import('./pages/Projects').then((module) => ({ default: module.Projects })))
const Login = lazy(() => import('./pages/Login').then((module) => ({ default: module.Login })))
const Register = lazy(() => import('./pages/Register').then((module) => ({ default: module.Register })))
const SharedProject = lazy(() => import('./pages/SharedProject').then((module) => ({ default: module.SharedProject })))
const Privacy = lazy(() => import('./pages/Privacy').then((module) => ({ default: module.Privacy })))

function RouteLoading() {
  return <div style={{ minHeight: 240, display: 'grid', placeItems: 'center', color: 'var(--text-muted)' }}>Загружаем…</div>
}

function deferredRoute(element: React.ReactNode) {
  return <Suspense fallback={<RouteLoading />}>{element}</Suspense>
}

function AppRoutes() {
  const { user, token, login, logout, register } = useAuth()
  const auth = { token: token || undefined, email: user?.email || undefined }

  return (
    <Routes>
      <Route path="/" element={<Layout user={user} onLogout={logout} />}>
        <Route index element={<Landing />} />
        <Route path="quick" element={deferredRoute(<QuickPdf />)} />
        <Route path="studio" element={deferredRoute(<Studio />)} />
        <Route path="projects" element={deferredRoute(<Projects user={user} auth={auth} />)} />
        <Route path="login" element={deferredRoute(<Login onLogin={login} />)} />
        <Route path="register" element={deferredRoute(<Register onRegister={register} />)} />
        <Route path="share/:token" element={deferredRoute(<SharedProject />)} />
        <Route path="privacy" element={deferredRoute(<Privacy />)} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Route>
    </Routes>
  )
}

export default function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <AppRoutes />
        <Toaster position="top-right" toastOptions={{ duration: 4000 }} />
      </AuthProvider>
    </BrowserRouter>
  )
}
