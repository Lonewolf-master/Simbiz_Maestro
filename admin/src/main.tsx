import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import '@fontsource-variable/google-sans'
import './styles.css'
import App from './App.tsx'
import { installRipple } from './lib/ripple.ts'

installRipple()

const rootElement = document.getElementById('root')
if (rootElement === null) throw new Error('The admin portal root element is missing.')

createRoot(rootElement).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
