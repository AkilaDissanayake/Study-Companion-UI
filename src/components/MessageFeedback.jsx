import React, { useEffect, useId, useRef, useState } from 'react';
import { ThumbsUp, ThumbsDown } from 'lucide-react';
import { submitMessageFeedback, clearMessageFeedback } from '../services/api';
import { useNotify } from '../context/NotificationContext';
import Button from './ui/Button';

// Codes must match MessageFeedbackRequest.reasons in the backend (main.py).
const FEEDBACK_REASONS = [
  { code: 'inaccurate', label: 'Not accurate' },
  { code: 'off_topic', label: "Didn't answer my question" },
  { code: 'unclear', label: 'Hard to follow' },
  { code: 'other', label: 'Something else' },
];

const COMMENT_LIMIT = 1000;

/**
 * Thumbs up/down row under an assistant message. Thumbs down saves the
 * rating straight away (so the signal isn't lost if the panel is skipped),
 * then opens an inline panel asking what went wrong.
 *
 * Controlled: `feedback` lives on the message in ChatTab's state and every
 * change goes through `onChange`, so it survives re-renders and is restored
 * from history on chat reopen.
 */
export default function MessageFeedback({ sessionId, messageId, feedback, onChange }) {
  const notify = useNotify();
  const rating = feedback?.rating ?? null;

  const [isPanelOpen, setIsPanelOpen] = useState(false);
  const [reasons, setReasons] = useState([]);
  const [comment, setComment] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [showThanks, setShowThanks] = useState(false);

  const downButtonRef = useRef(null);
  const firstChipRef = useRef(null);
  const commentId = useId();
  const headingId = useId();

  useEffect(() => {
    if (isPanelOpen) firstChipRef.current?.focus();
  }, [isPanelOpen]);

  // Optimistically applies `next`, persists it, and rolls back on failure.
  const save = async (next) => {
    const previous = feedback ?? null;
    onChange(next);
    try {
      if (next) {
        await submitMessageFeedback(sessionId, messageId, next);
      } else {
        await clearMessageFeedback(sessionId, messageId);
      }
      return true;
    } catch (err) {
      onChange(previous);
      notify.error(err.message || 'Could not save your feedback. Please try again.');
      return false;
    }
  };

  const closePanel = () => {
    setIsPanelOpen(false);
    downButtonRef.current?.focus();
  };

  const handleUp = async () => {
    setIsPanelOpen(false);
    if (rating === 'up') {
      setShowThanks(false);
      await save(null);
      return;
    }
    setShowThanks(await save({ rating: 'up', reasons: [], comment: null }));
  };

  const handleDown = async () => {
    setShowThanks(false);
    if (rating === 'down') {
      setIsPanelOpen(false);
      await save(null);
      return;
    }
    setReasons([]);
    setComment('');
    setIsPanelOpen(true);
    const ok = await save({ rating: 'down', reasons: [], comment: null });
    if (!ok) setIsPanelOpen(false);
  };

  const toggleReason = (code) => {
    setReasons((prev) => (prev.includes(code) ? prev.filter((c) => c !== code) : [...prev, code]));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setIsSubmitting(true);
    const ok = await save({ rating: 'down', reasons, comment: comment.trim() || null });
    setIsSubmitting(false);
    if (ok) {
      setIsPanelOpen(false);
      setShowThanks(true);
      downButtonRef.current?.focus();
    }
  };

  const canSubmit = reasons.length > 0 || comment.trim().length > 0;

  return (
    <div style={{ width: '100%', maxWidth: '85%', marginTop: 'var(--space-1)' }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-1)' }}>
        <button
          type="button"
          className="feedback-thumb"
          data-active={rating === 'up' ? 'up' : undefined}
          aria-label="Helpful"
          aria-pressed={rating === 'up'}
          title="Helpful"
          onClick={handleUp}
        >
          <ThumbsUp size={16} aria-hidden="true" fill={rating === 'up' ? 'currentColor' : 'none'} />
        </button>
        <button
          ref={downButtonRef}
          type="button"
          className="feedback-thumb"
          data-active={rating === 'down' ? 'down' : undefined}
          aria-label="Not helpful"
          aria-pressed={rating === 'down'}
          aria-expanded={isPanelOpen}
          title="Not helpful"
          onClick={handleDown}
        >
          <ThumbsDown size={16} aria-hidden="true" fill={rating === 'down' ? 'currentColor' : 'none'} />
        </button>
        <span
          role="status"
          style={{
            marginLeft: 'var(--space-2)',
            fontSize: 'var(--font-size-caption)',
            color: 'var(--color-text-tertiary)',
          }}
        >
          {showThanks ? 'Thanks for your feedback!' : ''}
        </span>
      </div>

      {isPanelOpen && (
        <form
          className="feedback-panel"
          aria-labelledby={headingId}
          onSubmit={handleSubmit}
          onKeyDown={(e) => {
            if (e.key === 'Escape') {
              e.stopPropagation();
              closePanel();
            }
          }}
          style={{
            marginTop: 'var(--space-2)',
            padding: 'var(--space-4)',
            borderRadius: 'var(--radius-lg)',
            border: '1px solid var(--color-border)',
            backgroundColor: 'var(--color-surface)',
            display: 'flex',
            flexDirection: 'column',
            gap: 'var(--space-3)',
          }}
        >
          <p id={headingId} style={{ margin: 0, fontWeight: 600, fontSize: 'var(--font-size-body)', color: 'var(--color-text-primary)' }}>
            What went wrong?
          </p>

          <div role="group" aria-label="Reasons" style={{ display: 'flex', flexWrap: 'wrap', gap: 'var(--space-2)' }}>
            {FEEDBACK_REASONS.map(({ code, label }, index) => (
              <button
                key={code}
                ref={index === 0 ? firstChipRef : undefined}
                type="button"
                className="feedback-chip"
                aria-pressed={reasons.includes(code)}
                onClick={() => toggleReason(code)}
              >
                {label}
              </button>
            ))}
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-1)' }}>
            <label htmlFor={commentId} style={{ fontSize: 'var(--font-size-body-sm)', color: 'var(--color-text-tertiary)' }}>
              Anything else? (optional)
            </label>
            <textarea
              id={commentId}
              value={comment}
              maxLength={COMMENT_LIMIT}
              rows={2}
              placeholder="Tell us what a better answer would look like"
              onChange={(e) => setComment(e.target.value)}
              style={{
                width: '100%',
                boxSizing: 'border-box',
                resize: 'vertical',
                padding: 'var(--space-2) var(--space-3)',
                borderRadius: 'var(--radius-md)',
                border: '1px solid var(--color-border-strong)',
                backgroundColor: 'var(--color-bg)',
                color: 'var(--color-text-primary)',
                fontFamily: 'var(--font-body)',
                fontSize: 'var(--font-size-body-sm)',
              }}
            />
            {comment.length > COMMENT_LIMIT * 0.8 && (
              <span style={{ alignSelf: 'flex-end', fontSize: 'var(--font-size-caption)', color: 'var(--color-text-tertiary)' }}>
                {comment.length}/{COMMENT_LIMIT}
              </span>
            )}
          </div>

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 'var(--space-2)' }}>
            <Button type="button" variant="ghost" size="sm" onClick={closePanel}>
              Skip
            </Button>
            <Button type="submit" size="sm" disabled={!canSubmit} isLoading={isSubmitting}>
              Submit
            </Button>
          </div>
        </form>
      )}
    </div>
  );
}
