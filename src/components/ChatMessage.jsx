import React from 'react';
import ReactMarkdown from 'react-markdown';
import remarkMath from 'remark-math';
import rehypeKatex from 'rehype-katex';
import { Prism as SyntaxHighlighter } from 'react-syntax-highlighter';
import { vscDarkPlus } from 'react-syntax-highlighter/dist/esm/styles/prism';
import { FileText, ExternalLink, Globe } from 'lucide-react';
import 'katex/dist/katex.min.css';
import { downloadFileBlob } from '../services/api';
import { useNotify } from '../context/NotificationContext';
import MessageFeedback from './MessageFeedback';

// ==========================================
// 1. BULLETPROOF MARKDOWN ERROR BOUNDARY
// ==========================================
class SafeMarkdown extends React.Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false };
  }

  static getDerivedStateFromError(error) {
    console.warn("Markdown parsing error gracefully caught:", error);
    return { hasError: true };
  }

  componentDidUpdate(prevProps) {
    if (this.state.hasError && prevProps.rawText !== this.props.rawText) {
      this.setState({ hasError: false });
    }
  }

  render() {
    if (this.state.hasError) {
      return <div style={{ whiteSpace: 'pre-wrap', wordBreak: 'break-word', lineHeight: '1.65' }}>{this.props.rawText}</div>;
    }

    return (
      <ReactMarkdown
        remarkPlugins={[remarkMath]}
        rehypePlugins={[[rehypeKatex, { strict: false, throwOnError: false }]]}
        urlTransform={(value) => value}
        {...this.props.mdProps}
      >
        {this.props.rawText}
      </ReactMarkdown>
    );
  }
}

// ==========================================
// CITATION CHIP HELPERS
// ==========================================
// Flattens a react-markdown link's `children` (string | node | array of
// either) back into plain text so a citation label can be cleaned up.
function getPlainText(node) {
  if (typeof node === 'string' || typeof node === 'number') return String(node);
  if (Array.isArray(node)) return node.map(getPlainText).join('');
  if (node?.props?.children != null) return getPlainText(node.props.children);
  return '';
}

// The composer prompt cites local files as "[filename.pdf (Chunk X)](file://filename.pdf)" —
// "(Chunk X)" is an internal retrieval detail, not something a student needs to see.
function stripChunkSuffix(label) {
  return label.replace(/\s*\(chunk\s+\d+\)\s*$/i, '').trim();
}

// file://<filename> — names with spaces may arrive URL-encoded (file://My%20Notes.pdf).
function citedFilename(href) {
  const raw = href.slice('file://'.length);
  try {
    return decodeURIComponent(raw);
  } catch {
    return raw;
  }
}

const citationChipStyle = {
  display: 'inline-flex',
  alignItems: 'center',
  gap: '4px',
  padding: '1px 9px 1px 7px',
  margin: '0 2px',
  borderRadius: 'var(--radius-full)',
  fontSize: '0.82em',
  fontWeight: 500,
  lineHeight: '1.7',
  verticalAlign: 'baseline',
  textDecoration: 'none',
  whiteSpace: 'nowrap',
  maxWidth: '240px',
  overflow: 'hidden',
  textOverflow: 'ellipsis',
  cursor: 'pointer',
  border: '1px solid var(--color-primary-200)',
  background: 'var(--color-info-bg)',
  color: 'var(--color-primary-600)',
  transition: `all var(--duration-base) var(--ease-standard)`,
};

