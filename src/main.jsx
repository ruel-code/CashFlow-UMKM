import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App.jsx';
import { PwaPrompts } from './components/pwa/PwaPrompts';
import './index.css';

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <App />
    <PwaPrompts />
  </React.StrictMode>
);
