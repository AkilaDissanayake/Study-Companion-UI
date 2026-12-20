import { useState, useRef, useEffect, useCallback } from 'react';
import { SquarePen, Send, MessageSquareX } from 'lucide-react';
import ChatMessage from './ChatMessage';
import { sendChatMessage, getChatHistory } from '../services/api';
import { useAuth } from '../context/AuthContext';
import EmptyState from './ui/EmptyState';
import UsageMeter from './UsageMeter';

/**
 * One chat conversation. ChatRoute remounts this component for every chat the
 * user opens, so `sessionId` only changes here when a brand-new chat receives
 * its id from the stream — which is then reported via `onSessionCreated` so it
 * lands in the URL (and the sidebar's chat list).
 */
export default function ChatTab({ activeSessionId, onSessionCreated, onNewChat }) {
  const { userName, isLoading: isAuthLoading } = useAuth();
  const [messages, setMessages] = useState([]);
  const [input, setInput] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [isSending, setIsSending] = useState(false);
  const [usageRefresh, setUsageRefresh] = useState(0);   // refetch the usage meter after each answer
  const [sessionId, setSessionId] = useState(activeSessionId || null);
  const [initialSessionId] = useState(activeSessionId || null);
  const [chatNotFound, setChatNotFound] = useState(false);

  // 🚀 Smart scroll control: allows manual scrolling up without getting yanked down
  const [autoScrollEnabled, setAutoScrollEnabled] = useState(true);

  const messagesEndRef = useRef(null);
  const scrollContainerRef = useRef(null);
  const textareaRef = useRef(null);

  // An answer can still be streaming in after the user has opened another chat
  // (which unmounts this one); it must not navigate them back to this chat.
  const isMountedRef = useRef(false);
  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
    };
  }, []);

  // Load the history of the chat this view was opened for (once per mount).
  useEffect(() => {
    if (!initialSessionId) return;
    let cancelled = false;

    const loadSelectedChat = async () => {
        setIsLoading(true);
        try {
            const response = await getChatHistory(initialSessionId);
            if (cancelled) return;
            if (response.data && response.data.chat_state) {
                // Tag each message with its session so feedback targets the right chat.
                setMessages(response.data.chat_state.map(m => ({ ...m, sessionId: initialSessionId })));
                setAutoScrollEnabled(true);
            }
        } catch (error) {
            if (cancelled) return;
            if (error.status === 404) {
                setChatNotFound(true);
            } else {
                console.error("Failed to load chat history:", error);
            }
        } finally {
            if (!cancelled) setIsLoading(false);
        }
    };

    loadSelectedChat();
    return () => {
      cancelled = true;
    };
  }, [initialSessionId]);

  // ==========================================
  // 🚀 BULLETPROOF SMART SCROLL ENGINE
  // ==========================================
  const scrollToBottom = useCallback((behavior = "smooth") => {
    if (!autoScrollEnabled) return;

    requestAnimationFrame(() => {
      setTimeout(() => {
        messagesEndRef.current?.scrollIntoView({ behavior, block: "end" });
      }, 50);
    });
  }, [autoScrollEnabled]);

  // Trigger auto-scroll only if enabled
  useEffect(() => {
    scrollToBottom();
  }, [messages, isLoading, scrollToBottom]);

  // Detect manual user scrolling
  const handleScroll = (e) => {
    const { scrollTop, scrollHeight, clientHeight } = e.target;
    // If user scrolls up more than 80px from the bottom, lock auto-scroll off
    const isAtBottom = scrollHeight - scrollTop - clientHeight < 80;
    setAutoScrollEnabled(isAtBottom);
  };

  const getGreeting = () => {
    const hour = new Date().getHours();
    if (hour < 12) return "Good morning";
    if (hour < 18) return "Good afternoon";
    return "Good evening";
  };

  // ChatRoute navigates to a fresh /dashboard/chat, which remounts this view empty.
  const handleNewChat = () => {
    onNewChat();
  };

  const handleFeedbackChange = (messageId, feedback) => {
    setMessages(prev => prev.map(m => (m.id === messageId ? { ...m, feedback } : m)));
  };

  const handleSend = async () => {
    // One answer at a time: a second send before a new chat has its id would
    // otherwise start a second chat.
    if (!input.trim() || isSending) return;
    setIsSending(true);

    const msgId = `msg-${Date.now()}`;
    // `fresh` distinguishes a just-sent/just-received message (gets the
    // .message-enter reveal) from history loaded on chat open (renders
    // instantly — see the render below) — never re-plays the whole
    // conversation's entrance every time an old chat is reopened.
    const userMsg = { id: msgId, role: "user", text: input, fresh: true };

    setMessages(prev => [...prev, userMsg]);
    setInput("");
    setIsLoading(true);

    // Force auto-scroll when user sends a message
    setAutoScrollEnabled(true);
    scrollToBottom("smooth");

    if (textareaRef.current) {
      textareaRef.current.style.height = '54px';
    }

    const botMsgId = `bot-${Date.now()}`;
    let streamedText = "";
    let flushedText = "";
    let botMessageStarted = false;
    let flushTimer = null;

    // Batches incoming tokens and pushes them into state on a short cadence
    // instead of on every single token, so the Markdown renderer sees whole
    // words/clauses rather than a string growing one token at a time (which
    // makes unclosed links/code fences/math flicker before they close).
    const flush = () => {
      if (streamedText === flushedText) return;
      flushedText = streamedText;
      setMessages(prev => prev.map(m => (m.id === botMsgId ? { ...m, text: flushedText } : m)));
    };

    try {
      await sendChatMessage(userMsg.text, sessionId, {
        onToken: (content) => {
          streamedText += content;

          if (!botMessageStarted) {
            botMessageStarted = true;
            setIsLoading(false);
            setMessages(prev => [...prev, { id: botMsgId, role: "bot", text: "", fresh: true, streaming: true }]);
            flushTimer = setInterval(flush, 70);
          }
        },
        onDone: ({ session_id: newSessionId, message_id: messageId }) => {
          if (!sessionId && newSessionId) {
            setSessionId(newSessionId);
            // Put the new chat in the URL: it survives a refresh, and the
            // sidebar refetches its chat list so the chat shows up there.
            if (isMountedRef.current) onSessionCreated(newSessionId);
          }

          // Swap the temporary client id for the server's id so the answer can be rated.
          flush();
          setMessages(prev => prev.map(m => (
            m.id === botMsgId
              // `renderKey` keeps the React key stable so the bubble isn't remounted
              // (and its entrance animation replayed) when the id changes.
              ? { ...m, id: messageId || m.id, renderKey: botMsgId, sessionId: newSessionId || sessionId, streaming: false }
              : m
          )));
        },
      });

      // Catch any tokens that arrived after the last timer tick.
      flush();
    } catch (error) {
      console.error("Chat Error:", error);
      flush();
      // 429 = today's AI budget is used up: say so plainly instead of "Connection failed".
      const text = error.status === 429
        ? `**Daily AI limit reached.** ${error.message || "You've used today's AI budget. It resets at midnight UTC."}`
        : `**System Error:** Connection failed.\n\n*Details: ${error.message}*`;
      setMessages(prev => [
        ...prev,
        {
          id: `error-${Date.now()}`,
          role: "bot",
          text,
          isError: true,
          fresh: true
        }
      ]);
    } finally {
      if (flushTimer) clearInterval(flushTimer);
      // Covers streams that ended without a `done` event (e.g. on error).
      setMessages(prev => prev.map(m => (m.id === botMsgId ? { ...m, streaming: false } : m)));
      setIsLoading(false);
      setIsSending(false);
      setUsageRefresh(n => n + 1);
      setAutoScrollEnabled(true);
      scrollToBottom("smooth");
    }
  };

  const scrollToMessage = (id) => {
    const element = document.getElementById(id);
    if (element) {
      element.scrollIntoView({ behavior: 'smooth', block: 'start' });
      setAutoScrollEnabled(false); // Stop auto-scrolling when navigating history
    }
  };

  const handleInputChange = (e) => {
    setInput(e.target.value);
    if (textareaRef.current) {
      textareaRef.current.style.height = 'auto';
      textareaRef.current.style.height = `${Math.min(textareaRef.current.scrollHeight, 114)}px`;
    }
  };

  const handleKeyDown = (e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  };

  const userQuestions = messages.filter(m => m.role === 'user');

  return (
    <div style={{
      flex: 1,
      display: 'flex',
      flexDirection: 'column',
      backgroundColor: 'var(--color-bg)',
      width: '100%',
      height: '100%',
      overflow: 'hidden'
    }}>

      <div style={{
        position: 'relative',
        display: 'flex',
        flexDirection: 'column',
        flex: 1,
        width: '100%',
        maxWidth: '900px',
        margin: '0 auto',
        overflow: 'hidden',
        minHeight: 0
      }}>

        {/* Scrollable Chat Area */}
        <div
          ref={scrollContainerRef}
          onScroll={handleScroll}
          className="chat-scroll-area"
          style={{
            flex: 1,
            overflowY: 'auto',
            overflowX: 'hidden',
            padding: 'var(--space-5) var(--space-8) var(--space-5) var(--space-5)',
            display: 'flex',
            flexDirection: 'column',
            scrollBehavior: 'smooth'
          }}
        >

          {messages.length > 0 && (
            <button
              onClick={handleNewChat}
              style={{
                alignSelf: 'flex-end',
                display: 'inline-flex',
                alignItems: 'center',
                gap: 'var(--space-2)',
                padding: '8px 16px',
                backgroundColor: 'var(--color-surface)',
                color: 'var(--color-text-primary)',
                border: '1px solid var(--color-border)',
                borderRadius: 'var(--radius-md)',
                cursor: 'pointer',
                fontSize: 'var(--font-size-body-sm)',
                fontWeight: 500,
                margin: 0,
                marginBottom: 'var(--space-6)',
                width: 'auto',
                transition: `all var(--duration-base) var(--ease-standard)`,
                boxShadow: 'var(--shadow-xs)'
              }}
              onMouseEnter={(e) => {
                e.currentTarget.style.backgroundColor = 'var(--color-primary-500)';
                e.currentTarget.style.color = 'var(--color-on-primary)';
                e.currentTarget.style.borderColor = 'var(--color-primary-500)';
              }}
              onMouseLeave={(e) => {
                e.currentTarget.style.backgroundColor = 'var(--color-surface)';
                e.currentTarget.style.color = 'var(--color-text-primary)';
                e.currentTarget.style.borderColor = 'var(--color-border)';
              }}
            >
              <SquarePen size={15} />
              New Chat
            </button>
          )}

          {chatNotFound ? (
            <div style={{ margin: 'auto' }}>
              <EmptyState
                icon={<MessageSquareX size={22} />}
                title="This chat no longer exists"
                description="It may have been deleted. Start a new chat from the sidebar."
              />
            </div>
          ) : messages.length === 0 ? (
            <div style={{ textAlign: 'center', margin: 'auto' }}>
              <h2 style={{
                color: 'var(--color-text-primary)',
                fontFamily: 'var(--font-display)',
                fontWeight: 700,
                fontSize: 'var(--font-size-display)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: 'var(--space-2)',
              }}>
                {getGreeting()}
                {isAuthLoading ? (
                  <span
                    className="skeleton-pulse"
                    style={{ width: '140px', height: '0.8em' }}
                    aria-label="Loading your name"
                  />
                ) : (
                  <span>, {userName.split(' ')[0]}</span>
                )}
              </h2>
            </div>
          ) : (
            messages.map((msg) => (
              <div key={msg.renderKey || msg.id} id={msg.id} className={msg.fresh ? 'message-enter' : ''} style={{ width: '100%' }}>
                <ChatMessage
                  role={msg.role}
                  text={msg.text}
                  isError={msg.isError}
                  messageId={msg.id}
                  sessionId={msg.sessionId}
                  feedback={msg.feedback}
                  isStreaming={msg.streaming}
                  onFeedbackChange={handleFeedbackChange}
                />
              </div>
            ))
          )}

          {isLoading && (
            <div style={{ display: 'flex', width: '100%', marginBottom: 'var(--space-4)' }}>
              <div
                role="status"
                aria-label="AI Tutor is thinking"
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '5px',
                  padding: '16px 20px',
                  borderRadius: 'var(--radius-lg)',
                  borderBottomLeftRadius: 0,
                  backgroundColor: 'var(--color-surface)',
                  border: '1px solid var(--color-border)',
                  boxShadow: 'var(--shadow-xs)',
                }}
              >
                <span className="skeleton-pulse" style={{ width: 7, height: 7, borderRadius: 'var(--radius-full)', animationDelay: '0ms' }} />
                <span className="skeleton-pulse" style={{ width: 7, height: 7, borderRadius: 'var(--radius-full)', animationDelay: '150ms' }} />
                <span className="skeleton-pulse" style={{ width: 7, height: 7, borderRadius: 'var(--radius-full)', animationDelay: '300ms' }} />
              </div>
            </div>
          )}

          <div ref={messagesEndRef} style={{ float: 'left', clear: 'both' }} />
        </div>

        {/* Quick jump menu for user questions */}
        {userQuestions.length > 0 && (
          <div style={{
            position: 'absolute',
            right: '12px',
            top: '50%',
            transform: 'translateY(-50%)',
            display: 'flex',
            flexDirection: 'column',
            gap: '6px',
            zIndex: 10
          }}>
            {userQuestions.map((msg, idx) => {
              const isLast = idx === userQuestions.length - 1;
              return (
                <button
                  key={msg.id}
                  type="button"
                  onClick={() => scrollToMessage(msg.id)}
                  title={msg.text}
                  aria-label={`Jump to question: ${msg.text}`}
                  style={{
                    all: 'unset',
                    boxSizing: 'border-box',
                    width: '16px',
                    height: '3px',
                    borderRadius: 'var(--radius-full)',
                    backgroundColor: isLast ? 'var(--color-primary-500)' : 'var(--color-text-tertiary)',
                    cursor: 'pointer',
                    opacity: isLast ? 1 : 0.4,
                    transition: `all var(--duration-base) var(--ease-standard)`,
                  }}
                  onMouseEnter={(e) => {
                    e.currentTarget.style.opacity = '1';
                    e.currentTarget.style.backgroundColor = 'var(--color-primary-500)';
                    e.currentTarget.style.transform = 'scaleY(1.5)';
                  }}
                  onMouseLeave={(e) => {
                    e.currentTarget.style.opacity = isLast ? '1' : '0.4';
                    e.currentTarget.style.backgroundColor = isLast ? 'var(--color-primary-500)' : 'var(--color-text-tertiary)';
                    e.currentTarget.style.transform = 'scaleY(1)';
                  }}
                />
              );
            })}
          </div>
        )}

        {/* Input Bar Area */}
        <div style={{ flexShrink: 0, padding: 'var(--space-5)', borderTop: '1px solid var(--color-border)', backgroundColor: 'var(--color-bg)' }}>
          <div style={{ position: 'relative', display: 'flex', alignItems: 'flex-end', width: '100%' }}>

            <textarea
              ref={textareaRef}
              className="hide-scrollbar"
              value={input}
              onChange={handleInputChange}
              onKeyDown={handleKeyDown}
              placeholder="Ask anything you need..."
              aria-label="Chat message"
              rows={1}
              style={{
                width: '100%',
                margin: 0,
                minHeight: '54px',
                height: '54px',
                padding: '16px 55px 16px 20px',
                borderRadius: 'var(--radius-xl)',
                border: '1px solid var(--color-border)',
                backgroundColor: 'var(--color-surface)',
                color: 'var(--color-text-primary)',
                fontSize: '16px',
                fontFamily: 'var(--font-body)',
                lineHeight: '1.4',
                boxSizing: 'border-box',
                boxShadow: 'var(--shadow-xs)',
                resize: 'none',
                overflowY: 'auto'
              }}
            />

            <button
              onClick={handleSend}
              disabled={isLoading || isSending || !input.trim()}
              aria-label="Send message"
              style={{
                position: 'absolute',
                right: '8px',
                bottom: '8px',
                width: '38px',
                height: '38px',
                margin: 0,
                padding: 0,
                borderRadius: 'var(--radius-full)',
                backgroundColor: (isLoading || isSending || !input.trim()) ? 'transparent' : 'var(--color-primary-500)',
                color: (isLoading || isSending || !input.trim()) ? 'var(--color-text-tertiary)' : 'var(--color-on-primary)',
                border: 'none',
                cursor: (isLoading || isSending || !input.trim()) ? 'not-allowed' : 'pointer',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                transition: `all var(--duration-base) var(--ease-standard)`
              }}
            >
              <Send size={17} />
            </button>

          </div>
          <UsageMeter refreshKey={usageRefresh} />
        </div>

      </div>
    </div>
  );
}
