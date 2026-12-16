import React from 'react'
import ReactDOM from 'react-dom/client'
import App from './App.jsx'
import './index.css'

// Uncaught JS errors never reach a toast - send them to the same server log.
const reportCrash = (message, detail) => {
    fetch('/api/client_error', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ message, path: window.location.pathname, detail: String(detail || '').slice(0, 500) }),
    }).catch(() => {});
};
window.addEventListener('error', (e) => reportCrash(`js_error: ${e.message}`, `${e.filename}:${e.lineno}`));
window.addEventListener('unhandledrejection', (e) => reportCrash('unhandled_rejection', e.reason?.message || e.reason));

ReactDOM.createRoot(document.getElementById('root')).render(
    <React.StrictMode>
        <App />
    </React.StrictMode>,
)
