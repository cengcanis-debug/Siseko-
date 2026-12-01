import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './index.css';

const application = import('./components/PublicDemo').then(({ PublicDemo }) => PublicDemo);

application.then((Application) => {
  createRoot(document.getElementById('root')!).render(
    <StrictMode>
      <Application />
    </StrictMode>,
  );
});
