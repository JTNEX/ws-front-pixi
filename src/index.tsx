import React from 'react';
import ReactDOM from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import { readConfig } from './adapters/config';
import './index.css';
import reportWebVitals from './reportWebVitals';
import { App } from './ui/App';
import { createServices, ServicesProvider } from './ui/services';

const services = createServices(readConfig());

ReactDOM.createRoot(document.getElementById('root') as HTMLElement).render(
  <React.StrictMode>
    <ServicesProvider services={services}>
      <BrowserRouter>
        <App />
      </BrowserRouter>
    </ServicesProvider>
  </React.StrictMode>,
);

reportWebVitals();