// ---------------------------------------------------------
// MAIN COMPONENT
// ---------------------------------------------------------
export default function ChatMessage({
  role,
  text,
  isError,
  messageId,
  sessionId,
  feedback,
  isStreaming = false,
  onFeedbackChange,
}) {
  const notify = useNotify();

  if (!text && text !== "") return null;

  const isBot = role === 'bot' || role === 'ai';
  // Only answers the server has saved (and given an id) can be rated —
  // not while streaming, not error bubbles, not the temporary `bot-*` id.
  const canRate = isBot && !isError && !isStreaming && Boolean(sessionId && messageId && onFeedbackChange)
    && !/^(bot|error)-/.test(messageId);
  let rawContent = typeof text === 'string' ? text : String(text || "");

  // Scrub common LLM syntax hallucinations for Math
  rawContent = rawContent
    .replace(/\\-/g, '-')
    .replace(/\\\[/g, '$$$$')
    .replace(/\\\]/g, '$$$$')
    .replace(/\\\(/g, '$')
    .replace(/\\\)/g, '$');

  const handleFileClick = async (e, filename) => {
    e.preventDefault();
    try {
      // A citation only names the file, not its subject folder — leaving the
      // subject out makes the backend search the user's own folders for it.
      const blob = await downloadFileBlob(filename);
      const fileUrl = window.URL.createObjectURL(blob);
      window.open(fileUrl, '_blank');
      setTimeout(() => window.URL.revokeObjectURL(fileUrl), 10000);
    } catch (error) {
      notify.error(error.message || `Could not load ${filename}. It may have been deleted.`);
    }
  };

  return (
    <div style={{
      display: 'flex', flexDirection: 'column', width: '100%', marginBottom: 'var(--space-4)',
      alignItems: isBot ? 'flex-start' : 'flex-end',
    }}>
      <div style={{
        maxWidth: '85%', padding: '16px 20px', borderRadius: 'var(--radius-lg)',
        backgroundColor: isBot ? (isError ? 'var(--color-danger-bg)' : 'var(--color-surface)') : 'var(--color-primary-500)',
        color: isBot ? (isError ? 'var(--color-danger)' : 'var(--color-text-primary)') : 'var(--color-on-primary)',
        border: isBot ? (isError ? '1px solid var(--color-danger)' : '1px solid var(--color-border)') : 'none',
        borderBottomLeftRadius: isBot ? '0' : 'var(--radius-lg)',
        borderBottomRightRadius: isBot ? 'var(--radius-lg)' : '0',
        boxShadow: 'var(--shadow-xs)',
        lineHeight: '1.6',
        overflowX: 'auto',
      }}>
        {isBot ? (
          <div className="bot-message-container" style={{ width: '100%' }}>
            <SafeMarkdown
              rawText={rawContent}
              mdProps={{
                components: {
                  p({ node, children }) { return <p style={{ margin: '0 0 10px 0', lineHeight: '1.65', wordBreak: 'break-word' }}>{children}</p>; },
                  ul({ node, children }) { return <ul style={{ margin: '0 0 10px 0', paddingLeft: '20px', display: 'flex', flexDirection: 'column', gap: '6px' }}>{children}</ul>; },
                  ol({ node, children }) { return <ol style={{ margin: '0 0 10px 0', paddingLeft: '20px', display: 'flex', flexDirection: 'column', gap: '6px' }}>{children}</ol>; },
                  li({ node, children }) { return <li style={{ margin: 0, lineHeight: '1.5' }}>{children}</li>; },
                  h3({ node, children }) { return <h3 style={{ fontSize: '1.1rem', margin: '14px 0 6px 0' }}>{children}</h3>; },
                  code({ node, inline, className, children, ...props }) {
                    const match = /language-(\w+)/.exec(className || '');
                    return !inline && match ? (
                      <SyntaxHighlighter style={vscDarkPlus} language={match[1]} PreTag="div" customStyle={{ borderRadius: 'var(--radius-md)', margin: '10px 0', fontSize: '0.9em' }} {...props}>
                        {String(children).replace(/\n$/, '')}
                      </SyntaxHighlighter>
                    ) : (
                      <code style={{ backgroundColor: 'var(--color-surface-hover)', padding: '2px 6px', borderRadius: 'var(--radius-sm)', fontSize: '0.9em', wordBreak: 'break-all' }} {...props}>
                        {children}
                      </code>
                    );
                  },
                  a(props) {
                    const { href, children } = props;
                    const rawLabel = getPlainText(children);

                    // Local file citation, e.g. [Bio101.pdf (Chunk 3)](file://Bio101.pdf)
                    if (href && href.startsWith('file://')) {
                      const filename = citedFilename(href);
                      const displayLabel = stripChunkSuffix(rawLabel) || filename;
                      return (
                        <button
                          onClick={(e) => handleFileClick(e, filename)}
                          style={{ ...citationChipStyle, font: 'inherit' }}
                          title={rawLabel ? `${rawLabel} — click to view` : `Click to view ${filename}`}
                        >
                          <FileText size={13} />
                          <span style={{ overflow: 'hidden', textOverflow: 'ellipsis' }}>{displayLabel}</span>
                        </button>
                      );
                    }

                    // Web citation, e.g. [Wikipedia](https://en.wikipedia.org/...)
                    let displayLabel = rawLabel;
                    let hostname = href;
                    try {
                      hostname = new URL(href).hostname.replace(/^www\./, '');
                    } catch {
                      // Not a fully-qualified URL (relative link, mailto:, etc.) — keep href as-is.
                    }
                    // If the model wrote the raw URL as the link text, show the hostname instead.
                    if (!displayLabel || displayLabel === href) {
                      displayLabel = hostname;
                    }

                    return (
                      <a
                        href={href}
                        target="_blank"
                        rel="noopener noreferrer"
                        style={citationChipStyle}
                        title={href}
                      >
                        <Globe size={13} />
                        <span style={{ overflow: 'hidden', textOverflow: 'ellipsis' }}>{displayLabel}</span>
                        <ExternalLink size={11} />
                      </a>
                    );
                  },
                  // 🚀 ISOLATED, BULLETPROOF IMAGE RENDERER
                  img(props) {
                    const { src, alt } = props;
                    return (
                      <div style={{ margin: '16px 0', textAlign: 'center', width: '100%' }}>
                        <img
                          src={src}
                          alt={alt || "Generated graph"}
                          style={{
                            width: '100%',
                            maxWidth: '450px',
                            height: 'auto',
                            display: 'block',
                            margin: '0 auto',
                            borderRadius: 'var(--radius-md)',
                            boxShadow: 'var(--shadow-sm)',
                            border: '1px solid var(--color-border)',
                            backgroundColor: 'var(--color-on-primary)' /* generated charts often bake in a white background; keep it consistent regardless of theme */
                          }}
                          loading="lazy"
                          onError={(e) => console.error("Failed to load image in DOM:", src)}
                        />
                        {alt && (
                          <span style={{ display: 'block', marginTop: '8px', fontSize: '0.85em', color: 'var(--color-text-secondary)' }}>
                            {alt}
                          </span>
                        )}
                      </div>
                    );
                  }
                }
              }}
            />
          </div>
        ) : (
          <p style={{ margin: 0, whiteSpace: 'pre-wrap', lineHeight: '1.65', wordBreak: 'break-word' }}>{rawContent}</p>
        )}
      </div>
      {canRate && (
        <MessageFeedback
          sessionId={sessionId}
          messageId={messageId}
          feedback={feedback}
          onChange={(next) => onFeedbackChange(messageId, next)}
        />
      )}
    </div>
  );
}
