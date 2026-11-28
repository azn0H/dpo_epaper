import React from 'react';
import ReactDOM from 'react-dom/client';
import { createTheme, MantineProvider } from '@mantine/core';
import '@mantine/core/styles.css';
import './epaper.css';
import App from './App';

const theme = createTheme({
  fontFamily: "'Roboto Condensed', 'Arial Narrow', Arial, sans-serif",
  primaryColor: 'dark',
  defaultRadius: 2,
});

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <MantineProvider theme={theme} defaultColorScheme="light">
      <App />
    </MantineProvider>
  </React.StrictMode>
);
