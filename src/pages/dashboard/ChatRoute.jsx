import { useSearchParams } from 'react-router-dom';
import ChatTab from '../../components/ChatTab';

export default function ChatRoute() {
  const [searchParams, setSearchParams] = useSearchParams();
  const activeSessionId = searchParams.get('session');

  const setActiveSessionId = (sessionId) => {
    if (sessionId) {
      setSearchParams({ session: sessionId });
    } else {
      setSearchParams({});
    }
  };

  return <ChatTab activeSessionId={activeSessionId} setActiveSessionId={setActiveSessionId} />;
}
