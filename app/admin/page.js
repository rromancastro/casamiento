import AdminPanel from './AdminPanel';
import './admin.scss';

export const metadata = {
  title: 'Regalos · Administración · Román & Micaela',
  robots: { index: false, follow: false },
};

export default function AdminPage() {
  return <main className="adminPage"><AdminPanel /></main>;
}
