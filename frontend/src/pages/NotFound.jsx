import { Link } from 'react-router-dom'
import { EmptyArt } from '../art'
export default function NotFound() {
  return <div className="flex min-h-screen flex-col items-center justify-center gap-3 p-6 text-center">
    <EmptyArt className="w-40" /><h1 className="text-3xl font-bold">Page not found</h1>
    <p className="text-sm text-brand-muted">The page you are looking for doesn't exist or was moved.</p>
    <Link to="/" className="btn btn-primary">Back to Learnova</Link></div>
}