import { useLocation, useSearchParams } from 'react-router-dom';
import ChatTab from '../../components/ChatTab';

export default function ChatRoute() {
  const location = useLocation();
  const [searchParams, setSearchParams] = useSearchParams();
  const activeSessionId = searchParams.get('session');

  // ChatTab remounts whenever the user opens a different chat (every
  // navigation gets its own location.key), so no messages, in-flight stream
  // or session id can carry over from the previous chat. A new chat learns its
  // id from the stream and adopts it with `replace` under the same chatKey, so
  // the answer already on screen stays put.
  const chatKey = location.state?.chatKey ?? location.key;

  const adoptSessionId = (sessionId) => {
    setSearchParams({ session: sessionId }, { replace: true, state: { chatKey } });
  };

  const startNewChat = () => setSearchParams({});

  return (
    <ChatTab
      key={chatKey}
      activeSessionId={activeSessionId}
      onSessionCreated={adoptSessionId}
      onNewChat={startNewChat}
    />
  );
}
