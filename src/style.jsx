import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import '@fontsource/asta-sans/400.css'
import '@fontsource/asta-sans/500.css'
import '@fontsource/asta-sans/600.css'
import '@fontsource/asta-sans/700.css'
import './index.css'
import './App.css'
import StyleGuide from './StyleGuide.jsx'

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <StyleGuide />
  </StrictMode>,
)
