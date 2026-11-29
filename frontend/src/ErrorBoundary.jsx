import { Component } from 'react'
export default class ErrorBoundary extends Component {
  state = { failed: false }
  static getDerivedStateFromError() { return { failed: true } }
  render() {
    if (!this.state.failed) return this.props.children
    return <div className="flex min-h-screen flex-col items-center justify-center gap-3 p-6 text-center">
      <h1 className="text-2xl font-bold">Something went wrong</h1><p className="text-sm text-slate-500">Please reload the page. If it keeps happening, try logging out and in again.</p>
      <button className="btn btn-primary" onClick={() => location.assign('/')}>Reload Learnova</button></div>
  }
}