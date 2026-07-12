import React from 'react'
import ReactDOM from 'react-dom/client'
import App from './App.jsx'
import { ErrorBoundary } from './components/ErrorBoundary.jsx'
import './index.css'

ReactDOM.createRoot(document.getElementById('root')).render(
    <React.StrictMode>
        <ErrorBoundary
            title="Failed to start"
            message="The app failed to load. Try refreshing the page. If this keeps happening, clear site data for this origin."
        >
            <App />
        </ErrorBoundary>
    </React.StrictMode>,
)
