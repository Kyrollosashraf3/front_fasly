import { HashRouter } from 'react-router-dom'
import { Toasts } from './components/ui/Toasts'
import { AppRoutes } from './router/AppRoutes'
import { ChurchProvider } from './context/ChurchContext'

/**
 * App — HashRouter so the build is servable from any static path.
 * Wrapped in ChurchProvider so the global church filter is available
 * everywhere (header dropdown + api interceptor for GET requests).
 */
export default function App() {
  return (
    <ChurchProvider>
      <HashRouter>
        <AppRoutes />
        <Toasts />
      </HashRouter>
    </ChurchProvider>
  )
}
