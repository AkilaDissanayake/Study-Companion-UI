/**
 * @file HeroMockup.jsx
 * @description Landing-page hero visual. Replaces a generic stock/AI-art
 * image with a small, on-brand recreation of the actual product — a chat
 * turn with the AI tutor, plus floating quiz/streak chips — built entirely
 * from the app's own design tokens and icon set (no external image asset).
 */
import { CheckCircle2, Flame, Sparkles } from 'lucide-react';

export default function HeroMockup() {
  return (
    <div className="hero-mockup" aria-hidden="true">
      <div className="hero-mockup-window">
        <div className="hero-mockup-titlebar">
          <span className="hero-mockup-dot hero-mockup-dot--red" />
          <span className="hero-mockup-dot hero-mockup-dot--amber" />
          <span className="hero-mockup-dot hero-mockup-dot--green" />
        </div>

        <div className="hero-mockup-body">
          <div className="hero-mockup-bubble hero-mockup-bubble--user">
            How does the chain rule apply here?
          </div>

          <div className="hero-mockup-bubble hero-mockup-bubble--ai">
            <span className="hero-mockup-ai-label">
              <Sparkles size={12} /> Tutor
            </span>
            Differentiate the outer function, then multiply by the derivative of the inner one.
            <span className="hero-mockup-source">Source: calculus_notes.pdf</span>
          </div>
        </div>
      </div>

      <div className="hero-mockup-chip hero-mockup-chip--quiz">
        <CheckCircle2 size={14} />
        Quiz score 8/10
      </div>
      <div className="hero-mockup-chip hero-mockup-chip--streak">
        <Flame size={14} />
        5-day streak
      </div>
    </div>
  );
}
