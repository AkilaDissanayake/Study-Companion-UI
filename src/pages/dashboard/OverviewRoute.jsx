import { useNavigate } from 'react-router-dom';
import OverviewTab from '../../components/OverviewTab';

export default function OverviewRoute() {
  const navigate = useNavigate();

  return (
    <OverviewTab
      onResumeChat={(sessionId) => navigate(`/dashboard/chat?session=${sessionId}`)}
    />
  );
}
