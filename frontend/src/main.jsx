import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App.jsx';
import './index.css';

// Global error handlers to prevent app crashes
window.addEventListener('error', (event) => {
  console.error('Global error caught:', event.error);
  // Prevent default error handling (console.error)
  // The error is already logged, but we prevent the app from crashing
  event.preventDefault();
});

window.addEventListener('unhandledrejection', (event) => {
  console.error('Unhandled promise rejection:', event.reason);
  // Prevent default error handling
  // The error is already logged, but we prevent the app from crashing
  event.preventDefault();
});

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
);

