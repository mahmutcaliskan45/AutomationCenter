import { HashRouter } from 'react-router-dom'

import { AppLayout } from '@renderer/components/layout/AppLayout'
import { AppRoutes } from '@renderer/router'

function App(): React.JSX.Element {
  return (
    <HashRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
      <AppLayout>
        <AppRoutes />
      </AppLayout>
    </HashRouter>
  )
}

export default App
