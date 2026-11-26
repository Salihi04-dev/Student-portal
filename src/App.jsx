import { Toaster } from 'react-hot-toast';
import AppRouter from './routes/AppRouter.jsx';

export default function App() {
  return (
    <>
      <AppRouter />
      <Toaster position="top-right" toastOptions={{ duration: 3500 }} />
    </>
  );
}
